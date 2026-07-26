import assert from "node:assert/strict";
import { test } from "node:test";

import { assertMaterial, withFixtureServer } from "./helpers.mjs";

test("spawned server retrieves an explicit World Bank macro fixture", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_macro_series",
      arguments: { source: "world-bank", indicator: "TEST.FIXTURE", country: "ZZ" },
    });
    const value = assertMaterial(result, {
      sourceUrl: "https://fixtures.invalid/open-finance-analyst/macro/world-bank-recorded.json",
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "partial",
      warnings: ["Recorded deterministic test fixture; not live World Bank data"],
      units: "TEST.FIXTURE",
      currency: null,
    });
    assert.deepEqual(value.data.observations.map(({ date }) => date), ["2025", "2024"]);
  }, {}, { cacheFixtures: ["world-bank"] });
});
