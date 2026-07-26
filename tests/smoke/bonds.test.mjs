import assert from "node:assert/strict";
import { test } from "node:test";

import { assertMaterial, withFixtureServer } from "./helpers.mjs";

test("spawned server retrieves the explicit Brazilian sovereign fixture", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_bond_analysis",
      arguments: { operation: "source", source: "brazil-treasury" },
    });
    const value = assertMaterial(result, {
      sourceUrl: "https://fixtures.invalid/open-finance-analyst/bonds/brazil-recorded.json",
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "partial",
      warnings: ["Recorded deterministic test fixture; not live Brazilian Treasury data"],
      units: "price and annual percentage rates",
      currency: "BRL",
    });
    assert.equal(value.data.bonds[0].name, "Tesouro Fixture");
  }, {}, { cacheFixtures: ["brazil-treasury"] });
});

test("spawned server retrieves the explicit U.S. Treasury fixture", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_bond_analysis",
      arguments: { operation: "source", source: "us-treasury", limit: 1 },
    });
    const value = assertMaterial(result, {
      sourceUrl: "https://fixtures.invalid/open-finance-analyst/bonds/us-recorded.json",
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "partial",
      warnings: ["Recorded deterministic test fixture; not live U.S. Treasury data"],
      units: "price and annual percentage rates",
      currency: "USD",
    });
    assert.equal(value.data.bonds[0].cusip, "TEST00001");
  }, {}, { cacheFixtures: ["us-treasury"] });
});
