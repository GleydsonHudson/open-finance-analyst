import { readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { PortfolioSchema } from "../contracts.js";
import { parseCsvPortfolio } from "../portfolio/csv.js";
import { type GoogleSheetsPortfolio } from "../portfolio/google-sheets.js";
import { extractPdfCandidates } from "../portfolio/pdf.js";
import { parseXlsxPortfolio } from "../portfolio/xlsx.js";
import { PYTHON_SETUP_COMMAND } from "./market.js";
import { localMaterialResult, pythonError, safeToolError, type PythonCall } from "./shared.js";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ImportPortfolioInputSchema = z.object({ path: z.string().min(1), baseCurrency: z.string().length(3), taxResidence: z.string().min(1).optional() }).strict();
export const SheetReadInputSchema = z.object({ spreadsheetId: z.string().min(1), range: z.string().min(1), baseCurrency: z.string().length(3), taxResidence: z.string().min(1).optional() }).strict();
export const SheetWriteInputSchema = z.object({ spreadsheetId: z.string().min(1), range: z.string().min(1), portfolio: PortfolioSchema, writeApproved: z.boolean(), interactionToken: z.string().min(1) }).strict();
const ValuedPositionSchema = z.object({
  symbol: z.string().min(1), quantity: z.number().finite().positive(), price: z.number().finite().positive(), currency: z.string().length(3),
  fxRateToBase: z.number().finite().positive().optional(), assetClass: z.string().min(1).optional(), sector: z.string().min(1).optional(),
}).strict();
export const PortfolioAnalysisInputSchema = z.object({ positions: z.array(ValuedPositionSchema).min(1), baseCurrency: z.string().length(3), missingDataPolicy: z.enum(["reject", "drop"]) }).strict();

async function resolveWorkspaceFile(workspaceRoot: string, inputPath: string): Promise<{ absolute: string; relative: string }> {
  const root = await realpath(workspaceRoot);
  const canonical = await realpath(resolve(root, inputPath));
  const relativePath = relative(root, canonical);
  if (relativePath === "" || relativePath === ".." || relativePath.startsWith(`..${sep}`) || isAbsolute(relativePath)) {
    throw new Error("Portfolio file must be inside the workspace");
  }
  const details = await stat(canonical);
  if (!details.isFile() || details.size > MAX_FILE_BYTES) throw new Error("Portfolio file is invalid or exceeds 10 MiB");
  return { absolute: canonical, relative: relativePath.split(sep).map(encodeURIComponent).join("/") };
}

export function registerPortfolioTools(server: McpServer, dependencies: { workspaceRoot: string; sheets?: GoogleSheetsPortfolio; pythonCall: PythonCall }): void {
  server.registerTool("finance_import_portfolio", { description: "Imports a workspace-confined CSV, XLSX, or PDF portfolio file.", inputSchema: ImportPortfolioInputSchema, annotations: { readOnlyHint: true } }, async (input) => {
    try {
      const file = await resolveWorkspaceFile(dependencies.workspaceRoot, input.path);
      const bytes = await readFile(file.absolute);
      if (bytes.byteLength > MAX_FILE_BYTES) throw new Error("Portfolio file exceeds 10 MiB");
      const extension = file.absolute.toLowerCase().match(/\.(csv|xlsx|pdf)$/)?.[1];
      if (!extension) throw new Error("Portfolio file type is unsupported");
      const options = { baseCurrency: input.baseCurrency.toUpperCase(), ...(input.taxResidence ? { taxResidence: input.taxResidence } : {}) };
      const data = extension === "csv" ? parseCsvPortfolio(bytes, options) : extension === "xlsx" ? await parseXlsxPortfolio(bytes, options) : await extractPdfCandidates(bytes);
      const pdf = extension === "pdf";
      return localMaterialResult({ data, provider: "workspace-file", url: `workspace://${file.relative}`, quality: pdf ? "partial" : "verified", warnings: pdf ? ["PDF candidates require manual confirmation before portfolio import"] : [], metadata: { units: "positions", currency: options.baseCurrency, limitations: pdf ? ["PDF extraction does not confirm positions"] : ["Imported values are not independently verified"] } });
    } catch (error) {
      return safeToolError(error);
    }
  });

  server.registerTool("finance_read_sheet", { description: "Reads portfolio positions from Google Sheets.", inputSchema: SheetReadInputSchema, annotations: { readOnlyHint: true } }, async (input) => {
    if (!dependencies.sheets) return safeToolError(new Error("Sheets is not configured"));
    try {
      const data = await dependencies.sheets.readPositions(input);
      return localMaterialResult({ data, provider: "google-sheets", url: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(input.spreadsheetId)}`, quality: "partial", metadata: { units: "positions", currency: input.baseCurrency, limitations: ["Sheet values are user-maintained and are not independently verified"] } });
    } catch (error) { return safeToolError(error); }
  });

  server.registerTool("finance_write_sheet", { description: "Writes approved portfolio positions to Google Sheets.", inputSchema: SheetWriteInputSchema, annotations: { readOnlyHint: false, destructiveHint: true } }, async (input) => {
    if (!dependencies.sheets) return safeToolError(new Error("Sheets is not configured"));
    try {
      const data = await dependencies.sheets.writePositions({ spreadsheetId: input.spreadsheetId, range: input.range, portfolio: input.portfolio }, { writeApproved: input.writeApproved, interactionToken: input.interactionToken });
      return localMaterialResult({ data, provider: "google-sheets", url: `https://docs.google.com/spreadsheets/d/${encodeURIComponent(input.spreadsheetId)}`, quality: "verified", metadata: { units: "updated rows", currency: input.portfolio.baseCurrency, limitations: ["Only the requested range was updated"] } });
    } catch (error) { return safeToolError(error); }
  });

  server.registerTool("finance_portfolio_analysis", { description: "Calculates portfolio market-value exposures.", inputSchema: PortfolioAnalysisInputSchema, annotations: { readOnlyHint: true } }, async (input) => {
    const response = await dependencies.pythonCall("portfolio_analysis", {
      positions: input.positions.map((position) => ({ symbol: position.symbol, quantity: position.quantity, price: position.price, currency: position.currency, ...(position.fxRateToBase === undefined ? {} : { fx_rate_to_base: position.fxRateToBase }), ...(position.assetClass === undefined ? {} : { asset_class: position.assetClass }), ...(position.sector === undefined ? {} : { sector: position.sector }) })),
      base_currency: input.baseCurrency, missing_data_policy: input.missingDataPolicy,
    });
    if (!response.ok) return pythonError(response, PYTHON_SETUP_COMMAND);
    return localMaterialResult({ data: response.result, provider: "open-finance-analytics", url: "local://open-finance-analytics/portfolio", quality: "estimated", metadata: { units: "market value and exposure weights", currency: input.baseCurrency, limitations: ["Results depend entirely on supplied prices and FX rates"] } });
  });
}
