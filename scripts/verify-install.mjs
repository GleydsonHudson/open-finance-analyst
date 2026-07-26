import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const expectedTools = [
  "finance_bond_analysis",
  "finance_company_facts",
  "finance_filings",
  "finance_health",
  "finance_import_portfolio",
  "finance_macro_series",
  "finance_market_history",
  "finance_portfolio_analysis",
  "finance_read_sheet",
  "finance_risk_metrics",
  "finance_source_status",
  "finance_write_sheet",
];
const requiredSkills = [
  "analyze-company",
  "analyze-financial-risk",
  "analyze-macroeconomics",
  "analyze-portfolio",
  "analyze-public-bonds",
  "analyze-real-estate-funds",
  "open-finance-analyst",
  "research-financial-markets",
  "screen-financial-assets",
  "setup-finance-data",
];
const MAX_DIAGNOSTIC_BYTES = 8 * 1024;
const MAX_DIAGNOSTIC_LINES = 64;

function requestedRoot(arguments_) {
  if (arguments_.length === 0) return defaultRoot;
  if (arguments_.length === 2 && arguments_[0] === "--root") return resolve(arguments_[1]);
  throw new Error("Usage: node scripts/verify-install.mjs [--root PATH]");
}

async function requireFile(path, label) {
  try {
    await access(path, constants.R_OK);
  } catch {
    throw new Error(`${label} is missing: ${path}`);
  }
}

async function readJson(path, label) {
  await requireFile(path, label);
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new Error(`${label} is not valid JSON: ${path}`);
  }
}

function relativeTarget(root, base, value, label) {
  assert.equal(typeof value, "string", `${label} must be a string`);
  assert.equal(isAbsolute(value), false, `${label} must be relative`);
  const target = resolve(base, value);
  const fromRoot = relative(root, target);
  if (fromRoot === ".." || fromRoot.startsWith(`..${sep}`) || isAbsolute(fromRoot)) {
    throw new Error(`${label} escapes the installation root`);
  }
  return target;
}

async function verifySkills(skillRoot) {
  const entries = await readdir(skillRoot, { withFileTypes: true });
  const skillDirectories = entries.filter((entry) => entry.isDirectory()).sort((a, b) => (
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  ));
  const skillNames = skillDirectories.map(({ name }) => name);
  if (JSON.stringify(skillNames) !== JSON.stringify(requiredSkills)) {
    const missing = requiredSkills.filter((name) => !skillNames.includes(name));
    const unexpected = skillNames.filter((name) => !requiredSkills.includes(name));
    throw new Error(`Plugin required skills mismatch; missing: ${missing.join(", ") || "none"}; unexpected: ${unexpected.join(", ") || "none"}`);
  }

  for (const entry of skillDirectories) {
    const directory = join(skillRoot, entry.name);
    const skillPath = join(directory, "SKILL.md");
    const metadataPath = join(directory, "agents", "openai.yaml");
    await requireFile(skillPath, `${entry.name} skill`);
    await requireFile(metadataPath, `${entry.name} metadata`);
    const skill = await readFile(skillPath, "utf8");
    const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(skill)?.[1];
    assert.ok(frontmatter, `${entry.name} skill frontmatter is missing`);
    assert.match(frontmatter, new RegExp(`(?:^|\\n)name:\\s*${entry.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(?:\\n|$)`));
    assert.match(frontmatter, /(?:^|\n)description:\s*\S.+(?:\n|$)/);

    const metadata = await readFile(metadataPath, "utf8");
    assert.match(metadata, /^interface:\s*$/m, `${entry.name} metadata interface is missing`);
    assert.match(metadata, /^\s+display_name:\s*"[^"]+"\s*$/m, `${entry.name} display_name is missing`);
    assert.match(metadata, /^\s+short_description:\s*"[^"]+"\s*$/m, `${entry.name} short_description is missing`);
    assert.match(metadata, /^\s+default_prompt:\s*"[^"]+"\s*$/m, `${entry.name} default_prompt is missing`);

    const linkedReferences = [...skill.matchAll(/\]\((references\/[^)#?]+)(?:#[^)]+)?\)/g)]
      .map((match) => match[1]);
    const referenceRoot = join(directory, "references");
    const referenceEntries = await readdir(referenceRoot, { withFileTypes: true });
    const referenceFiles = referenceEntries.filter((item) => item.isFile()).map((item) => `references/${item.name}`).sort();
    assert.deepEqual([...new Set(linkedReferences)].sort(), referenceFiles, `${entry.name} references must all exist and be linked`);
    for (const reference of referenceFiles) await requireFile(join(directory, reference), `${entry.name} reference`);
  }
  return skillDirectories.length;
}

function commandEnvironment(temporaryHome) {
  return Object.fromEntries(Object.entries({
    ...process.env,
    HOME: temporaryHome,
    USERPROFILE: temporaryHome,
    APPDATA: temporaryHome,
    LOCALAPPDATA: temporaryHome,
    XDG_CACHE_HOME: temporaryHome,
  }).filter(([, value]) => typeof value === "string"));
}

function positiveTimeout(value, fallback) {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= 60_000 ? parsed : fallback;
}

async function waitForClose(close, milliseconds) {
  let timer;
  const timeout = new Promise((resolveTimeout) => {
    timer = setTimeout(() => resolveTimeout(undefined), milliseconds);
  });
  try {
    return await Promise.race([close, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function diagnosticCollector() {
  let tail = "";
  let truncated = false;
  return {
    append(chunk) {
      tail += chunk.toString("utf8");
      const lines = tail.split("\n");
      if (lines.length > MAX_DIAGNOSTIC_LINES) {
        tail = lines.slice(-MAX_DIAGNOSTIC_LINES).join("\n");
        truncated = true;
      }
      const bytes = Buffer.from(tail, "utf8");
      if (bytes.byteLength > MAX_DIAGNOSTIC_BYTES) {
        tail = bytes.subarray(bytes.byteLength - MAX_DIAGNOSTIC_BYTES).toString("utf8").replace(/^\uFFFD+/, "");
        truncated = true;
      }
    },
    text() {
      return `${truncated ? "[diagnostics truncated]\n" : ""}${tail}`;
    },
  };
}

async function verifyClosedStdin(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  const diagnostics = diagnosticCollector();
  child.stderr.on("data", (chunk) => diagnostics.append(chunk));
  let closed = false;
  const close = new Promise((resolveClose, rejectClose) => {
    child.once("error", rejectClose);
    child.once("close", (code, signal) => {
      closed = true;
      resolveClose({ code, signal });
    });
  });
  const timeoutMs = positiveTimeout(process.env.OPEN_FINANCE_VERIFY_TIMEOUT_MS, 5_000);
  const graceMs = positiveTimeout(process.env.OPEN_FINANCE_VERIFY_KILL_GRACE_MS, 250);
  const first = await waitForClose(close, timeoutMs);
  if (first !== undefined) {
    assert.equal(first.code, 0, `Bundled stdio MCP closed-stdin probe failed: ${diagnostics.text()}`);
    return;
  }

  child.kill("SIGTERM");
  await waitForClose(close, graceMs);
  if (!closed) {
    child.kill("SIGKILL");
    await waitForClose(close, graceMs);
  }
  if (!closed) throw new Error(`Bundled stdio MCP could not be reaped after timeout: ${diagnostics.text()}`);
  await close;
  throw new Error(`Bundled stdio MCP did not exit after closed stdin: ${diagnostics.text()}`);
}

async function verifyServer(command, args, cwd, env) {
  const transport = new StdioClientTransport({ command, args, cwd, env, stderr: "pipe" });
  const client = new Client({ name: "open-finance-install-verifier", version: "1.0.0" });
  try {
    await client.connect(transport);
    const health = await client.callTool({ name: "finance_health", arguments: {} });
    assert.equal(health.isError, undefined, "finance_health returned an error");
    assert.ok(health.structuredContent && typeof health.structuredContent === "object", "finance_health has no structured content");
    assert.match(health.structuredContent.nodeVersion, /^v\d+\./, "finance_health nodeVersion is invalid");
    assert.equal(typeof health.structuredContent.pythonAvailable, "boolean", "finance_health python status is invalid");

    const listing = await client.listTools();
    const names = listing.tools.map(({ name }) => name).sort();
    assert.deepEqual(names, expectedTools, "Bundled MCP must expose exactly the supported 12 tools");
    assert.equal(listing.nextCursor, undefined, "Unexpected additional tool page");
  } finally {
    await client.close().catch(() => undefined);
  }
  await verifyClosedStdin(command, args, cwd, env);
}

async function main() {
  const root = requestedRoot(process.argv.slice(2));
  const marketplacePath = join(root, ".agents", "plugins", "marketplace.json");
  const marketplace = await readJson(marketplacePath, "Marketplace manifest");
  assert.equal(marketplace.name, "open-finance-analyst");
  assert.ok(Array.isArray(marketplace.plugins) && marketplace.plugins.length === 1, "Marketplace plugin entry is invalid");
  const marketplacePlugin = marketplace.plugins[0];
  assert.equal(marketplacePlugin.name, "open-finance-analyst");
  assert.equal(marketplacePlugin.source?.source, "local");

  const pluginDirectory = relativeTarget(root, root, marketplacePlugin.source.path, "Marketplace plugin path");
  const plugin = await readJson(join(pluginDirectory, ".codex-plugin", "plugin.json"), "Plugin manifest");
  assert.equal(plugin.name, "open-finance-analyst");
  const skillRoot = relativeTarget(root, pluginDirectory, plugin.skills, "Plugin skills path");
  const mcpManifestPath = relativeTarget(root, pluginDirectory, plugin.mcpServers, "Plugin MCP manifest path");
  const mcpManifest = await readJson(mcpManifestPath, "MCP manifest");
  const server = mcpManifest.mcpServers?.["open-finance-analyst"];
  assert.ok(server && server.command === "node" && Array.isArray(server.args), "Bundled MCP configuration is invalid");
  const serverCwd = relativeTarget(root, pluginDirectory, server.cwd, "Bundled MCP cwd");
  assert.equal(server.args.length, 1, "Bundled MCP must have one entrypoint argument");
  assert.equal(typeof server.args[0], "string", "Bundled MCP argument must be a string");
  assert.equal(server.args[0].includes("${"), false, "Bundled MCP argument must not contain unresolved placeholders");
  const serverEntrypoint = relativeTarget(root, serverCwd, server.args[0], "Bundled MCP entrypoint");
  await requireFile(serverEntrypoint, "Bundled MCP entrypoint");
  const skillCount = await verifySkills(skillRoot);

  const temporaryHome = await mkdtemp(join(tmpdir(), "open-finance-verify-"));
  try {
    await verifyServer(process.execPath, server.args, serverCwd, commandEnvironment(temporaryHome));
  } finally {
    await rm(temporaryHome, { force: true, recursive: true });
  }
  process.stdout.write(`Verified open-finance-analyst: ${expectedTools.length} tools, ${skillCount} skills\n`);
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`Installation verification failed: ${message}\n`);
  process.exitCode = 1;
});
