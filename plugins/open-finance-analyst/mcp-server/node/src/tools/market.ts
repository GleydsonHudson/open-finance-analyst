import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { localMaterialResult, materialResult, pythonError, safeToolError, toolError, type PythonCall, type ToolFallback } from "./shared.js";

export const PYTHON_SETUP_COMMAND = "node plugins/open-finance-analyst/scripts/setup-python.mjs --approve";
export const MarketHistoryInputSchema = z.object({
  symbol: z.string().min(1).max(32), start: z.string().min(1), end: z.string().min(1),
  interval: z.string().regex(/^[1-9][0-9]*(?:m|h|d|wk|mo)$/),
  missingDataPolicy: z.enum(["reject", "drop"]), currency: z.string().length(3),
}).strict();

export function registerMarketTools(server: McpServer, dependencies: { pythonCall: PythonCall; fallback?: ToolFallback }): void {
  server.registerTool("finance_market_history", {
    description: "Returns normalized close-price history without synthesizing missing data.",
    inputSchema: MarketHistoryInputSchema,
    annotations: { readOnlyHint: true },
  }, async (input) => {
    const response = await dependencies.pythonCall("market_history", {
      symbol: input.symbol, start: input.start, end: input.end, interval: input.interval,
      missing_data_policy: input.missingDataPolicy,
    });
    const unavailable = response.ok && response.result !== null && typeof response.result === "object" && "available" in response.result && response.result.available === false;
    if (!response.ok || unavailable) {
      if (!dependencies.fallback) {
        return response.ok
          ? toolError("MARKET_DATA_UNAVAILABLE", "Market history is unavailable")
          : pythonError(response, PYTHON_SETUP_COMMAND);
      }
      try {
        const envelope = await dependencies.fallback.run(input);
        return materialResult(envelope, { units: "close price", currency: input.currency, limitations: ["A configured fallback provider substituted for yfinance"] }, [`Used configured fallback ${dependencies.fallback.name} instead of yfinance`]);
      } catch (error) {
        return safeToolError(error);
      }
    }
    return localMaterialResult({
      data: response.result, provider: "yfinance", url: "https://finance.yahoo.com/",
      quality: "estimated", metadata: { units: "close price", currency: input.currency, limitations: ["Market data may be delayed or adjusted by the provider"] },
    });
  });
}
