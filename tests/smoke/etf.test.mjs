import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit ETF fixture with a complete material contract", async () => {
  await assertMarketFixture({ assetKind: "etf", symbol: "TEST-ETF", currency: "EUR" });
});
