import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit Brazilian FII fixture", async () => {
  await assertMarketFixture({ assetKind: "fii", symbol: "TEST11.SA", currency: "BRL" });
});

test("spawned server returns the explicit U.S. REIT fixture", async () => {
  await assertMarketFixture({ assetKind: "reit", symbol: "TEST-REIT", currency: "USD" });
});
