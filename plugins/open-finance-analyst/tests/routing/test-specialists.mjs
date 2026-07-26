import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skillRoot = join(testsRoot, "..", "skills");

const contracts = {
  "analyze-company": {
    tools: ["finance_company_facts", "finance_filings", "finance_market_history", "finance_source_status"],
    reference: "valuation.md",
  },
  "analyze-macroeconomics": {
    tools: ["finance_macro_series", "finance_source_status"],
    reference: "series-selection.md",
  },
  "research-financial-markets": {
    tools: ["finance_filings", "finance_macro_series", "finance_market_history", "finance_source_status"],
    reference: "source-hierarchy.md",
  },
  "screen-financial-assets": {
    tools: ["finance_company_facts", "finance_market_history", "finance_source_status"],
    reference: "screen-contract.md",
  },
};

function readSkill(name) {
  return readFileSync(join(skillRoot, name, "SKILL.md"), "utf8");
}

test("creates all Task 10 specialist skills", () => {
  const missing = Object.keys(contracts).filter((name) => !existsSync(join(skillRoot, name, "SKILL.md")));
  assert.deepEqual(missing, [], `missing Task 10 skills: ${missing.join(", ")}`);
});

test("keeps specialist metadata minimal and tool boundaries exact", () => {
  for (const [name, contract] of Object.entries(contracts)) {
    const skill = readSkill(name);
    const frontmatter = skill.match(/^---\n([\s\S]*?)\n---\n/u)?.[1];
    assert.ok(frontmatter, `${name}: missing frontmatter`);
    const keys = [...frontmatter.matchAll(/^([a-z][a-z0-9_-]*):/gmu)].map((match) => match[1]);
    assert.deepEqual(keys, ["name", "description"], `${name}: frontmatter keys`);
    assert.match(frontmatter, new RegExp(`^name: ${name}$`, "m"));
    assert.ok(skill.split("\n").length < 500, `${name}: SKILL.md must stay under 500 lines`);

    const usedTools = [...new Set(skill.match(/finance_[a-z_]+/gu) ?? [])].sort();
    assert.deepEqual(usedTools, [...contract.tools].sort(), `${name}: exact Task 8 tools`);
    assert.match(skill, new RegExp(`references/${contract.reference.replace(".", "\\.")}`));

    const metadataPath = join(skillRoot, name, "agents", "openai.yaml");
    assert.equal(existsSync(metadataPath), true, `${name}: missing agents/openai.yaml`);
    const metadata = readFileSync(metadataPath, "utf8");
    assert.match(metadata, new RegExp(`default_prompt: "[^"]*\\$${name}[^"]*"`));
  }
});

test("requires an auditable company valuation contract", () => {
  const skill = readSkill("analyze-company");
  const reference = readFileSync(join(skillRoot, "analyze-company", "references", "valuation.md"), "utf8");
  for (const section of ["Facts", "Calculations", "Thesis", "Counter-thesis", "Scenarios", "Limitations"]) {
    assert.match(skill, new RegExp(`^### ${section}$`, "m"), `company: missing ${section} output`);
  }
  for (const assumption of ["valuation date", "currency", "method", "forecast horizon", "discount rate", "terminal growth", "share count"]) {
    assert.match(skill, new RegExp(assumption, "i"), `company: missing ${assumption} assumption`);
  }
  for (const formula of ["FCFF", "WACC", "terminal value", "enterprise value", "equity value", "per-share value"]) {
    assert.match(reference, new RegExp(formula, "i"), `valuation reference: missing ${formula}`);
  }
  assert.match(reference, /do not mix reporting periods/i);
});

test("preserves macro frequency, vintage, and transformation provenance", () => {
  const skill = readSkill("analyze-macroeconomics");
  const reference = readFileSync(join(skillRoot, "analyze-macroeconomics", "references", "series-selection.md"), "utf8");
  for (const term of ["frequency", "vintage", "release date", "observation date", "transformation", "unit"] ) {
    assert.match(`${skill}\n${reference}`, new RegExp(term, "i"), `macro: missing ${term}`);
  }
  assert.match(reference, /do not silently mix frequencies/i);
  assert.match(reference, /revision|revised/i);
});

test("enforces source hierarchy and explicit source status", () => {
  const skill = readSkill("research-financial-markets");
  const reference = readFileSync(join(skillRoot, "research-financial-markets", "references", "source-hierarchy.md"), "utf8");
  assert.match(skill, /primary sources? before secondary sources?/i);
  assert.match(skill, /source status/i);
  for (const status of ["available", "unavailable", "stale", "partial"] ) {
    assert.match(reference, new RegExp(status, "i"), `research: missing ${status} source status`);
  }
  assert.match(reference, /filing|regulator|central bank/i);
  assert.match(reference, /retriev|accessed/i);
});

test("defines a reproducible screen without invented data", () => {
  const skill = readSkill("screen-financial-assets");
  const reference = readFileSync(join(skillRoot, "screen-financial-assets", "references", "screen-contract.md"), "utf8");
  for (const field of ["universe", "filters", "ranking", "as-of date", "missing-data policy"]) {
    assert.match(`${skill}\n${reference}`, new RegExp(field, "i"), `screen: missing ${field}`);
  }
  assert.match(skill, /do not invent|never invent/i);
  assert.match(reference, /exclude|rank last|insufficient data/i);
  assert.match(reference, /tie-break/i);
});
