import { z } from "zod";

export const DATA_QUALITY_VALUES = [
  "verified",
  "partial",
  "stale",
  "estimated",
  "unavailable",
] as const;

export type DataQuality = (typeof DATA_QUALITY_VALUES)[number];

export const DataQualitySchema = z.enum(DATA_QUALITY_VALUES);
