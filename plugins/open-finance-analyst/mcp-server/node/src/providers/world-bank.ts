import { createCacheKey } from "../cache.js";
import { ProviderError, type Observation, type ToolEnvelope } from "../contracts.js";
import { HttpClient, isoNow, seriesQuality, type FetchLike, type ProviderCache, withCache } from "./http.js";

// Official v2 structure and key-free access verified 2026-07-26:
// https://datahelpdesk.worldbank.org/knowledgebase/articles/889392-about-the-indicators-api-documentation
const BASE_URL = "https://api.worldbank.org/v2";
const CACHE_TTL_MS = 60 * 60_000;

type WorldBankRecord = { date: string; value: number | null };
type WorldBankResponse = [{ lastupdated?: string }, WorldBankRecord[] | null];
export type WorldBankSeries = { country: string; indicator: string; observations: Observation[] };

export class WorldBankProvider {
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache) {
    this.#cache = cache;
    this.#http = new HttpClient({ fetch, provider: "world-bank" });
  }

  getSeries(indicator: string, country = "all"): Promise<ToolEnvelope<WorldBankSeries>> {
    if (!/^[A-Za-z0-9._-]{1,80}$/.test(indicator) || !/^[A-Za-z0-9._-]{1,20}$/.test(country)) {
      throw new ProviderError({ provider: "world-bank", code: "invalid_series", retryable: false });
    }
    const path = `/country/${country}/indicator/${indicator}`;
    const url = `${BASE_URL}${path}?format=json&per_page=1000`;
    const key = createCacheKey("world-bank", path, { country, indicator });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const response = await this.#http.getJson<WorldBankResponse>(url);
      const observations = (response[1] ?? []).map(({ date, value }) => ({ date, unit: indicator, value }));
      const retrievedAt = isoNow();
      return {
        data: { country, indicator, observations },
        ...seriesQuality(observations),
        retrievedAt,
        sources: [{ provider: "world-bank", retrievedAt, url, asOf: response[0]?.lastupdated }],
      };
    });
  }
}
