import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const smokeDirectory = dirname(fileURLToPath(import.meta.url));
export const repositoryRoot = resolve(smokeDirectory, "../..");
export const bundledServer = resolve(
  repositoryRoot,
  "plugins/open-finance-analyst/mcp-server/node/dist/index.js",
);
const fixturePreload = resolve(smokeDirectory, "fixtures/fixture-fetch.mjs");

function childEnvironment(overrides = {}) {
  return Object.fromEntries(
    Object.entries({
      ...process.env,
      NODE_OPTIONS: `--import=${pathToFileURL(fixturePreload).href}`,
      ...overrides,
    }).filter(([, value]) => typeof value === "string"),
  );
}

export async function withFixtureServer(run, environment = {}) {
  const isolatedHome = await mkdtemp(join(tmpdir(), "open-finance-smoke-"));
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [bundledServer],
    cwd: repositoryRoot,
    env: childEnvironment({
      HOME: isolatedHome,
      USERPROFILE: isolatedHome,
      APPDATA: isolatedHome,
      LOCALAPPDATA: isolatedHome,
      XDG_CACHE_HOME: isolatedHome,
      ...environment,
    }),
    stderr: "pipe",
  });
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

export async function assertMarketFixture({ assetKind, currency, symbol }) {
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
      sourceUrl: `https://fixtures.invalid/open-finance-analyst/market-history/${assetKind}.json`,
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "verified",
      warnings: [
        "Deterministic test fixture; not live market data",
        "Used configured fallback configured-premium-market instead of yfinance",
      ],
      units: "close price",
      currency,
    });
    assert.equal(value.data.assetKind, assetKind);
    assert.equal(value.data.symbol, symbol);
    assert.equal(value.data.fixture, true);
  }, premiumEnvironment);
}
