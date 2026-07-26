import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { test } from "node:test";

import {
  assertMaterial,
  premiumEnvironment,
  repositoryRoot,
  withFixtureServer,
} from "./helpers.mjs";

const execFileAsync = promisify(execFile);

test("a 503 does not silently substitute an unconfigured fallback", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_macro_series",
      arguments: { source: "brazil-bcb", seriesId: 1178, unit: "percent_per_year" },
    });
    assert.equal(result.isError, true);
    assert.doesNotMatch(JSON.stringify(result), /fallback|substitut/i);
  }, { SMOKE_FIXTURE_MODE: "macro-503" });
});

test("a configured 503 fallback identifies both its fixture and substitution", async () => {
  await withFixtureServer(async (client) => {
    const result = await client.callTool({
      name: "finance_macro_series",
      arguments: { source: "brazil-bcb", seriesId: 1178, unit: "percent_per_year" },
    });
    const value = assertMaterial(result, {
      sourceUrl: "https://fixtures.invalid/open-finance-analyst/macro-series/503-fallback.json",
      provider: "smoke-test-fixture",
      asOf: "2026-07-25",
      quality: "verified",
      warnings: [
        "Deterministic test fixture; not live macroeconomic data",
        "Used configured fallback configured-premium-macro instead of brazil-bcb",
      ],
      units: "fallback provider reported",
      currency: null,
    });
    assert.equal(value.data.fixture, true);
  }, { ...premiumEnvironment, SMOKE_FIXTURE_MODE: "macro-503" });
});

test("installation verification starts the bundle and rejects a missing artifact root", async () => {
  const script = resolve(repositoryRoot, "scripts/verify-install.mjs");
  const verified = await execFileAsync(process.execPath, [script], { cwd: repositoryRoot });
  assert.match(verified.stdout, /12 tools/);
  assert.match(verified.stdout, /10 skills/);

  const missingRoot = await mkdtemp(join(tmpdir(), "open-finance-missing-"));
  try {
    await assert.rejects(
      execFileAsync(process.execPath, [script, "--root", missingRoot], { cwd: repositoryRoot }),
      (error) => error && typeof error === "object" && error.code !== 0,
    );
  } finally {
    await rm(missingRoot, { force: true, recursive: true });
  }
});
