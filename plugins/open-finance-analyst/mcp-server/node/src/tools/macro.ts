import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import type { AppConfig } from "../config.js";
import type { ToolEnvelope } from "../contracts.js";
import { BrazilBcbProvider } from "../providers/brazil-bcb.js";
import { FredProvider } from "../providers/fred.js";
import type { FetchLike, ProviderCache } from "../providers/http.js";
import { WorldBankProvider } from "../providers/world-bank.js";
import { materialResult, safeToolError, toolError, type ToolFallback } from "./shared.js";

export const MacroSeriesInputSchema = z.object({
  source: z.enum(["fred", "world-bank", "brazil-bcb"]),
  seriesId: z.union([z.string().regex(/^[A-Za-z0-9._-]{1,120}$/), z.number().int().positive()]).optional(),
  indicator: z.string().regex(/^[A-Za-z0-9._-]{1,80}$/).optional(),
  country: z.string().regex(/^[A-Za-z0-9._-]{1,20}$/).optional(),
  unit: z.string().min(1).max(80).optional(),
}).strict();
const MacroSeriesVariantSchema = MacroSeriesInputSchema.superRefine((input, context) => {
  const requireField = (valid: boolean, field: string) => {
    if (!valid) context.addIssue({ code: z.ZodIssueCode.custom, message: `${field} is required for ${input.source}`, path: [field] });
  };
  const rejectField = (field: "seriesId" | "indicator" | "country" | "unit") => {
    if (input[field] !== undefined) context.addIssue({ code: z.ZodIssueCode.custom, message: `${field} is not valid for ${input.source}`, path: [field] });
  };
  if (input.source === "fred") {
    requireField(typeof input.seriesId === "string", "seriesId");
    rejectField("indicator"); rejectField("country"); rejectField("unit");
  } else if (input.source === "world-bank") {
    requireField(typeof input.indicator === "string", "indicator");
    rejectField("seriesId"); rejectField("unit");
  } else {
    requireField(typeof input.seriesId === "number", "seriesId");
    rejectField("indicator"); rejectField("country");
  }
});

export type MacroToolDependencies = {
  cache: ProviderCache;
  config: Readonly<AppConfig>;
  fetch: FetchLike;
  fallback?: ToolFallback;
  pythonAvailable: () => boolean | Promise<boolean>;
  sheetsConfigured: boolean;
};

export function registerMacroTools(server: McpServer, dependencies: MacroToolDependencies): void {
  server.registerTool("finance_macro_series", {
    description: "Returns a macroeconomic series from an explicitly selected official source.",
    inputSchema: MacroSeriesInputSchema,
    annotations: { readOnlyHint: true },
  }, async (rawInput) => {
    const validated = MacroSeriesVariantSchema.safeParse(rawInput);
    if (!validated.success) return toolError("INVALID_INPUT", "Macro series parameters do not match the selected source");
    const input = validated.data;
    try {
      let envelope;
      if (input.source === "fred") {
        if (!dependencies.config.fredApiKey) throw new Error("FRED is not configured");
        if (typeof input.seriesId !== "string") throw new Error("FRED series is invalid");
        envelope = await new FredProvider(dependencies.fetch, dependencies.cache, dependencies.config.fredApiKey).getSeries(input.seriesId);
      } else if (input.source === "world-bank") {
        if (input.indicator === undefined) throw new Error("World Bank indicator is invalid");
        envelope = await new WorldBankProvider(dependencies.fetch, dependencies.cache).getSeries(input.indicator, input.country);
      } else {
        if (typeof input.seriesId !== "number") throw new Error("BCB series is invalid");
        envelope = await new BrazilBcbProvider(dependencies.fetch, dependencies.cache).getSeries(input.seriesId, input.unit);
      }
      const units = input.source === "fred" ? envelope.data.observations[0]?.unit ?? "provider reported" : input.source === "world-bank" ? input.indicator ?? "provider reported" : input.unit ?? "value";
      return materialResult(envelope as ToolEnvelope<unknown>, { units, currency: null, limitations: ["Frequency, revisions, and methodology are source-specific"] });
    } catch (error) {
      if (!dependencies.fallback) return safeToolError(error);
      try {
        const envelope = await dependencies.fallback.run(input as unknown as Record<string, unknown>);
        return materialResult(envelope, { units: "fallback provider reported", currency: null, limitations: ["A configured fallback provider substituted for the requested source"] }, [`Used configured fallback ${dependencies.fallback.name} instead of ${input.source}`]);
      } catch (fallbackError) {
        return safeToolError(fallbackError);
      }
    }
  });

  server.registerTool("finance_source_status", {
    description: "Reports finance source configuration without exposing credentials.",
    inputSchema: z.object({}).strict(),
    annotations: { readOnlyHint: true },
  }, async () => {
    const status = {
      sec: Boolean(dependencies.config.secUserAgent),
      fred: Boolean(dependencies.config.fredApiKey),
      worldBank: true,
      brazilBcb: true,
      usTreasury: true,
      brazilTreasury: true,
      googleSheets: dependencies.sheetsConfigured,
      premiumFallback: Boolean(dependencies.fallback),
      python: await dependencies.pythonAvailable(),
    };
    return { content: [{ type: "text", text: JSON.stringify(status) }], structuredContent: status };
  });
}
