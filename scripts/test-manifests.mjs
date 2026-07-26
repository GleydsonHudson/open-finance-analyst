import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (relativePath) =>
  JSON.parse(readFileSync(join(root, relativePath), "utf8"));
const marketplace = readJson(".agents/plugins/marketplace.json");
const plugin = readJson("plugins/open-finance-analyst/.codex-plugin/plugin.json");
const mcp = readJson("plugins/open-finance-analyst/.mcp.json");
const packageJson = readJson("package.json");
const readme = readFileSync(join(root, "README.md"), "utf8");
const ciWorkflow = readFileSync(join(root, ".github/workflows/ci.yml"), "utf8");
const isIgnored = (path) =>
  spawnSync("git", ["check-ignore", "--quiet", "--no-index", path], { cwd: root }).status === 0;

assert.equal(marketplace.name, "open-finance-analyst");
assert.equal(marketplace.plugins[0].name, "open-finance-analyst");
assert.equal(plugin.name, "open-finance-analyst");
assert.equal(plugin.license, "Apache-2.0");
assert.equal(plugin.skills, "./skills/");
assert.deepEqual(mcp.mcpServers["open-finance-analyst"].args, ["./mcp-server/node/dist/index.js"]);
assert.equal(mcp.mcpServers["open-finance-analyst"].cwd, ".");
assert.equal(packageJson.engines.node, ">=18");
assert.equal(
  packageJson.scripts.test,
  "node --test scripts/test-manifests.mjs plugins/open-finance-analyst/tests/routing/test-routing.mjs plugins/open-finance-analyst/tests/routing/test-specialists.mjs",
);
assert.equal(
  packageJson.scripts["test:routing"],
  "node --test plugins/open-finance-analyst/tests/routing/test-routing.mjs plugins/open-finance-analyst/tests/routing/test-specialists.mjs",
);
assert.equal(packageJson.scripts["test:smoke"], "node --test tests/smoke/*.test.mjs");
assert.equal(
  packageJson.scripts["test:live"],
  "npm run test --workspace @open-finance-analyst/mcp-node -- tests/providers/live.test.ts",
);
assert.equal(packageJson.scripts["verify:install"], "node scripts/verify-install.mjs");
assert.match(readme, /macOS, Windows, and Linux/);
assert.doesNotMatch(ciWorkflow, /actions\/(?:checkout|setup-node|setup-python)@v[1-6]\b/);
assert.match(ciWorkflow, /actions\/checkout@v7/);
assert.match(ciWorkflow, /actions\/setup-node@v7/);
assert.match(ciWorkflow, /actions\/setup-python@v7/);
assert.equal(isIgnored("plugins/open-finance-analyst/mcp-server/python/build/wheel/temp.txt"), true);
assert.equal(isIgnored("plugins/open-finance-analyst/mcp-server/python/src/open_finance_analytics.egg-info/PKG-INFO"), true);
assert.equal(isIgnored("plugins/other/source/build/security.ts"), false);
assert.equal(isIgnored("build/security.ts"), false);
assert.equal(isIgnored("plugins/other/source/payload.egg-info/PKG-INFO"), false);
assert.equal(isIgnored("payload.egg-info/PKG-INFO"), false);
assert.equal(existsSync(join(root, "docs/superpowers")), false);
