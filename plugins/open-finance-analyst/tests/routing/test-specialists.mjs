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
  "analyze-portfolio": {
    tools: ["finance_import_portfolio", "finance_market_history", "finance_portfolio_analysis", "finance_read_sheet", "finance_write_sheet"],
    reference: "portfolio-contract.md",
  },
  "analyze-financial-risk": {
    tools: ["finance_market_history", "finance_portfolio_analysis", "finance_risk_metrics"],
    reference: "risk-conventions.md",
  },
  "analyze-public-bonds": {
    tools: ["finance_bond_analysis", "finance_macro_series", "finance_market_history"],
    reference: "bond-conventions.md",
  },
  "analyze-real-estate-funds": {
    tools: ["finance_company_facts", "finance_filings", "finance_market_history"],
    reference: "fii-reit-comparison.md",
  },
};

function readSkill(name) {
  return readFileSync(join(skillRoot, name, "SKILL.md"), "utf8");
}

function normalizeEquation(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("×", "*")
    .replaceAll("−", "-")
    .replaceAll("–", "-")
    .replaceAll("_", "")
    .replace(/\s+/gu, "");
}

const requiredValuationEquations = [
  "NOPAT = EBIT * (1 - normalized tax rate)",
  "FCFF = NOPAT + depreciation and amortization - capital expenditure - increase in net working capital",
  "WACC = equity weight * cost of equity + debt weight * pre-tax cost of debt * (1 - tax rate)",
  "terminal value = FCFF(n+1) / (WACC - terminal growth)",
  "enterprise value = PV of forecast FCFF + PV of terminal value",
  "equity value = enterprise value - debt - debt-like claims + cash + non-operating assets",
  "per-share value = equity value / diluted share count",
];

const requiredAssumptions = new Map([
  ["valuation date", /available on or before/i],
  ["currency", /reporting, model, and market-price/i],
  ["method", /primary method and independent cross-check/i],
  ["forecast horizon", /years and transition logic/i],
  ["operating drivers", /revenue, margin, tax, and reinvestment/i],
  ["discount rate", /cost-of-capital inputs and weighting convention/i],
  ["terminal assumption", /terminal growth or exit multiple and rationale/i],
  ["bridge to equity", /debt, cash, minorities, leases, pensions, and other claims/i],
  ["share count", /diluted share count and disclose dilution treatment/i],
]);

function valuationContractErrors(reference) {
  const errors = [];
  const equations = new Set(
    [...reference.matchAll(/^- `([^`]+)`/gmu)].map((match) => normalizeEquation(match[1])),
  );
  for (const equation of requiredValuationEquations) {
    if (!equations.has(normalizeEquation(equation))) errors.push(`equation: ${equation}`);
  }

  const rows = new Map(
    [...reference.matchAll(/^\| ([^|]+) \| ([^|]+) \|$/gmu)]
      .map((match) => [match[1].trim().toLowerCase(), match[2].trim()]),
  );
  for (const [field, treatment] of requiredAssumptions) {
    if (!treatment.test(rows.get(field) ?? "")) errors.push(`assumption: ${field}`);
  }
  if (!/every input, its source or assumption status, and its as-of date/i.test(reference)) {
    errors.push("assumption provenance");
  }
  return errors;
}

function markdownSection(markdown, heading) {
  const marker = `## ${heading}\n`;
  const start = markdown.indexOf(marker);
  if (start === -1) return "";
  const body = markdown.slice(start + marker.length);
  const next = body.indexOf("\n## ");
  return next === -1 ? body : body.slice(0, next);
}

function screenContractErrors(reference) {
  const errors = [];
  const filterPolicy = markdownSection(reference, "Filter missingness");
  const rankingPolicy = markdownSection(reference, "Ranking missingness");
  if (!/missing eligibility evidence|eligibility filter.*missing/is.test(filterPolicy)) errors.push("filter evidence");
  if (!/exclude|insufficient data/i.test(filterPolicy)) errors.push("filter disposition");
  if (!/never[^.\n]*rank last/i.test(filterPolicy)) errors.push("filter rank-last prohibition");
  if (!/passed every eligibility filter|otherwise eligible/i.test(rankingPolicy)) errors.push("ranking eligibility gate");
  if (!/missing ranking metric/i.test(rankingPolicy)) errors.push("ranking evidence");
  if (!/rank last/i.test(rankingPolicy)) errors.push("ranking rank-last option");
  for (const field of ["Filter missingness policy", "Ranking missingness policy"]) {
    if (!new RegExp(`^\\| ${field} \\|`, "mi").test(reference)) errors.push(`field: ${field}`);
  }
  return errors;
}

function contractRows(reference) {
  return new Map(
    [...reference.matchAll(/^\| ([^|]+) \| ([^|]+) \|$/gmu)]
      .map((match) => [match[1].trim().toLowerCase(), match[2].trim()]),
  );
}

function requiredRows(reference, requirements) {
  const rows = contractRows(reference);
  return [...requirements.entries()]
    .filter(([field, treatment]) => !treatment.test(rows.get(field.toLowerCase()) ?? ""))
    .map(([field]) => `field: ${field}`);
}

function portfolioContractErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["Base currency", /translate every position and total into one declared base currency/i],
    ["Incomplete positions", /identify each incomplete position.*warn.*exclude.*separate subtotal/is],
    ["Position provenance", /source, as-of date, units, currency, and quality/i],
  ]));
  if (!/do not infer missing quantities, prices, currencies, or identifiers/i.test(reference)) errors.push("no inferred holdings");
  return errors;
}

function riskConventionErrors(reference) {
  return requiredRows(reference, new Map([
    ["Sample period", /start and end dates.*lookback/i],
    ["Observation frequency", /daily, weekly, or monthly.*do not silently mix/i],
    ["Return convention", /simple or log returns.*consistently/i],
    ["Benchmark", /identifier, currency, and total-price treatment/i],
    ["Confidence level", /numeric level.*tail convention/i],
    ["Missing-data convention", /alignment and gap policy.*refuse/i],
  ]));
}

function bondConventionErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["Day-count convention", /actual\/actual, actual\/365, actual\/360, or 30\/360/i],
    ["Compounding convention", /frequency.*effective or nominal/i],
    ["Accrued interest", /clean or dirty price.*settlement date/i],
    ["Currency", /cash-flow, quote, and comparison currencies/i],
    ["Tax residence", /user.*residence.*jurisdiction-specific/i],
  ]));
  for (const output of ["price", "yield", "duration", "convexity"]) {
    if (!new RegExp(`^\\| ${output} \\|`, "mi").test(reference)) errors.push(`output: ${output}`);
  }
  if (!/do not state an after-tax result as certain/i.test(reference)) errors.push("tax certainty limit");
  return errors;
}

function realEstateFundContractErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["FFO", /define.*reconcile.*reported/i],
    ["AFFO", /define adjustments.*recurring/i],
    ["Leverage", /define numerator and denominator.*currency/i],
    ["Occupancy", /physical or economic.*period/i],
    ["Tenant concentration", /largest tenants.*revenue or rent/i],
    ["Debt maturity", /maturity ladder.*rate and refinancing/i],
    ["Jurisdiction", /Brazilian FII.*U\.S\. REIT.*legal and accounting/i],
    ["Currency", /BRL and USD.*translation date/i],
    ["Tax caveat", /tax residence.*do not assert.*after-tax/i],
  ]));
  return errors;
}

test("creates all requested specialist skills", () => {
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
  assert.deepEqual(valuationContractErrors(reference), []);
  assert.match(reference, /do not mix reporting periods/i);
});

test("rejects mutated valuation equations and incomplete assumptions", () => {
  const reference = readFileSync(join(skillRoot, "analyze-company", "references", "valuation.md"), "utf8");
  const wrongFcff = reference.replace("FCFF = NOPAT +", "FCFF = NOPAT −");
  const wrongEquityBridge = reference.replace("enterprise value − debt", "enterprise value + debt");
  const missingDiscountRate = reference.replace(/^\| Discount rate \|.*\n/mu, "");
  assert.match(valuationContractErrors(wrongFcff).join("\n"), /equation: FCFF/);
  assert.match(valuationContractErrors(wrongEquityBridge).join("\n"), /equation: equity value/);
  assert.match(valuationContractErrors(missingDiscountRate).join("\n"), /assumption: discount rate/);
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
  assert.deepEqual(screenContractErrors(reference), []);
  assert.match(reference, /tie-break/i);
});

test("rejects a screen that ranks missing eligibility evidence last", () => {
  const reference = readFileSync(join(skillRoot, "screen-financial-assets", "references", "screen-contract.md"), "utf8");
  const rankedMissingFilter = reference.replace(/Never[^.\n]*rank last[^.\n]*\./iu, "Rank missing eligibility evidence last.");
  const rankingBeforeEligibility = reference
    .replaceAll(/otherwise eligible/giu, "any")
    .replaceAll(/passed every eligibility filter/giu, "entered the universe");
  assert.match(screenContractErrors(rankedMissingFilter).join("\n"), /filter rank-last prohibition/);
  assert.match(screenContractErrors(rankingBeforeEligibility).join("\n"), /ranking eligibility gate/);
});

test("requires portfolio completeness warnings and position provenance", () => {
  const reference = readFileSync(join(skillRoot, "analyze-portfolio", "references", "portfolio-contract.md"), "utf8");
  assert.deepEqual(portfolioContractErrors(reference), []);
});

test("rejects portfolio contracts that hide incomplete positions or base currency", () => {
  const reference = readFileSync(join(skillRoot, "analyze-portfolio", "references", "portfolio-contract.md"), "utf8");
  const missingBase = reference.replace(/^\| Base currency \|.*\n/mu, "");
  const hiddenIncomplete = reference.replace(/^\| Incomplete positions \|.*\n/mu, "| Incomplete positions | Include them silently in totals. |\n");
  assert.match(portfolioContractErrors(missingBase).join("\n"), /field: base currency/i);
  assert.match(portfolioContractErrors(hiddenIncomplete).join("\n"), /field: incomplete positions/i);
});

test("requires reproducible risk conventions", () => {
  const reference = readFileSync(join(skillRoot, "analyze-financial-risk", "references", "risk-conventions.md"), "utf8");
  assert.deepEqual(riskConventionErrors(reference), []);
});

test("rejects incomplete or inconsistent risk conventions", () => {
  const reference = readFileSync(join(skillRoot, "analyze-financial-risk", "references", "risk-conventions.md"), "utf8");
  const missingConfidence = reference.replace(/^\| Confidence level \|.*\n/mu, "");
  const mixedFrequency = reference.replace(/^\| Observation frequency \|.*\n/mu, "| Observation frequency | Mix any available observations. |\n");
  assert.match(riskConventionErrors(missingConfidence).join("\n"), /field: confidence level/i);
  assert.match(riskConventionErrors(mixedFrequency).join("\n"), /field: observation frequency/i);
});

test("requires explicit sovereign bond conventions and bounded tax claims", () => {
  const skill = readSkill("analyze-public-bonds");
  const reference = readFileSync(join(skillRoot, "analyze-public-bonds", "references", "bond-conventions.md"), "utf8");
  assert.match(skill, /Brazilian sovereigns/i);
  assert.match(skill, /U\.S\. Treasuries/i);
  assert.deepEqual(bondConventionErrors(reference), []);
});

test("rejects missing bond settlement conventions and tax certainty limits", () => {
  const reference = readFileSync(join(skillRoot, "analyze-public-bonds", "references", "bond-conventions.md"), "utf8");
  const missingAccrued = reference.replace(/^\| Accrued interest \|.*\n/mu, "");
  const certainTax = reference.replace(/Do not state an after-tax result as certain[^.]*\./iu, "State the after-tax result as certain.");
  assert.match(bondConventionErrors(missingAccrued).join("\n"), /field: accrued interest/i);
  assert.match(bondConventionErrors(certainTax).join("\n"), /tax certainty limit/i);
});

test("requires comparable Brazilian FII and U.S. REIT metrics", () => {
  const skill = readSkill("analyze-real-estate-funds");
  const reference = readFileSync(join(skillRoot, "analyze-real-estate-funds", "references", "fii-reit-comparison.md"), "utf8");
  assert.match(skill, /Brazilian FIIs/i);
  assert.match(skill, /U\.S\. REITs/i);
  assert.deepEqual(realEstateFundContractErrors(reference), []);
});

test("rejects missing property-fund operating and jurisdiction controls", () => {
  const reference = readFileSync(join(skillRoot, "analyze-real-estate-funds", "references", "fii-reit-comparison.md"), "utf8");
  const missingOccupancy = reference.replace(/^\| Occupancy \|.*\n/mu, "");
  const missingTaxCaveat = reference.replace(/^\| Tax caveat \|.*\n/mu, "");
  assert.match(realEstateFundContractErrors(missingOccupancy).join("\n"), /field: occupancy/i);
  assert.match(realEstateFundContractErrors(missingTaxCaveat).join("\n"), /field: tax caveat/i);
});
