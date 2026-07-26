import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { constants } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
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

function relativeTarget(base, value, label) {
  assert.equal(typeof value, "string", `${label} must be a string`);
  assert.equal(isAbsolute(value), false, `${label} must be relative`);
  return resolve(base, value);
}

async function verifySkills(skillRoot) {
  const entries = await readdir(skillRoot, { withFileTypes: true });
  const skillDirectories = entries.filter((entry) => entry.isDirectory()).sort((a, b) => (
    a.name < b.name ? -1 : a.name > b.name ? 1 : 0
  ));
  assert.ok(skillDirectories.length > 0, "Plugin must contain skills");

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

async function verifyClosedStdin(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  let diagnostics = "";
  child.stderr.on("data", (chunk) => { diagnostics += chunk.toString("utf8"); });
  const code = await new Promise((resolveExit, rejectExit) => {
    const timeout = setTimeout(() => {
      child.kill();
      rejectExit(new Error("Bundled stdio MCP did not exit after closed stdin"));
    }, 5_000);
    child.once("error", (error) => {
      clearTimeout(timeout);
      rejectExit(error);
    });
    child.once("exit", (exitCode) => {
      clearTimeout(timeout);
      resolveExit(exitCode);
    });
  });
  assert.equal(code, 0, `Bundled stdio MCP closed-stdin probe failed: ${diagnostics}`);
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

  const pluginDirectory = relativeTarget(root, marketplacePlugin.source.path, "Marketplace plugin path");
  const plugin = await readJson(join(pluginDirectory, ".codex-plugin", "plugin.json"), "Plugin manifest");
  assert.equal(plugin.name, "open-finance-analyst");
  const skillRoot = relativeTarget(pluginDirectory, plugin.skills, "Plugin skills path");
  const mcpManifestPath = relativeTarget(pluginDirectory, plugin.mcpServers, "Plugin MCP manifest path");
  const mcpManifest = await readJson(mcpManifestPath, "MCP manifest");
  const server = mcpManifest.mcpServers?.["open-finance-analyst"];
  assert.ok(server && server.command === "node" && Array.isArray(server.args), "Bundled MCP configuration is invalid");
  const serverArgs = server.args.map((argument) => {
    assert.equal(typeof argument, "string", "Bundled MCP argument must be a string");
    return argument.replaceAll("${pluginDir}", pluginDirectory);
  });
  assert.equal(serverArgs.length, 1, "Bundled MCP must have one entrypoint argument");
  await requireFile(serverArgs[0], "Bundled MCP entrypoint");
  const skillCount = await verifySkills(skillRoot);

  const temporaryHome = await mkdtemp(join(tmpdir(), "open-finance-verify-"));
  try {
    await verifyServer(process.execPath, serverArgs, root, commandEnvironment(temporaryHome));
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
