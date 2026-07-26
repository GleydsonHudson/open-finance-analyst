import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (relativePath) =>
  JSON.parse(readFileSync(join(root, relativePath), "utf8"));
const marketplace = readJson(".agents/plugins/marketplace.json");
const plugin = readJson("plugins/open-finance-analyst/.codex-plugin/plugin.json");
const packageJson = readJson("package.json");
const readme = readFileSync(join(root, "README.md"), "utf8");

assert.equal(marketplace.name, "open-finance-analyst");
assert.equal(marketplace.plugins[0].name, "open-finance-analyst");
assert.equal(plugin.name, "open-finance-analyst");
assert.equal(plugin.license, "Apache-2.0");
assert.equal(plugin.skills, undefined, "plugin manifest must not declare absent skills");
assert.equal(packageJson.engines.node, ">=18");
assert.match(readme, /macOS, Windows, and Linux/);
assert.equal(existsSync(join(root, "docs/superpowers")), false);
