import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { ToolEnvelope } from "../contracts.js";
import { BrazilTreasuryProvider } from "../providers/brazil-treasury.js";
import type { FetchLike, ProviderCache } from "../providers/http.js";
import { UsTreasuryProvider } from "../providers/us-treasury.js";
import { PYTHON_SETUP_COMMAND } from "./market.js";
import { localMaterialResult, materialResult, pythonError, safeToolError, toolError, type PythonCall } from "./shared.js";

const ConventionShape = { frequency: z.number().int().positive(), dayCount: z.enum(["ACT/360", "ACT/365", "30/360"]), compounding: z.enum(["continuous", "periodic", "simple"]), currency: z.string().length(3) };
const CashflowShape = { cashflows: z.array(z.number().finite().nonnegative()).min(1), times: z.array(z.number().finite().positive()).min(1), ...ConventionShape };
const PriceSchema = z.object({ operation: z.literal("price"), ...CashflowShape, annualYield: z.number().finite() }).strict();
const YieldSchema = z.object({ operation: z.literal("yield"), ...CashflowShape, price: z.number().finite().positive() }).strict();
const DurationSchema = z.object({ operation: z.literal("duration"), ...CashflowShape, annualYield: z.number().finite() }).strict();
const ConvexitySchema = z.object({ operation: z.literal("convexity"), ...CashflowShape, annualYield: z.number().finite() }).strict();
const CashflowsSchema = z.object({ operation: z.literal("cashflows"), faceValue: z.number().finite().positive(), couponRate: z.number().finite().nonnegative(), yearsToMaturity: z.number().finite().positive(), frequency: z.number().int().positive(), dayCount: z.enum(["ACT/360", "ACT/365", "30/360"]), currency: z.string().length(3) }).strict();
const UsSourceSchema = z.object({ operation: z.literal("source"), source: z.literal("us-treasury"), limit: z.number().int().min(1).max(1000).optional() }).strict();
const BrazilSourceSchema = z.object({ operation: z.literal("source"), source: z.literal("brazil-treasury") }).strict();
const BondVariantSchema = z.union([PriceSchema, YieldSchema, DurationSchema, ConvexitySchema, CashflowsSchema, UsSourceSchema, BrazilSourceSchema]);
export const BondAnalysisInputSchema = z.object({
  operation: z.enum(["source", "cashflows", "price", "yield", "duration", "convexity"]),
  source: z.enum(["us-treasury", "brazil-treasury"]).optional(),
  limit: z.number().int().min(1).max(1000).optional(),
  cashflows: z.array(z.number().finite().nonnegative()).min(1).optional(),
  times: z.array(z.number().finite().positive()).min(1).optional(),
  annualYield: z.number().finite().optional(),
  price: z.number().finite().positive().optional(),
  faceValue: z.number().finite().positive().optional(),
  couponRate: z.number().finite().nonnegative().optional(),
  yearsToMaturity: z.number().finite().positive().optional(),
  frequency: z.number().int().positive().optional(),
  dayCount: z.enum(["ACT/360", "ACT/365", "30/360"]).optional(),
  compounding: z.enum(["continuous", "periodic", "simple"]).optional(),
  currency: z.string().length(3).optional(),
}).strict();
const BondAnalysisVariantSchema = BondAnalysisInputSchema.superRefine((input, context) => {
  const parsed = BondVariantSchema.safeParse(input);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      context.addIssue({ code: z.ZodIssueCode.custom, message: issue.message, path: issue.path });
    }
  }
});

export function registerFixedIncomeTools(server: McpServer, dependencies: { cache: ProviderCache; fetch: FetchLike; pythonCall: PythonCall }): void {
  server.registerTool("finance_bond_analysis", { description: "Retrieves official sovereign bond data or performs deterministic bond calculations.", inputSchema: BondAnalysisInputSchema, annotations: { readOnlyHint: true } }, async (input) => {
    const validated = BondAnalysisVariantSchema.safeParse(input);
    if (!validated.success) return toolError("INVALID_INPUT", "Bond parameters do not match the selected operation");
    const bond = BondVariantSchema.parse(input);
    if (bond.operation === "source") {
      try {
        const envelope = bond.source === "us-treasury" ? await new UsTreasuryProvider(dependencies.fetch, dependencies.cache).getBonds(bond.limit) : await new BrazilTreasuryProvider(dependencies.fetch, dependencies.cache).getBonds();
        return materialResult(envelope as ToolEnvelope<unknown>, { units: "price and annual percentage rates", currency: bond.source === "us-treasury" ? "USD" : "BRL", limitations: ["Quoted rates and prices are source snapshots"] });
      } catch (error) { return safeToolError(error); }
    }
    const params: Record<string, unknown> = { operation: bond.operation, frequency: bond.frequency, day_count: bond.dayCount };
    if (bond.operation === "cashflows") Object.assign(params, { face_value: bond.faceValue, coupon_rate: bond.couponRate, years_to_maturity: bond.yearsToMaturity });
    else {
      Object.assign(params, { cashflows: bond.cashflows, times: bond.times, compounding: bond.compounding });
      if (bond.operation === "yield") params.price = bond.price;
      else params.annual_yield = bond.annualYield;
    }
    const response = await dependencies.pythonCall("bond_analysis", params);
    if (!response.ok) return pythonError(response, PYTHON_SETUP_COMMAND);
    const units = bond.operation === "price" ? "currency amount" : bond.operation === "yield" ? "annual decimal yield" : bond.operation === "cashflows" ? "currency cashflows and year fractions" : bond.operation === "duration" ? "years" : "years squared";
    return localMaterialResult({ data: response.result, provider: "open-finance-analytics", url: "local://open-finance-analytics/fixed-income", quality: "estimated", metadata: { units, currency: bond.currency, limitations: ["Calculation excludes taxes, fees, credit risk, and accrued-interest adjustments"] } });
  });
}
