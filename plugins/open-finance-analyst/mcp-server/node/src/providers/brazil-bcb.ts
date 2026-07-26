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

// Public, no-key SGS JSON access verified in the official BCB open-data catalog 2026-07-26:
// https://dadosabertos.bcb.gov.br/dataset/1178-sgs
const BASE_URL = "https://api.bcb.gov.br/dados/serie/bcdata.sgs";
const CACHE_TTL_MS = 15 * 60_000;

const BcbResponseSchema = z.array(z.object({ data: z.string(), valor: z.string() }));
export type BcbSeries = { observations: Observation[]; seriesId: number };

function normalizeDate(date: string): string {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(date);
  if (match === null) {
    throw new ProviderError({ provider: "brazil-bcb", code: "invalid_response", retryable: false });
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

function bcbValue(value: string): number | null {
  if (value === "") return null;
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed)) {
    throw new ProviderError({ provider: "brazil-bcb", code: "invalid_response", retryable: false });
  }
  return parsed;
}

export class BrazilBcbProvider {
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache) {
    this.#cache = cache;
    this.#http = new HttpClient({ fetch, provider: "brazil-bcb" });
  }

  getSeries(seriesId: number, unit = "value"): Promise<ToolEnvelope<BcbSeries>> {
    if (!Number.isSafeInteger(seriesId) || seriesId <= 0 || !/^[A-Za-z0-9_/% .-]{1,80}$/.test(unit)) {
      throw new ProviderError({ provider: "brazil-bcb", code: "invalid_series", retryable: false });
    }
    const url = `${BASE_URL}.${seriesId}/dados?formato=json`;
    const key = createCacheKey("brazil-bcb", "/dados/serie", { seriesId, unit });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const response = parseProviderPayload(BcbResponseSchema, await this.#http.getJson(url), "brazil-bcb");
      const observations = response.map(({ data, valor }) => ({
        date: normalizeDate(data),
        unit,
        value: bcbValue(valor),
      }));
      const retrievedAt = isoNow();
      return {
        data: { observations, seriesId },
        ...seriesQuality(observations),
        retrievedAt,
        sources: [{ provider: "brazil-bcb", retrievedAt, url }],
      };
    });
  }
}
