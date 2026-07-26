import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit Brazilian FII fixture", async () => {
  await assertMarketFixture({
    symbol: "TEST11.SA",
    currency: "BRL",
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/fii-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 88.75 },
      { timestamp: "2026-07-25T00:00:00Z", value: 89.25 },
    ],
  });
});

test("spawned server returns the explicit U.S. REIT fixture", async () => {
  await assertMarketFixture({
    symbol: "TEST-REIT",
    currency: "USD",
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/reit-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 63.125 },
      { timestamp: "2026-07-25T00:00:00Z", value: 63.625 },
    ],
  });
});
