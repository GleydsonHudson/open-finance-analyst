import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const smokeDirectory = dirname(fileURLToPath(import.meta.url));
export const repositoryRoot = resolve(smokeDirectory, "../..");
export const bundledServer = resolve(
  repositoryRoot,
  "plugins/open-finance-analyst/mcp-server/node/dist/index.js",
);
const fixturePreload = resolve(smokeDirectory, "fixtures/fixture-fetch.cjs");
const inheritedEnvironmentKeys = [
  "COMSPEC", "PATH", "Path", "PATHEXT", "SYSTEMROOT", "SystemRoot", "TEMP", "TMP", "TMPDIR",
];
const fixtureEnvironmentKeys = new Set([
  "PREMIUM_PROVIDER_API_KEY",
  "PREMIUM_PROVIDER_BASE_URL",
  "SMOKE_FIXTURE_MODE",
]);

function inheritedEnvironment() {
  return Object.fromEntries(inheritedEnvironmentKeys.flatMap((key) => (
    typeof process.env[key] === "string" ? [[key, process.env[key]]] : []
  )));
}

export function fixtureServerOptions(isolatedHome, environment = {}) {
  const explicitEnvironment = Object.fromEntries(Object.entries(environment).filter(
    ([key, value]) => fixtureEnvironmentKeys.has(key) && typeof value === "string",
  ));
  return {
    command: process.execPath,
    args: ["--require", fixturePreload, bundledServer],
    cwd: repositoryRoot,
    env: {
      ...inheritedEnvironment(),
      HOME: isolatedHome,
      USERPROFILE: isolatedHome,
      APPDATA: isolatedHome,
      LOCALAPPDATA: isolatedHome,
      XDG_CACHE_HOME: isolatedHome,
      ...explicitEnvironment,
    },
    fixturePreload,
    stderr: "pipe",
  };
}

function cacheDirectory(isolatedHome) {
  if (process.platform === "win32") return join(isolatedHome, "OpenFinanceAnalyst", "cache");
  if (process.platform === "darwin") return join(isolatedHome, "Library", "Caches", "open-finance-analyst");
  return join(isolatedHome, "open-finance-analyst");
}

function fixtureCacheKey(provider, endpoint, parameters) {
  return createHash("sha256")
    .update(`${provider}\n${endpoint}\n${JSON.stringify(parameters)}`)
    .digest("hex");
}

const retrievedAt = "2026-07-26T12:00:00.000Z";
const cacheFixtures = {
  "brazil-treasury": {
    key: fixtureCacheKey("brazil-treasury", "/tesouro-direto/rates", {}),
    value: {
      data: { bonds: [{
        baseDate: "2026-07-25", buyPrice: 1234.56, buyRate: 6.25,
        maturityDate: "2035-05-15", name: "Tesouro Fixture", sellPrice: 1230, sellRate: 6.3,
      }] },
      quality: "partial",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: "https://fixtures.invalid/open-finance-analyst/bonds/brazil-recorded.json",
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Recorded deterministic test fixture; not live Brazilian Treasury data"],
    },
  },
  "us-treasury": {
    key: fixtureCacheKey("us-treasury", "/auctions_query", { limit: 1, securityType: "Bond" }),
    value: {
      data: { bonds: [{
        auctionDate: "2026-07-24", couponRate: 4, cusip: "TEST00001", highYield: 4.125,
        issueDate: "2026-07-31", maturityDate: "2046-07-31", securityTerm: "20-Year Bond Fixture",
      }] },
      quality: "partial",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: "https://fixtures.invalid/open-finance-analyst/bonds/us-recorded.json",
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Recorded deterministic test fixture; not live U.S. Treasury data"],
    },
  },
  "world-bank": {
    key: fixtureCacheKey("world-bank", "/country/ZZ/indicator/TEST.FIXTURE", { country: "ZZ", indicator: "TEST.FIXTURE" }),
    value: {
      data: {
        country: "ZZ", indicator: "TEST.FIXTURE",
        observations: [
          { date: "2025", value: 123.5, unit: "TEST.FIXTURE" },
          { date: "2024", value: 120.25, unit: "TEST.FIXTURE" },
        ],
      },
      quality: "partial",
      retrievedAt,
      sources: [{
        provider: "smoke-test-fixture",
        url: "https://fixtures.invalid/open-finance-analyst/macro/world-bank-recorded.json",
        retrievedAt,
        asOf: "2026-07-25",
      }],
      warnings: ["Recorded deterministic test fixture; not live World Bank data"],
    },
  },
};

async function installCacheFixtures(isolatedHome, fixtureNames) {
  if (fixtureNames.length === 0) return;
  const directory = cacheDirectory(isolatedHome);
  await mkdir(directory, { recursive: true });
  for (const name of fixtureNames) {
    const fixture = cacheFixtures[name];
    assert.ok(fixture, `Unknown cache fixture: ${name}`);
    await writeFile(join(directory, `${fixture.key}.json`), JSON.stringify({
      expiresAt: Date.now() + 60_000,
      value: fixture.value,
    }), "utf8");
  }
}

export async function withFixtureServer(run, environment = {}, options = {}) {
  const isolatedHome = await mkdtemp(join(tmpdir(), "open-finance-smoke-"));
  await installCacheFixtures(isolatedHome, options.cacheFixtures ?? []);
  const transport = new StdioClientTransport(fixtureServerOptions(isolatedHome, environment));
  const client = new Client({ name: "open-finance-smoke", version: "1.0.0" });
  try {
    await client.connect(transport);
    await run(client);
  } finally {
    await client.close().catch(() => undefined);
    await rm(isolatedHome, { force: true, recursive: true });
  }
}

export function structured(result) {
  assert.equal(result.isError, undefined, JSON.stringify(result));
  assert.ok(result.structuredContent && typeof result.structuredContent === "object");
  return result.structuredContent;
}

export function assertFiniteJson(value, path = "result") {
  if (typeof value === "number") {
    assert.ok(Number.isFinite(value), `${path} must be finite`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertFiniteJson(item, `${path}[${index}]`));
    return;
  }
  if (value !== null && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      assertFiniteJson(item, `${path}.${key}`);
    }
  }
}

export function assertMaterial(result, expected) {
  const value = structured(result);
  assert.equal(value.sources[0].url, expected.sourceUrl);
  assert.equal(value.sources[0].provider, expected.provider);
  assert.match(value.sources[0].retrievedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.match(value.retrievedAt, /^\d{4}-\d{2}-\d{2}T/);
  if (expected.asOf === undefined) assert.match(value.asOf, /^\d{4}-\d{2}-\d{2}T/);
  else assert.equal(value.asOf, expected.asOf);
  assert.equal(value.quality, expected.quality);
  assert.deepEqual(value.warnings, expected.warnings);
  assert.equal(value.units, expected.units);
  assert.equal(value.currency, expected.currency);
  assert.ok(Array.isArray(value.limitations) && value.limitations.length > 0);
  assertFiniteJson(value);
  assert.doesNotMatch(JSON.stringify(value), /(?:NaN|Infinity)/);
  return value;
}

export const premiumEnvironment = {
  PREMIUM_PROVIDER_API_KEY: "smoke-fixture-key",
  PREMIUM_PROVIDER_BASE_URL: "https://fixtures.invalid/open-finance-analyst/",
};

export async function assertMarketFixture({ currency, observations, sourceUrl, symbol }) {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_market_history",
      arguments: {
        symbol,
        start: "2026-07-23",
        end: "2026-07-25",
        interval: "1d",
        missingDataPolicy: "reject",
        currency,
      },
    });
    const value = assertMaterial(result, {
      sourceUrl,
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "partial",
      warnings: [
        "Recorded deterministic test fixture; not live market data",
        "Used configured fallback configured-premium-market instead of yfinance",
      ],
      units: "close price",
      currency,
    });
    assert.equal(value.data.symbol, symbol);
    assert.equal(value.data.fixture, "recorded");
    assert.deepEqual(value.data.observations, observations);
    assert.deepEqual(value.data.request, {
      symbol,
      start: "2026-07-23",
      end: "2026-07-25",
      interval: "1d",
      missingDataPolicy: "reject",
      currency,
    });
  }, premiumEnvironment);
}
