import { createCacheKey } from "../cache.js";
import { ProviderError, type ToolEnvelope } from "../contracts.js";
import { z } from "zod";

import {
  HttpClient,
  isoNow,
  parseProviderPayload,
  type FetchLike,
  type ProviderCache,
  withCache,
} from "./http.js";

// Official endpoint and access policy verified 2026-07-26:
// https://www.sec.gov/search-filings/edgar-application-programming-interfaces
// https://www.sec.gov/about/developer-resources
const BASE_URL = "https://data.sec.gov";
const CACHE_TTL_MS = 5 * 60_000;

const SecSubmissionsSchema = z.object({
  cik: z.string(),
  name: z.string(),
  filings: z.object({
    recent: z.object({
      accessionNumber: z.array(z.string()),
      filingDate: z.array(z.string()),
      form: z.array(z.string()),
      primaryDocument: z.array(z.string()),
      reportDate: z.array(z.string()),
    }),
  }),
});

const SecCompanyFactsSchema = z.object({
  cik: z.number().int().nonnegative(),
  entityName: z.string(),
  facts: z.record(z.unknown()),
});

export type SecFiling = {
  accessionNumber: string;
  filingDate: string;
  form: string;
  primaryDocument: string;
  reportDate: string;
};

export type SecFilings = { cik: string; filings: SecFiling[]; name: string };
export type SecCompanyFacts = z.infer<typeof SecCompanyFactsSchema>;

function normalizeCik(cik: string): string {
  if (!/^\d{1,10}$/.test(cik)) {
    throw new ProviderError({ provider: "sec", code: "invalid_cik", retryable: false });
  }
  return cik.padStart(10, "0");
}

export class SecProvider {
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache, userAgent: string) {
    if (userAgent.trim().length === 0) {
      throw new ProviderError({ provider: "sec", code: "missing_user_agent", retryable: false });
    }
    this.#cache = cache;
    this.#http = new HttpClient({
      fetch,
      headers: { Accept: "application/json", "User-Agent": userAgent },
      minIntervalMs: 100,
      provider: "sec",
    });
  }

  getCompanyFacts(cik: string): Promise<ToolEnvelope<SecCompanyFacts>> {
    const normalized = normalizeCik(cik);
    const url = `${BASE_URL}/api/xbrl/companyfacts/CIK${normalized}.json`;
    const key = createCacheKey("sec", "/api/xbrl/companyfacts", { cik: normalized });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const data = parseProviderPayload(SecCompanyFactsSchema, await this.#http.getJson(url), "sec");
      const retrievedAt = isoNow();
      return { data, quality: "verified", retrievedAt, sources: [{ provider: "sec", retrievedAt, url }], warnings: [] };
    });
  }

  getFilings(cik: string): Promise<ToolEnvelope<SecFilings>> {
    const normalized = normalizeCik(cik);
    const url = `${BASE_URL}/submissions/CIK${normalized}.json`;
    const key = createCacheKey("sec", "/submissions", { cik: normalized });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const response = parseProviderPayload(SecSubmissionsSchema, await this.#http.getJson(url), "sec");
      const recent = response.filings.recent;
      const filings = recent.accessionNumber.map((accessionNumber, index) => ({
        accessionNumber,
        filingDate: recent.filingDate[index] ?? "",
        form: recent.form[index] ?? "",
        primaryDocument: recent.primaryDocument[index] ?? "",
        reportDate: recent.reportDate[index] ?? "",
      }));
      const retrievedAt = isoNow();
      return {
        data: { cik: normalized, filings, name: response.name },
        quality: "verified",
        retrievedAt,
        sources: [{ provider: "sec", retrievedAt, url }],
        warnings: [],
      };
    });
  }
}
