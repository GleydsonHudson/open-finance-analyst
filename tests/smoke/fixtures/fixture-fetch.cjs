const retrievedAt = "2026-07-26T12:00:00.000Z";

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const marketFixtures = {
  "TEST-EQUITY": {
    request: {
      symbol: "TEST-EQUITY", start: "2026-07-23", end: "2026-07-25",
      interval: "1d", missingDataPolicy: "reject", currency: "USD",
    },
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/equity-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 101.25 },
      { timestamp: "2026-07-25T00:00:00Z", value: 101.75 },
    ],
  },
  "TEST-ETF": {
    request: {
      symbol: "TEST-ETF", start: "2026-07-23", end: "2026-07-25",
      interval: "1d", missingDataPolicy: "reject", currency: "EUR",
    },
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/etf-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 52.5 },
      { timestamp: "2026-07-25T00:00:00Z", value: 53 },
    ],
  },
  "TEST11.SA": {
    request: {
      symbol: "TEST11.SA", start: "2026-07-23", end: "2026-07-25",
      interval: "1d", missingDataPolicy: "reject", currency: "BRL",
    },
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/fii-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 88.75 },
      { timestamp: "2026-07-25T00:00:00Z", value: 89.25 },
    ],
  },
  "TEST-REIT": {
    request: {
      symbol: "TEST-REIT", start: "2026-07-23", end: "2026-07-25",
      interval: "1d", missingDataPolicy: "reject", currency: "USD",
    },
    sourceUrl: "https://fixtures.invalid/open-finance-analyst/market-history/reit-recorded.json",
    observations: [
      { timestamp: "2026-07-24T00:00:00Z", value: 63.125 },
      { timestamp: "2026-07-25T00:00:00Z", value: 63.625 },
    ],
  },
};

function exactRequest(actual, expected) {
  const actualKeys = Object.keys(actual).sort();
  const expectedKeys = Object.keys(expected).sort();
  return actualKeys.length === expectedKeys.length
    && actualKeys.every((key, index) => key === expectedKeys[index] && actual[key] === expected[key]);
}

globalThis.fetch = async (input, init = {}) => {
  const requestUrl = typeof input === "string" || input instanceof URL ? String(input) : input.url;
  const url = new URL(requestUrl);

  if (url.hostname === "fixtures.invalid" && url.pathname.endsWith("/market-history")) {
    const request = JSON.parse(String(init.body));
    const fixture = marketFixtures[request.symbol];
    if (!fixture || !exactRequest(request, fixture.request)) {
      return json({ error: "outbound request does not match a recorded fixture" }, 422);
    }
    return json({
      data: {
        fixture: "recorded",
        symbol: fixture.request.symbol,
        request: fixture.request,
        observations: fixture.observations,
      },
      quality: "partial",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: fixture.sourceUrl,
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Recorded deterministic test fixture; not live market data"],
    });
  }

  if (url.hostname === "fixtures.invalid" && url.pathname.endsWith("/macro-series")) {
    return json({
      data: { fixture: true, observations: [{ date: "2026-07-25", value: 7.25, unit: "fixture index" }] },
      quality: "partial",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: "https://fixtures.invalid/open-finance-analyst/macro-series/503-fallback.json",
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Recorded deterministic test fixture; not live macroeconomic data"],
    });
  }

  if (url.hostname === "api.bcb.gov.br" && process.env.SMOKE_FIXTURE_MODE === "macro-503") {
    return json({ fixture: "intentional 503" }, 503);
  }

  throw new Error(`Smoke fixture has no response for ${url.href}`);
};
