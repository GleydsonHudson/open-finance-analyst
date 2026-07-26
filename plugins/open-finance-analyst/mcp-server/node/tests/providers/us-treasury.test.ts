import { describe, expect, it } from "vitest";

import { MemoryCache } from "../../src/cache.js";
import { UsTreasuryProvider } from "../../src/providers/us-treasury.js";
import { fixtureFetch } from "./fixture-fetch.js";

describe("UsTreasuryProvider", () => {
  it("maps official auction records into sovereign bonds", async () => {
    const provider = new UsTreasuryProvider(
      fixtureFetch({ auctions_query: "us-treasury-bonds.json" }),
      new MemoryCache(),
    );

    const result = await provider.getBonds(1);

    expect(result.data.bonds).toEqual([
      {
        auctionDate: "2026-07-22",
        couponRate: 5,
        cusip: "912810UV8",
        highYield: 5.163,
        issueDate: "2026-07-24",
        maturityDate: "2046-05-15",
        securityTerm: "19-Year 10-Month",
      },
    ]);
    expect(result.sources[0]?.url).toContain("auctions_query");
  });

  it("normalizes documented null markers and rejects malformed numbers", async () => {
    const nullProvider = new UsTreasuryProvider(
      fixtureFetch({ auctions_query: "us-treasury-bonds-null.json" }),
      new MemoryCache(),
    );
    const malformedProvider = new UsTreasuryProvider(
      fixtureFetch({ auctions_query: "us-treasury-bonds-malformed.json" }),
      new MemoryCache(),
    );

    await expect(nullProvider.getBonds(1)).resolves.toMatchObject({
      data: { bonds: [{ couponRate: null, highYield: null }] },
      quality: "partial",
    });
    await expect(malformedProvider.getBonds(1)).rejects.toMatchObject({ code: "invalid_response" });
  });
});
