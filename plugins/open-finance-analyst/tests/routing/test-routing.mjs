import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const testsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pluginRoot = resolve(testsRoot, "..");
const casesPath = join(testsRoot, "routing", "router-cases.yaml");
const routerPath = join(pluginRoot, "skills", "open-finance-analyst", "SKILL.md");
const matrixPath = join(pluginRoot, "skills", "open-finance-analyst", "references", "routing-matrix.md");
const setupPath = join(pluginRoot, "skills", "setup-finance-data", "SKILL.md");
const routerMetadataPath = join(pluginRoot, "skills", "open-finance-analyst", "agents", "openai.yaml");
const setupMetadataPath = join(pluginRoot, "skills", "setup-finance-data", "agents", "openai.yaml");

for (const path of [routerPath, matrixPath, setupPath, routerMetadataPath, setupMetadataPath]) {
  assert.equal(existsSync(path), true, `missing routing artifact: ${path}`);
}

const parseCases = (source) =>
  [...source.matchAll(/^- request: "([^"]+)"\n  expected_skill: "([a-z0-9-]+)"$/gmu)]
    .map(([, request, expectedSkill]) => ({ request, expectedSkill }));

const cases = parseCases(readFileSync(casesPath, "utf8"));
assert.equal(cases.length, 4, "all routing cases must parse");

const router = readFileSync(routerPath, "utf8");
const matrix = readFileSync(matrixPath, "utf8");
const setup = readFileSync(setupPath, "utf8");
const routerMetadata = readFileSync(routerMetadataPath, "utf8");
const setupMetadata = readFileSync(setupMetadataPath, "utf8");

for (const { request, expectedSkill } of cases) {
  assert.match(matrix, new RegExp(`\\| ${expectedSkill} \\|`), `${request} must route to ${expectedSkill}`);
}

const routedSkills = [
  "analyze-company",
  "analyze-portfolio",
  "analyze-financial-risk",
  "analyze-public-bonds",
  "analyze-real-estate-funds",
  "analyze-macroeconomics",
  "screen-financial-assets",
  "research-financial-markets",
  "setup-finance-data",
];
for (const skill of routedSkills) assert.match(matrix, new RegExp(`\\| ${skill} \\|`));

for (const field of ["asset", "objective", "as-of date", "base currency", "tax residence"]) {
  assert.match(router, new RegExp(field, "i"), `router must address ${field}`);
}
assert.match(router, /smallest specialist set/i);
assert.match(setup, /finance_health/);
assert.match(setup, /finance_source_status/);
assert.match(setup, /node plugins\/open-finance-analyst\/scripts\/setup-python\.mjs --approve/);
assert.match(setup, /approval/i);
assert.ok(setup.indexOf("finance_source_status") < setup.indexOf("Request explicit approval"));
assert.match(routerMetadata, /default_prompt: "[^"]*\$open-finance-analyst[^"]*"/);
assert.match(setupMetadata, /default_prompt: "[^"]*\$setup-finance-data[^"]*"/);
