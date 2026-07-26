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

// Official open GET/JSON API and dataset endpoint verified 2026-07-26:
// https://fiscaldata.treasury.gov/api-documentation/
// https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/
const ENDPOINT = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query";
const CACHE_TTL_MS = 15 * 60_000;

const AuctionResponseSchema = z.object({
  data: z.array(
    z.object({
      auction_date: z.string(),
      cusip: z.string(),
      high_yield: z.string(),
      int_rate: z.string(),
      issue_date: z.string(),
      maturity_date: z.string(),
      security_term: z.string(),
    }),
  ),
});
export type UsTreasuryBond = {
  auctionDate: string;
  couponRate: number | null;
  cusip: string;
  highYield: number | null;
  issueDate: string;
  maturityDate: string;
  securityTerm: string;
};

function fiscalNumber(value: string): number | null {
  if (value === "null" || value === "") return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new ProviderError({ provider: "us-treasury", code: "invalid_response", retryable: false });
  }
  return parsed;
}

export class UsTreasuryProvider {
  readonly #cache: ProviderCache;
  readonly #http: HttpClient;

  constructor(fetch: FetchLike, cache: ProviderCache) {
    this.#cache = cache;
    this.#http = new HttpClient({ fetch, provider: "us-treasury" });
  }

  getBonds(limit = 100): Promise<ToolEnvelope<{ bonds: UsTreasuryBond[] }>> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) {
      throw new ProviderError({ provider: "us-treasury", code: "invalid_limit", retryable: false });
    }
    const url = new URL(ENDPOINT);
    url.searchParams.set("filter", "security_type:eq:Bond");
    url.searchParams.set("sort", "-auction_date");
    url.searchParams.set("page[size]", String(limit));
    const key = createCacheKey("us-treasury", "/auctions_query", { limit, securityType: "Bond" });
    return withCache(this.#cache, key, CACHE_TTL_MS, async () => {
      const response = parseProviderPayload(
        AuctionResponseSchema,
        await this.#http.getJson(url.toString()),
        "us-treasury",
      );
      const bonds = response.data.map((record) => ({
        auctionDate: record.auction_date,
        couponRate: fiscalNumber(record.int_rate),
        cusip: record.cusip,
        highYield: fiscalNumber(record.high_yield),
        issueDate: record.issue_date,
        maturityDate: record.maturity_date,
        securityTerm: record.security_term,
      }));
      const partial = bonds.some(({ couponRate, highYield }) => couponRate === null || highYield === null);
      const retrievedAt = isoNow();
      return {
        data: { bonds },
        quality: partial ? "partial" : "verified",
        retrievedAt,
        sources: [{ provider: "us-treasury", retrievedAt, url: url.toString() }],
        warnings: partial ? ["Bond records contain missing numeric values"] : [],
      };
    });
  }
}
