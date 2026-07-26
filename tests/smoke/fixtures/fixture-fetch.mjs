const retrievedAt = "2026-07-26T12:00:00.000Z";

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function marketFixture(input) {
  const fixtures = {
    "TEST-EQUITY": ["equity", 101.25],
    "TEST-ETF": ["etf", 52.5],
    "TEST11.SA": ["fii", 88.75],
    "TEST-REIT": ["reit", 63.125],
  };
  const fixture = fixtures[input.symbol];
  if (!fixture) return undefined;
  const [assetKind, value] = fixture;
  return {
    data: {
      fixture: true,
      assetKind,
      symbol: input.symbol,
      observations: [
        { timestamp: "2026-07-24T00:00:00Z", value },
        { timestamp: "2026-07-25T00:00:00Z", value: value + 0.5 },
      ],
    },
    quality: "verified",
    retrievedAt,
    sources: [{
      provider: "smoke-test-fixture",
      url: `https://fixtures.invalid/open-finance-analyst/market-history/${assetKind}.json`,
      retrievedAt,
      asOf: "2026-07-25",
    }],
    warnings: ["Deterministic test fixture; not live market data"],
  };
}

globalThis.fetch = async (input, init = {}) => {
  const requestUrl = typeof input === "string" || input instanceof URL ? String(input) : input.url;
  const url = new URL(requestUrl);

  if (url.hostname === "fixtures.invalid" && url.pathname.endsWith("/market-history")) {
    const payload = marketFixture(JSON.parse(String(init.body)));
    return payload ? json(payload) : json({ error: "fixture not found" }, 404);
  }

  if (url.hostname === "fixtures.invalid" && url.pathname.endsWith("/macro-series")) {
    return json({
      data: { fixture: true, observations: [{ date: "2026-07-25", value: 7.25, unit: "fixture index" }] },
      quality: "verified",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: "https://fixtures.invalid/open-finance-analyst/macro-series/503-fallback.json",
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Deterministic test fixture; not live macroeconomic data"],
    });
  }

  if (url.hostname === "api.worldbank.org") {
    return json([
      { lastupdated: "2026-07-25" },
      [
        { date: "2025", value: 123.5 },
        { date: "2024", value: 120.25 },
      ],
    ]);
  }

  if (url.hostname === "api.bcb.gov.br" && process.env.SMOKE_FIXTURE_MODE === "macro-503") {
    return json({ fixture: "intentional 503" }, 503);
  }

  if (url.hostname === "api.fiscaldata.treasury.gov") {
    return json({ data: [{
      auction_date: "2026-07-24",
      cusip: "TEST00001",
      high_yield: "4.125",
      int_rate: "4.000",
      issue_date: "2026-07-31",
      maturity_date: "2046-07-31",
      security_term: "20-Year Bond Fixture",
    }] });
  }

  if (url.hostname === "www.tesourotransparente.gov.br") {
    return json({
      success: true,
      result: {
        metadata_modified: "2026-07-25",
        resources: [{
          format: "CSV",
          state: "active",
          url: "https://fixtures.invalid/open-finance-analyst/bonds/brazil.csv",
          last_modified: "2026-07-25",
        }],
      },
    });
  }

  if (url.href === "https://fixtures.invalid/open-finance-analyst/bonds/brazil.csv") {
    return new Response([
      "Tipo Titulo;Data Vencimento;Data Base;PU Compra Manha;Taxa Compra Manha;PU Venda Manha;Taxa Venda Manha",
      "Tesouro Fixture;15/05/2035;25/07/2026;1.234,56;6,25;1.230,00;6,30",
    ].join("\n"), { status: 200, headers: { "content-type": "text/csv" } });
  }

  throw new Error(`Smoke fixture has no response for ${url.href}`);
};
