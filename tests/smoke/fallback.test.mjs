import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { test } from "node:test";

import * as smokeHelpers from "./helpers.mjs";

const { assertMaterial, premiumEnvironment, repositoryRoot, withFixtureServer } = smokeHelpers;

const execFileAsync = promisify(execFile);

async function copyInstallRoot(destination) {
  await mkdir(destination, { recursive: true });
  await cp(resolve(repositoryRoot, ".agents"), resolve(destination, ".agents"), { recursive: true });
  const sourcePlugin = resolve(repositoryRoot, "plugins/open-finance-analyst");
  const targetPlugin = resolve(destination, "plugins/open-finance-analyst");
  await mkdir(targetPlugin, { recursive: true });
  await cp(resolve(sourcePlugin, ".codex-plugin"), resolve(targetPlugin, ".codex-plugin"), { recursive: true });
  await cp(resolve(sourcePlugin, ".mcp.json"), resolve(targetPlugin, ".mcp.json"));
  await cp(resolve(sourcePlugin, "skills"), resolve(targetPlugin, "skills"), { recursive: true });
  await cp(resolve(sourcePlugin, "mcp-server/node/dist"), resolve(targetPlugin, "mcp-server/node/dist"), { recursive: true });
  await cp(resolve(sourcePlugin, "mcp-server/node/package.json"), resolve(targetPlugin, "mcp-server/node/package.json"));
}

async function runVerifier(root, options = {}) {
  const script = resolve(repositoryRoot, "scripts/verify-install.mjs");
  return execFileAsync(process.execPath, [script, "--root", root], {
    cwd: repositoryRoot,
    ...options,
  });
}

test("fixture spawn uses a Node 18 CommonJS preload and an allowlisted environment", () => {
  assert.equal(typeof smokeHelpers.fixtureServerOptions, "function");
  const options = smokeHelpers.fixtureServerOptions(resolve(repositoryRoot, "work/smoke-home"), {});
  assert.equal(options.command, process.execPath);
  assert.deepEqual(options.args.slice(0, 2), ["--require", options.fixturePreload]);
  assert.match(options.fixturePreload, /fixture-fetch\.cjs$/);
  assert.equal("NODE_OPTIONS" in options.env, false);
  assert.equal("PREMIUM_PROVIDER_API_KEY" in options.env, false);
  assert.equal("PREMIUM_PROVIDER_BASE_URL" in options.env, false);
});

test("hostile inherited premium credentials cannot enable an unconfigured fallback", async () => {
  const originalKey = process.env.PREMIUM_PROVIDER_API_KEY;
  const originalUrl = process.env.PREMIUM_PROVIDER_BASE_URL;
  process.env.PREMIUM_PROVIDER_API_KEY = "hostile-parent-key";
  process.env.PREMIUM_PROVIDER_BASE_URL = "https://hostile-parent.invalid/";
  try {
    await withFixtureServer(async (client) => {
      const status = await client.callTool({ name: "finance_source_status", arguments: {} });
      assert.equal(status.structuredContent.premiumFallback, false);
      const result = await client.callTool({
        name: "finance_macro_series",
        arguments: { source: "brazil-bcb", seriesId: 1178, unit: "percent_per_year" },
      });
      assert.equal(result.isError, true);
      assert.doesNotMatch(JSON.stringify(result), /hostile-parent|fallback|substitut/i);
    }, { SMOKE_FIXTURE_MODE: "macro-503" });
  } finally {
    if (originalKey === undefined) delete process.env.PREMIUM_PROVIDER_API_KEY;
    else process.env.PREMIUM_PROVIDER_API_KEY = originalKey;
    if (originalUrl === undefined) delete process.env.PREMIUM_PROVIDER_BASE_URL;
    else process.env.PREMIUM_PROVIDER_BASE_URL = originalUrl;
  }
});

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
      quality: "partial",
      warnings: [
        "Recorded deterministic test fixture; not live macroeconomic data",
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
  const verified = await execFileAsync(process.execPath, [script], {
    cwd: repositoryRoot,
    env: { ...process.env, OPEN_FINANCE_VERIFY_TIMEOUT_MS: "30000" },
    timeout: 5_000,
  });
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

test("copied installation preserves the Node ESM package boundary", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "open-finance-esm-"));
  const copiedRoot = join(temporary, "root");
  try {
    await copyInstallRoot(copiedRoot);
    const packagePath = resolve(copiedRoot, "plugins/open-finance-analyst/mcp-server/node/package.json");
    const exists = await readFile(packagePath, "utf8").then(() => true, () => false);
    assert.equal(exists, true, "copied install must include the Node package metadata");
    const packageJson = JSON.parse(await readFile(packagePath, "utf8"));
    assert.equal(packageJson.type, "module");
  } finally {
    await rm(temporary, { force: true, recursive: true });
  }
});

test("installation verification requires the exact sorted skill set", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "open-finance-skills-"));
  const copiedRoot = join(temporary, "root");
  try {
    await copyInstallRoot(copiedRoot);
    await rm(resolve(copiedRoot, "plugins/open-finance-analyst/skills/analyze-company"), { force: true, recursive: true });
    await assert.rejects(
      runVerifier(copiedRoot),
      (error) => {
        assert.match(error.stderr, /required skills/i);
        assert.match(error.stderr, /analyze-company/);
        return true;
      },
    );
  } finally {
    await rm(temporary, { force: true, recursive: true });
  }
});

test("installation verification rejects relative manifest paths that escape the root", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "open-finance-escape-"));
  const copiedRoot = join(temporary, "root");
  const escapedPlugin = join(temporary, "escaped-plugin");
  try {
    await copyInstallRoot(copiedRoot);
    await cp(resolve(copiedRoot, "plugins/open-finance-analyst"), escapedPlugin, { recursive: true });
    const marketplacePath = resolve(copiedRoot, ".agents/plugins/marketplace.json");
    const marketplace = JSON.parse(await readFile(marketplacePath, "utf8"));
    marketplace.plugins[0].source.path = "../escaped-plugin";
    await writeFile(marketplacePath, `${JSON.stringify(marketplace, null, 2)}\n`, "utf8");
    await assert.rejects(
      runVerifier(copiedRoot),
      (error) => {
        assert.match(error.stderr, /escapes.*root/i);
        return true;
      },
    );
  } finally {
    await rm(temporary, { force: true, recursive: true });
  }
});

test("closed-stdin timeout escalates, captures diagnostics, and reaps the child", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "open-finance-timeout-"));
  const copiedRoot = join(temporary, "root");
  const dist = resolve(copiedRoot, "plugins/open-finance-analyst/mcp-server/node/dist");
  const entrypoint = join(dist, "index.js");
  const realEntrypoint = join(dist, "real-index.js");
  const markerPath = join(temporary, "first-spawn.marker");
  const pidPath = join(temporary, "hanging.pid");
  try {
    await copyInstallRoot(copiedRoot);
    await rename(entrypoint, realEntrypoint);
    await writeFile(entrypoint, [
      'import { existsSync, writeFileSync } from "node:fs";',
      `const marker = ${JSON.stringify(markerPath)};`,
      `const pidPath = ${JSON.stringify(pidPath)};`,
      'if (!existsSync(marker)) {',
      '  writeFileSync(marker, "first");',
      '  await import("./real-index.js");',
      '} else {',
      '  writeFileSync(pidPath, String(process.pid));',
      '  process.stderr.write(("fixture-noise-" + "x".repeat(180) + "\\n").repeat(2000));',
      '  process.stderr.write("fixture ignoring SIGTERM\\n");',
      '  process.on("SIGTERM", () => process.stderr.write("fixture received SIGTERM\\n"));',
      '  setInterval(() => undefined, 1000);',
      '}',
      '',
    ].join("\n"), "utf8");

    const startedAt = Date.now();
    await assert.rejects(
      runVerifier(copiedRoot, {
        env: { ...process.env, OPEN_FINANCE_VERIFY_TIMEOUT_MS: "50" },
        timeout: 1_500,
        maxBuffer: 2 * 1024 * 1024,
      }),
      (error) => {
        assert.equal(error.killed, false);
        assert.ok(Buffer.byteLength(error.stderr, "utf8") < 10_000, "reported diagnostics must be byte bounded");
        assert.ok(error.stderr.split("\n").length <= 82, "reported diagnostics must be line bounded");
        assert.match(error.stderr, /diagnostics truncated/i);
        assert.match(error.stderr, /fixture ignoring SIGTERM/);
        if (process.platform !== "win32") assert.match(error.stderr, /fixture received SIGTERM/);
        return true;
      },
    );
    assert.ok(Date.now() - startedAt < 1_500, "verifier timeout must remain bounded");
    const pid = Number(await readFile(pidPath, "utf8"));
    assert.throws(() => process.kill(pid, 0), /ESRCH/);
  } finally {
    try {
      const pid = Number(await readFile(pidPath, "utf8"));
      process.kill(pid, "SIGKILL");
    } catch {}
    await rm(temporary, { force: true, recursive: true });
  }
});
