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
      sourceUrl: "https://api.worldbank.org/v2/country/ZZ/indicator/TEST.FIXTURE?format=json&per_page=1000",
      provider: "world-bank",
      asOf: "2026-07-25",
      quality: "verified",
      warnings: [],
      units: "TEST.FIXTURE",
      currency: null,
    });
    assert.deepEqual(value.data.observations.map(({ date }) => date), ["2025", "2024"]);
  });
});
