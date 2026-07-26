import { createCacheKey } from "../cache.js";
import { ProviderError, type Observation, type ToolEnvelope } from "../contracts.js";
import { z } from "zod";

import {
  HttpClient,
  isoNow,
  parseProviderPayload,
  seriesQuality,
  type FetchLike,
  type ProviderCache,
  withCache,
} from "./http.js";

// Official endpoint and key requirement verified 2026-07-26:
// https://fred.stlouisfed.org/docs/api/fred/series_observations.html
const ENDPOINT = "https://api.stlouisfed.org/fred/series/observations";
const CACHE_TTL_MS = 15 * 60_000;

const FredResponseSchema = z.object({
  observations: z.array(z.object({ date: z.string(), value: z.string() })),
  units: z.string(),
});
export type FredSeries = { observations: Observation[]; seriesId: string };

function fredValue(value: string): number | null {
  if (value === "." || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new ProviderError({ provider: "fred", code: "invalid_response", retryable: false });
  }
  return parsed;
}

export class FredProvider {
  readonly #apiKey: string;
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache, apiKey: string) {
    if (apiKey.length === 0) {
      throw new ProviderError({ provider: "fred", code: "missing_api_key", retryable: false });
    }
    this.#apiKey = apiKey;
    this.#cache = cache;
    this.#http = new HttpClient({ fetch, provider: "fred" });
  }

  getSeries(seriesId: string): Promise<ToolEnvelope<FredSeries>> {
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(seriesId)) {
      throw new ProviderError({ provider: "fred", code: "invalid_series", retryable: false });
    }
    const key = createCacheKey("fred", "/fred/series/observations", { seriesId });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const requestUrl = new URL(ENDPOINT);
      requestUrl.searchParams.set("series_id", seriesId);
      requestUrl.searchParams.set("api_key", this.#apiKey);
      requestUrl.searchParams.set("file_type", "json");
      const response = parseProviderPayload(FredResponseSchema, await this.#http.getJson(requestUrl.toString()), "fred");
      const observations = response.observations.map(({ date, value }) => ({
        date,
        unit: response.units,
        value: fredValue(value),
      }));
      const retrievedAt = isoNow();
      const publicUrl = `${ENDPOINT}?series_id=${encodeURIComponent(seriesId)}&file_type=json`;
      return {
        data: { observations, seriesId },
        ...seriesQuality(observations),
        retrievedAt,
        sources: [{ provider: "fred", retrievedAt, url: publicUrl }],
      };
    });
  }
}
