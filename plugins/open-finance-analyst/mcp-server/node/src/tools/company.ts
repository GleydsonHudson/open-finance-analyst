import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { AppConfig } from "../config.js";
import type { ToolEnvelope } from "../contracts.js";
import { SecProvider } from "../providers/sec.js";
import type { FetchLike, ProviderCache } from "../providers/http.js";
import { materialResult, safeToolError } from "./shared.js";

export const CompanyInputSchema = z.object({ cik: z.string().regex(/^\d{1,10}$/) }).strict();

export type CompanyToolDependencies = { cache: ProviderCache; config: Readonly<AppConfig>; fetch: FetchLike };

export function registerCompanyTools(server: McpServer, dependencies: CompanyToolDependencies): void {
  const register = (name: "finance_company_facts" | "finance_filings", action: "facts" | "filings") => {
    server.registerTool(name, {
      description: action === "facts" ? "Returns official SEC company facts." : "Returns official SEC filings.",
      inputSchema: CompanyInputSchema,
      annotations: { readOnlyHint: true },
    }, async ({ cik }) => {
      try {
        if (!dependencies.config.secUserAgent) throw new Error("SEC is not configured");
        const provider = new SecProvider(dependencies.fetch, dependencies.cache, dependencies.config.secUserAgent);
        const envelope = action === "facts" ? await provider.getCompanyFacts(cik) : await provider.getFilings(cik);
        return materialResult(envelope as ToolEnvelope<unknown>, {
          units: action === "facts" ? "reported per SEC XBRL fact" : "filing records",
          currency: action === "facts" ? "reported per SEC XBRL fact" : null,
          limitations: ["SEC data is issuer-reported and is not investment advice"],
        });
      } catch (error) {
        return safeToolError(error);
      }
    });
  };
  register("finance_company_facts", "facts");
  register("finance_filings", "filings");
}
