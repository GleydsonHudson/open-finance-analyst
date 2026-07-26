import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { PYTHON_SETUP_COMMAND } from "./market.js";
import { localMaterialResult, pythonError, type PythonCall } from "./shared.js";

const SeriesSchema = z.array(z.number().finite().positive().nullable()).min(3);
export const RiskMetricsInputSchema = z.object({
  prices: SeriesSchema, benchmark: SeriesSchema.optional(), benchmarkLabel: z.string().min(1).optional(),
  confidence: z.number().finite().gt(0).lt(1), frequency: z.number().int().positive(),
  returnConvention: z.enum(["simple", "log"]), missingDataPolicy: z.enum(["reject", "drop"]),
}).strict();

export function registerRiskTools(server: McpServer, dependencies: { pythonCall: PythonCall }): void {
  server.registerTool("finance_risk_metrics", { description: "Calculates deterministic historical risk metrics.", inputSchema: RiskMetricsInputSchema, annotations: { readOnlyHint: true } }, async (input) => {
    const response = await dependencies.pythonCall("risk_metrics", {
      prices: input.prices, ...(input.benchmark === undefined ? {} : { benchmark: input.benchmark }), ...(input.benchmarkLabel === undefined ? {} : { benchmark_label: input.benchmarkLabel }), confidence: input.confidence, frequency: input.frequency, return_convention: input.returnConvention, missing_data_policy: input.missingDataPolicy,
    });
    if (!response.ok) return pythonError(response, PYTHON_SETUP_COMMAND);
    return localMaterialResult({ data: response.result, provider: "open-finance-analytics", url: "local://open-finance-analytics/risk", quality: "estimated", metadata: { units: "decimal returns and ratios", currency: null, limitations: ["Historical metrics do not predict future losses"] } });
  });
}
