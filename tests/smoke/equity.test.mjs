import { test } from "node:test";

import { assertMarketFixture } from "./helpers.mjs";

test("spawned server returns the explicit equity fixture with a complete material contract", async () => {
  await assertMarketFixture({ assetKind: "equity", symbol: "TEST-EQUITY", currency: "USD" });
});
