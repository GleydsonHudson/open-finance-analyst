import { createCacheKey } from "../cache.js";
import { ProviderError, type ToolEnvelope } from "../contracts.js";
import { HttpClient, isoNow, type FetchLike, type ProviderCache, withCache } from "./http.js";

// Official open GET/JSON API and dataset endpoint verified 2026-07-26:
// https://fiscaldata.treasury.gov/api-documentation/
// https://fiscaldata.treasury.gov/datasets/treasury-securities-auctions-data/
const ENDPOINT = "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query";
const CACHE_TTL_MS = 15 * 60_000;

type AuctionRecord = {
  auction_date: string;
  cusip: string;
  high_yield: string;
  int_rate: string;
  issue_date: string;
  maturity_date: string;
  security_term: string;
};
type AuctionResponse = { data: AuctionRecord[] };
export type UsTreasuryBond = {
  auctionDate: string;
  couponRate: number;
  cusip: string;
  highYield: number;
  issueDate: string;
  maturityDate: string;
  securityTerm: string;
};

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
      const response = await this.#http.getJson<AuctionResponse>(url.toString());
      const bonds = response.data.map((record) => ({
        auctionDate: record.auction_date,
        couponRate: Number(record.int_rate),
        cusip: record.cusip,
        highYield: Number(record.high_yield),
        issueDate: record.issue_date,
        maturityDate: record.maturity_date,
        securityTerm: record.security_term,
      }));
      const retrievedAt = isoNow();
      return {
        data: { bonds },
        quality: "verified",
        retrievedAt,
        sources: [{ provider: "us-treasury", retrievedAt, url: url.toString() }],
        warnings: [],
      };
    });
  }
}
