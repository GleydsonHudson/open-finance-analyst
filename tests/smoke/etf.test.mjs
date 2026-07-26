import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit ETF fixture with a complete material contract", async () => {
  await assertMarketFixture({
    symbol: "TEST-ETF",
    currency: "EUR",
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/etf-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 52.5 },
      { timestamp: "2026-07-25T00:00:00Z", value: 53 },
    ],
  });
});
