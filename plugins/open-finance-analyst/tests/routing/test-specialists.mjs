import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pluginRoot = resolve(testsRoot, "..");
const skillRoot = join(pluginRoot, "skills");
const nodeToolRoot = join(pluginRoot, "mcp-server", "node", "src", "tools");
const pythonAnalyticsRoot = join(pluginRoot, "mcp-server", "python", "src", "open_finance_analytics");
const bondToolSource = readFileSync(join(nodeToolRoot, "fixed-income.ts"), "utf8");
const companyToolSource = readFileSync(join(nodeToolRoot, "company.ts"), "utf8");
const portfolioAnalyticsSource = readFileSync(join(pythonAnalyticsRoot, "portfolio.py"), "utf8");
const riskAnalyticsSource = readFileSync(join(pythonAnalyticsRoot, "risk.py"), "utf8");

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

function csvRowValues(reference, field) {
  const value = contractRows(reference).get(field.toLowerCase()) ?? "";
  return value.split(",").map((item) => item.trim()).filter(Boolean).sort();
}

function zodEnumValues(source, property) {
  const match = source.match(new RegExp(`${property}: z\\.enum\\(\\[([^\\]]+)\\]\\)`));
  assert.ok(match, `missing ${property} enum in tool schema`);
  return JSON.parse(`[${match[1]}]`).sort();
}

function pythonFunction(source, name) {
  const start = source.indexOf(`def ${name}(`);
  assert.notEqual(start, -1, `missing ${name} analytics function`);
  const end = source.indexOf("\ndef ", start + 1);
  return source.slice(start, end === -1 ? undefined : end);
}

function pythonReturnKeys(source, name) {
  const body = pythonFunction(source, name);
  const returnBlock = body.slice(body.lastIndexOf("\n    return {"));
  return [...returnBlock.matchAll(/^ {8}"([a-z_]+)":/gmu)]
    .map((match) => match[1])
    .sort();
}

function portfolioContractErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["Base currency", /translate every position and total into one declared base currency/i],
    ["Incomplete positions", /identify each incomplete position.*warn.*exclude.*separate subtotal/is],
    ["Position provenance", /source, as-of date, units, currency, and quality/i],
  ]));
  if (!/do not infer missing quantities, prices, currencies, or identifiers/i.test(reference)) errors.push("no inferred holdings");
  if (!/delegate all numeric calculations to the MCP tools/i.test(reference)) errors.push("calculation delegation");
  if (!/refuse numeric (?:stress|scenario), correlation, sensitivity, and rebalance results/i.test(reference)) errors.push("unsupported numeric refusal");
  if (!/describe qualitative scenario inputs only/i.test(reference)) errors.push("qualitative scenario boundary");
  const actualOutputs = pythonReturnKeys(portfolioAnalyticsSource, "portfolio_exposures");
  if (JSON.stringify(csvRowValues(reference, "Tool outputs")) !== JSON.stringify(actualOutputs)) errors.push("portfolio tool outputs");
  return errors;
}

function riskConventionErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["Sample period", /start and end dates.*lookback/i],
    ["Observation frequency", /daily, weekly, or monthly.*do not silently mix/i],
    ["Return convention", /simple or log returns.*consistently/i],
    ["Benchmark", /identifier, currency, and total-price treatment/i],
    ["Confidence level", /numeric level.*tail convention/i],
    ["Missing-data convention", /alignment and gap policy.*refuse/i],
  ]));
  if (!/delegate all numeric calculations to the MCP tools/i.test(reference)) errors.push("calculation delegation");
  if (!/refuse numeric stress, correlation, sensitivity, and hypothetical scenario results/i.test(reference)) errors.push("unsupported numeric refusal");
  if (!/describe qualitative scenario inputs only/i.test(reference)) errors.push("qualitative scenario boundary");
  const actualOutputs = pythonReturnKeys(riskAnalyticsSource, "risk_metrics");
  if (JSON.stringify(csvRowValues(reference, "Tool outputs")) !== JSON.stringify(actualOutputs)) errors.push("risk tool outputs");
  return errors;
}

function bondConventionErrors(reference) {
  const errors = requiredRows(reference, new Map([
    ["Day-count convention", /ACT\/360, ACT\/365, 30\/360 only/i],
    ["Compounding convention", /frequency.*effective or nominal/i],
    ["Accrued interest", /unsupported.*refuse.*authoritative.*user-supplied.*sourced/is],
    ["Actual\/Actual", /unsupported.*refuse.*authoritative.*user-supplied.*conversion/is],
    ["Currency", /cash-flow, quote, and comparison currencies/i],
    ["Tax residence", /user.*residence.*jurisdiction-specific/i],
  ]));
  for (const output of ["price", "yield", "duration", "convexity"]) {
    if (!new RegExp(`^\\| ${output} \\|`, "mi").test(reference)) errors.push(`output: ${output}`);
  }
  if (!/do not state an after-tax result as certain/i.test(reference)) errors.push("tax certainty limit");
  if (!/delegate all numeric calculations to the MCP tools/i.test(reference)) errors.push("calculation delegation");
  if (!/numeric scenarios require separate supported tool calls/i.test(reference)) errors.push("scenario delegation");
  if (JSON.stringify(csvRowValues(reference, "Supported operations")) !== JSON.stringify(zodEnumValues(bondToolSource, "operation"))) errors.push("bond operations");
  if (JSON.stringify(csvRowValues(reference, "Supported day counts")) !== JSON.stringify(zodEnumValues(bondToolSource, "dayCount"))) errors.push("bond day counts");
  assert.match(bondToolSource, /Calculation excludes taxes, fees, credit risk, and accrued-interest adjustments/);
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
  if (!/U\.S\. REIT.*SEC.*CIK/is.test(reference)) errors.push("US REIT SEC CIK boundary");
  if (!/Brazilian FII fundamentals.*unsupported.*user-supplied sourced evidence/is.test(reference)) errors.push("Brazilian FII unsupported boundary");
  if (!/refuse a fundamental conclusion.*Brazilian FII.*evidence.*unavailable/is.test(reference)) errors.push("Brazilian FII refusal");
  const inputKeys = [...companyToolSource.match(/CompanyInputSchema = z\.object\(\{([^}]+)\}/u)?.[1].matchAll(/([a-z]+): z\./gu) ?? []]
    .map((match) => match[1]);
  if (JSON.stringify(inputKeys) !== JSON.stringify(["cik"])) errors.push("company tool input contract");
  return errors;
}

function skillCapabilityErrors(name, skill) {
  const errors = [];
  if (!/Delegate all numeric calculations to the MCP tools/i.test(skill)) errors.push("calculation delegation");
  if (name === "analyze-portfolio") {
    if (!/Refuse numeric stress, scenario, correlation, sensitivity, concentration, geography, issuer, and rebalance results/i.test(skill)) errors.push("portfolio refusal");
    if (!/Describe qualitative scenario inputs only/i.test(skill)) errors.push("portfolio capability boundary");
  } else if (name === "analyze-financial-risk") {
    if (!/Refuse numeric stress, correlation, sensitivity, and hypothetical scenario results/i.test(skill)) errors.push("risk refusal");
    if (!/Describe qualitative scenario inputs only/i.test(skill)) errors.push("risk capability boundary");
  } else if (name === "analyze-public-bonds") {
    if (!/Refuse to calculate accrued interest, clean\/dirty conversion, or Actual\/Actual/i.test(skill)) errors.push("bond refusal");
    if (!/Supported calculations are cash flows, price, yield, Macaulay duration, and convexity/i.test(skill)) errors.push("bond capability boundary");
  } else if (name === "analyze-real-estate-funds") {
    if (!/SEC tools only for a U\.S\. REIT with a CIK/i.test(skill)) errors.push("REIT capability boundary");
    if (!/Refuse a fundamental conclusion.*Brazilian FII.*evidence.*unavailable/is.test(skill)) errors.push("FII refusal");
  }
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

test("rejects removal of portfolio delegation and qualitative-scenario boundaries", () => {
  const reference = readFileSync(join(skillRoot, "analyze-portfolio", "references", "portfolio-contract.md"), "utf8");
  const noDelegation = reference.replace(/^Delegate all numeric calculations[^\n]*\n/mu, "");
  const noScenarioBoundary = reference.replace(/^Describe qualitative scenario inputs only[^\n]*\n/mu, "");
  assert.notEqual(noDelegation, reference);
  assert.notEqual(noScenarioBoundary, reference);
  assert.match(portfolioContractErrors(noDelegation).join("\n"), /calculation delegation/);
  assert.match(portfolioContractErrors(noScenarioBoundary).join("\n"), /qualitative scenario boundary/);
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

test("rejects removal of risk refusal and qualitative-scenario boundaries", () => {
  const reference = readFileSync(join(skillRoot, "analyze-financial-risk", "references", "risk-conventions.md"), "utf8");
  const noRefusal = reference.replace(/^Refuse numeric stress[^\n]*\n/mu, "");
  const noScenarioBoundary = reference.replace(/^Describe qualitative scenario inputs only[^\n]*\n/mu, "");
  assert.notEqual(noRefusal, reference);
  assert.notEqual(noScenarioBoundary, reference);
  assert.match(riskConventionErrors(noRefusal).join("\n"), /unsupported numeric refusal/);
  assert.match(riskConventionErrors(noScenarioBoundary).join("\n"), /qualitative scenario boundary/);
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

test("rejects removal of bond calculation and scenario delegation", () => {
  const reference = readFileSync(join(skillRoot, "analyze-public-bonds", "references", "bond-conventions.md"), "utf8");
  const noCalculationDelegation = reference.replace(/^Delegate all numeric calculations[^\n]*\n/mu, "");
  const noScenarioDelegation = reference.replace(/^Numeric scenarios require separate supported tool calls[^\n]*\n/mu, "");
  assert.notEqual(noCalculationDelegation, reference);
  assert.notEqual(noScenarioDelegation, reference);
  assert.match(bondConventionErrors(noCalculationDelegation).join("\n"), /calculation delegation/);
  assert.match(bondConventionErrors(noScenarioDelegation).join("\n"), /scenario delegation/);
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

test("rejects removal of the unsupported Brazilian FII refusal", () => {
  const reference = readFileSync(join(skillRoot, "analyze-real-estate-funds", "references", "fii-reit-comparison.md"), "utf8");
  const noRefusal = reference.replace(/^Refuse a fundamental conclusion[^\n]*\n/mu, "");
  assert.notEqual(noRefusal, reference);
  assert.match(realEstateFundContractErrors(noRefusal).join("\n"), /Brazilian FII refusal/);
});

test("rejects specialist claims beyond the implemented tool contracts", () => {
  const portfolio = readFileSync(join(skillRoot, "analyze-portfolio", "references", "portfolio-contract.md"), "utf8");
  const risk = readFileSync(join(skillRoot, "analyze-financial-risk", "references", "risk-conventions.md"), "utf8");
  const bonds = readFileSync(join(skillRoot, "analyze-public-bonds", "references", "bond-conventions.md"), "utf8");
  const portfolioStress = portfolio.replace(/^\| Tool outputs \|([^\n]+) \|$/mu, "| Tool outputs |$1, stress_result |");
  const riskCorrelation = risk.replace(/^\| Tool outputs \|([^\n]+) \|$/mu, "| Tool outputs |$1, correlation |");
  const actualActual = bonds.replace(/^\| Supported day counts \|([^\n]+) \|$/mu, "| Supported day counts |$1, ACT/Actual |");
  assert.match(portfolioContractErrors(portfolioStress).join("\n"), /portfolio tool outputs/);
  assert.match(riskConventionErrors(riskCorrelation).join("\n"), /risk tool outputs/);
  assert.match(bondConventionErrors(actualActual).join("\n"), /bond day counts/);
});

test("requires calculation delegation, refusal, and capability boundaries in each skill body", () => {
  for (const name of ["analyze-portfolio", "analyze-financial-risk", "analyze-public-bonds", "analyze-real-estate-funds"]) {
    assert.deepEqual(skillCapabilityErrors(name, readSkill(name)), [], name);
  }
});

test("rejects direct skill mutations to delegation, refusal, and capability boundaries", () => {
  const portfolio = readSkill("analyze-portfolio");
  const risk = readSkill("analyze-financial-risk");
  const bonds = readSkill("analyze-public-bonds");
  const funds = readSkill("analyze-real-estate-funds");
  const noPortfolioDelegation = portfolio.replace(/^Delegate all numeric calculations[^\n]*\n/mu, "");
  const permissiveRisk = risk.replaceAll(/^(?:\d+\. )?Refuse numeric stress[^\n]*\n/gmu, "Allow numeric stress, correlation, sensitivity, and hypothetical scenario results.\n");
  const noBondBoundary = bonds.replace(/^Supported calculations are[^\n]*\n/mu, "");
  const permissiveFii = funds.replace(/SEC tools only for a U\.S\. REIT with a CIK/gu, "SEC tools for every FII and REIT");
  for (const [original, mutated] of [[portfolio, noPortfolioDelegation], [risk, permissiveRisk], [bonds, noBondBoundary], [funds, permissiveFii]]) assert.notEqual(mutated, original);
  assert.match(skillCapabilityErrors("analyze-portfolio", noPortfolioDelegation).join("\n"), /calculation delegation/);
  assert.match(skillCapabilityErrors("analyze-financial-risk", permissiveRisk).join("\n"), /risk refusal/);
  assert.match(skillCapabilityErrors("analyze-public-bonds", noBondBoundary).join("\n"), /bond capability boundary/);
  assert.match(skillCapabilityErrors("analyze-real-estate-funds", permissiveFii).join("\n"), /REIT capability boundary/);
});
