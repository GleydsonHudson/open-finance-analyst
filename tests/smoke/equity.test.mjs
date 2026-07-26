import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit equity fixture with a complete material contract", async () => {
  await assertMarketFixture({
    symbol: "TEST-EQUITY",
    currency: "USD",
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/equity-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 101.25 },
      { timestamp: "2026-07-25T00:00:00Z", value: 101.75 },
    ],
  });
});
