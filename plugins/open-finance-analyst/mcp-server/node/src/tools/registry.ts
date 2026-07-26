import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { FileCache } from "../cache.js";
import type { AppConfig } from "../config.js";
import type { GoogleSheetsPortfolio } from "../portfolio/google-sheets.js";
import type { FetchLike, ProviderCache } from "../providers/http.js";
import type { PythonAnalyticsResponse } from "../python-client.js";
import { registerCompanyTools } from "./company.js";
import { registerFixedIncomeTools } from "./fixed-income.js";
import { registerMacroTools } from "./macro.js";
import { registerMarketTools } from "./market.js";
import { registerPortfolioTools } from "./portfolio.js";
import { registerRiskTools } from "./risk.js";
import type { ToolFallback } from "./shared.js";

export type FinanceToolFallbacks = {
  macro?: ToolFallback;
  market?: ToolFallback;
};

export type FinanceToolDependencies = {
  cache?: ProviderCache;
  cachePath: string;
  config: Readonly<AppConfig>;
  fallbacks?: FinanceToolFallbacks;
  fetch?: FetchLike;
  pythonAvailable?: () => boolean | Promise<boolean>;
  pythonCall?: (method: string, params: Record<string, unknown>) => Promise<PythonAnalyticsResponse>;
  sheets?: GoogleSheetsPortfolio;
  workspaceRoot?: string;
};

const unavailablePython: NonNullable<FinanceToolDependencies["pythonCall"]> = async () => ({
  id: "python-unavailable",
  ok: false,
  error: { code: "PYTHON_UNAVAILABLE", message: "Python analytics worker is unavailable" },
});

export function registerFinanceTools(server: McpServer, dependencies: FinanceToolDependencies): void {
  const cache = dependencies.cache ?? new FileCache({ directory: dependencies.cachePath });
  const fetcher = dependencies.fetch ?? globalThis.fetch;
  const pythonCall = dependencies.pythonCall ?? unavailablePython;
  registerCompanyTools(server, { cache, config: dependencies.config, fetch: fetcher });
  registerMacroTools(server, {
    cache, config: dependencies.config, fetch: fetcher, fallback: dependencies.fallbacks?.macro,
    pythonAvailable: dependencies.pythonAvailable ?? (() => false), sheetsConfigured: dependencies.sheets !== undefined,
  });
  registerMarketTools(server, { pythonCall, fallback: dependencies.fallbacks?.market });
  registerPortfolioTools(server, { workspaceRoot: dependencies.workspaceRoot ?? process.cwd(), sheets: dependencies.sheets, pythonCall });
  registerRiskTools(server, { pythonCall });
  registerFixedIncomeTools(server, { cache, fetch: fetcher, pythonCall });
}
