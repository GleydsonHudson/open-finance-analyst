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
      sourceUrl: "https://www.tesourotransparente.gov.br/ckan/api/3/action/package_show?id=taxas-dos-titulos-ofertados-pelo-tesouro-direto",
      provider: "brazil-treasury",
      asOf: "2026-07-25",
      quality: "verified",
      warnings: [],
      units: "price and annual percentage rates",
      currency: "BRL",
    });
    assert.equal(value.data.bonds[0].name, "Tesouro Fixture");
  });
});

test("spawned server retrieves the explicit U.S. Treasury fixture", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_bond_analysis",
      arguments: { operation: "source", source: "us-treasury", limit: 1 },
    });
    const value = assertMaterial(result, {
      sourceUrl: "https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/auctions_query?filter=security_type%3Aeq%3ABond&sort=-auction_date&page%5Bsize%5D=1",
      provider: "us-treasury",
      asOf: undefined,
      quality: "verified",
      warnings: [],
      units: "price and annual percentage rates",
      currency: "USD",
    });
    assert.equal(value.data.bonds[0].cusip, "TEST00001");
  });
});
