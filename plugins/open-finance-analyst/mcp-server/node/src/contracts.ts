import { z } from "zod";

import { ProviderError } from "./errors.js";
import { DataQualitySchema, type DataQuality } from "./quality.js";

export type { DataQuality } from "./quality.js";
export { DataQualitySchema, ProviderError };

export type SourceRef = {
  provider: string;
  url: string;
  retrievedAt: string;
  asOf?: string;
};

export type Money = {
  amount: number;
  currency: string;
};

export type Observation = {
  date: string;
  value: number | null;
  unit: string;
};

export type Position = {
  symbol: string;
  quantity: number;
  currency: string;
  costBasis?: Money;
};

export type Portfolio = {
  baseCurrency: string;
  taxResidence?: string;
  positions: Position[];
};

export type ToolEnvelope<T> = {
  data: T;
  quality: DataQuality;
  sources: SourceRef[];
  retrievedAt: string;
  warnings: string[];
};

export const SourceRefSchema: z.ZodType<SourceRef> = z.object({
  provider: z.string(),
  url: z.string(),
  retrievedAt: z.string(),
  asOf: z.string().optional(),
});

export const MoneySchema: z.ZodType<Money> = z.object({
  amount: z.number(),
  currency: z.string(),
}).strict();

export const ObservationSchema: z.ZodType<Observation> = z.object({
  date: z.string(),
  value: z.number().nullable(),
  unit: z.string(),
});

export const PositionSchema: z.ZodType<Position> = z.object({
  symbol: z.string(),
  quantity: z.number(),
  currency: z.string(),
  costBasis: MoneySchema.optional(),
}).strict();

export const PortfolioSchema: z.ZodType<Portfolio> = z.object({
  baseCurrency: z.string(),
  taxResidence: z.string().optional(),
  positions: z.array(PositionSchema),
}).strict();

export function toolEnvelopeSchema<TData extends z.ZodTypeAny>(dataSchema: TData) {
  return z.object({
    data: dataSchema,
    quality: DataQualitySchema,
    sources: z.array(SourceRefSchema).min(1),
    retrievedAt: z.string(),
    warnings: z.array(z.string()),
  });
}

export const ToolEnvelopeSchema = toolEnvelopeSchema(z.unknown());
