import assert from "node:assert/strict";
import { test } from "node:test";

import { assertMaterial, withFixtureServer } from "./helpers.mjs";

test("spawned server imports an explicit multi-currency portfolio fixture", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_import_portfolio",
      arguments: {
        path: "tests/smoke/fixtures/multi-currency.csv",
        baseCurrency: "EUR",
        taxResidence: "IT",
      },
    });
    const value = result.structuredContent;
    const material = assertMaterial(result, {
      sourceUrl: "workspace://tests/smoke/fixtures/multi-currency.csv",
      provider: "workspace-file",
      asOf: value.retrievedAt,
      quality: "verified",
      warnings: [],
      units: "positions",
      currency: "EUR",
    });
    assert.deepEqual(material.data.positions.map(({ currency }) => currency), ["EUR", "USD", "BRL"]);
    assert.equal(material.data.baseCurrency, "EUR");
  });
});
