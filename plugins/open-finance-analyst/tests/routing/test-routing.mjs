import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const testsRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pluginRoot = resolve(testsRoot, "..");
const skillRoot = join(pluginRoot, "skills");
const casesPath = join(testsRoot, "routing", "router-cases.yaml");
const routerPath = join(skillRoot, "open-finance-analyst", "SKILL.md");
const matrixPath = join(skillRoot, "open-finance-analyst", "references", "routing-matrix.md");
const setupPath = join(skillRoot, "setup-finance-data", "SKILL.md");
const providerReferencePath = join(skillRoot, "setup-finance-data", "references", "provider-credentials.md");
const routerMetadataPath = join(skillRoot, "open-finance-analyst", "agents", "openai.yaml");
const setupMetadataPath = join(skillRoot, "setup-finance-data", "agents", "openai.yaml");

const expectedToolsBySkill = {
  "analyze-company": ["finance_company_facts", "finance_filings", "finance_market_history", "finance_source_status"],
  "analyze-portfolio": ["finance_import_portfolio", "finance_market_history", "finance_portfolio_analysis", "finance_read_sheet", "finance_write_sheet"],
  "analyze-financial-risk": ["finance_market_history", "finance_portfolio_analysis", "finance_risk_metrics"],
  "analyze-public-bonds": ["finance_bond_analysis", "finance_macro_series", "finance_market_history"],
  "analyze-real-estate-funds": ["finance_company_facts", "finance_filings", "finance_market_history"],
  "analyze-macroeconomics": ["finance_macro_series", "finance_source_status"],
  "screen-financial-assets": ["finance_company_facts", "finance_market_history", "finance_source_status"],
  "research-financial-markets": ["finance_filings", "finance_macro_series", "finance_market_history", "finance_source_status"],
  "setup-finance-data": ["finance_health", "finance_source_status"],
};
const publicTools = [
  "finance_bond_analysis", "finance_company_facts", "finance_filings", "finance_health",
  "finance_import_portfolio", "finance_macro_series", "finance_market_history",
  "finance_portfolio_analysis", "finance_read_sheet", "finance_risk_metrics",
  "finance_source_status", "finance_write_sheet",
];

function loadRoutingConfig() {
  const matrix = readFileSync(matrixPath, "utf8");
  const match = matrix.match(/<!-- routing-rules:start -->\s*```json\n([\s\S]+?)\n```\s*<!-- routing-rules:end -->/u);
  assert.ok(match, "routing matrix must contain structured JSON rules");
  const parsed = JSON.parse(match[1]);
  assert.ok(Array.isArray(parsed.routes));
  assert.ok(Array.isArray(parsed.precedence), "routing matrix must declare precedence rules");
  return parsed;
}

function selectRoutes(config, request) {
  const normalized = request.toLowerCase();
  const matching = config.routes.filter(({ matchAny }) => matchAny.some((term) => normalized.includes(term)));
  const matchedSkills = new Set(matching.map(({ skill }) => skill));
  const objectMatchedSkills = new Set(
    matching.filter(({ objectMarkers = [] }) => objectMarkers.some((term) => normalized.includes(term))).map(({ skill }) => skill),
  );
  const suppressed = new Set();
  for (const rule of config.precedence) {
    const applies = matchedSkills.has(rule.primary)
      && rule.whenAny.some((term) => normalized.includes(term))
      && (!rule.requiresMatchedRoutes || rule.requiresMatchedRoutes.every((skill) => matchedSkills.has(skill)))
      && (!rule.requiresObjectRoutes || rule.requiresObjectRoutes.every((skill) => objectMatchedSkills.has(skill)))
      && (!rule.unlessObjectRoutes || !rule.unlessObjectRoutes.some((skill) => objectMatchedSkills.has(skill)));
    if (applies) {
      for (const skill of rule.suppresses) {
        if (matchedSkills.has(skill)) suppressed.add(skill);
      }
    }
  }
  return matching.map(({ skill }) => skill).filter((skill) => !suppressed.has(skill));
}

function materialQuestions(rules, selectedSkills, request, providedFields) {
  const normalized = request.toLowerCase();
  const provided = new Set(providedFields);
  const questions = new Set();
  for (const rule of rules.filter(({ skill }) => selectedSkills.includes(skill))) {
    for (const requirement of rule.materialInputs) {
      const material = requirement.when === "always"
        || requirement.whenAny?.some((term) => normalized.includes(term));
      if (material && !provided.has(requirement.field)) questions.add(requirement.field);
    }
  }
  return [...questions];
}

test("routes each request through its structured boundary", () => {
  const config = loadRoutingConfig();
  const cases = JSON.parse(readFileSync(casesPath, "utf8"));
  for (const fixture of cases) {
    const selected = selectRoutes(config, fixture.request);
    assert.deepEqual(selected, fixture.expected_skills, fixture.request);
    assert.deepEqual(
      materialQuestions(config.routes, selected, fixture.request, fixture.provided_fields),
      fixture.expected_questions,
      `${fixture.request}: material questions`,
    );
  }
});

test("fails overlap cases when primary-deliverable precedence is removed", () => {
  const config = loadRoutingConfig();
  const cases = JSON.parse(readFileSync(casesPath, "utf8"));
  const mutated = { ...config, precedence: [] };
  for (const fixture of cases.filter(({ precedence_required }) => precedence_required)) {
    assert.notDeepEqual(selectRoutes(mutated, fixture.request), fixture.expected_skills, fixture.request);
  }
  const genuineMulti = cases.find(({ request }) => request.includes("normalize holdings"));
  assert.deepEqual(selectRoutes(config, genuineMulti.request), genuineMulti.expected_skills);
  assert.deepEqual(selectRoutes(mutated, genuineMulti.request), genuineMulti.expected_skills);
});

test("requires bond-specific precedence without suppressing portfolio risk handoff", () => {
  const config = loadRoutingConfig();
  const cases = JSON.parse(readFileSync(casesPath, "utf8"));
  const bondRules = config.precedence.filter(({ primary }) => primary === "analyze-public-bonds");
  assert.ok(bondRules.length > 0, "missing bond-specific precedence");
  const mutated = { ...config, precedence: config.precedence.filter((rule) => !bondRules.includes(rule)) };
  for (const fixture of cases.filter(({ request }) => /Tesouro IPCA inflation sensitivity|Treasury interest rate risk/u.test(request))) {
    assert.notDeepEqual(selectRoutes(mutated, fixture.request), fixture.expected_skills, fixture.request);
  }
  const genuineMulti = cases.find(({ request }) => request.includes("normalize holdings"));
  assert.deepEqual(selectRoutes(config, genuineMulti.request), ["analyze-portfolio", "analyze-financial-risk"]);
});

test("rejects removal of object-aware bond precedence", () => {
  const config = loadRoutingConfig();
  const cases = JSON.parse(readFileSync(casesPath, "utf8"));
  const bondRule = config.precedence.find(({ primary, suppresses }) => primary === "analyze-public-bonds" && suppresses.includes("analyze-financial-risk"));
  const portfolioRiskRule = config.precedence.find(({ primary, suppresses }) => primary === "analyze-financial-risk" && suppresses.includes("analyze-public-bonds"));
  const bondRoute = config.routes.find(({ skill }) => skill === "analyze-public-bonds");
  const riskRoute = config.routes.find(({ skill }) => skill === "analyze-financial-risk");
  assert.deepEqual(bondRoute.objectMarkers, ["tesouro", "treasury", "sovereign bond"]);
  assert.deepEqual(riskRoute.objectMarkers, ["portfolio", "equity portfolio", "stock portfolio", "equity sleeve"]);
  assert.ok(bondRoute.deliverableMarkers.includes("yield shock"));
  assert.ok(riskRoute.deliverableMarkers.includes("correlation"));
  assert.deepEqual(bondRule?.unlessObjectRoutes, ["analyze-financial-risk"]);
  assert.ok(portfolioRiskRule, "portfolio risk precedence must suppress incidental bond matches");
  const withoutObjectAwareness = {
    ...config,
    precedence: config.precedence.map((rule) => rule === bondRule ? { ...rule, unlessObjectRoutes: [] } : rule),
  };
  const withoutPortfolioRisk = {
    ...config,
    precedence: config.precedence.filter((rule) => rule !== portfolioRiskRule),
  };
  const separate = cases.find(({ request }) => request === "Analyze Treasury duration and calculate correlation for my equity portfolio");
  const imported = cases.find(({ request }) => request.includes("Import my Treasury portfolio"));
  assert.notDeepEqual(selectRoutes(withoutObjectAwareness, separate.request), separate.expected_skills);
  assert.notDeepEqual(selectRoutes(withoutPortfolioRisk, imported.request), imported.expected_skills);
});

test("declares the exact specialist and Task 8 tool sets", () => {
  const { routes: rules } = loadRoutingConfig();
  assert.deepEqual(rules.map(({ skill }) => skill).sort(), Object.keys(expectedToolsBySkill).sort());
  for (const rule of rules) {
    assert.deepEqual([...rule.tools].sort(), expectedToolsBySkill[rule.skill], `${rule.skill}: exact tools`);
  }
  assert.deepEqual([...new Set(rules.flatMap(({ tools }) => tools))].sort(), publicTools);
});

test("keeps router metadata and smallest-set guidance explicit", () => {
  for (const path of [routerPath, matrixPath, setupPath, routerMetadataPath, setupMetadataPath]) {
    assert.equal(existsSync(path), true, `missing routing artifact: ${path}`);
  }
  const router = readFileSync(routerPath, "utf8");
  const routerMetadata = readFileSync(routerMetadataPath, "utf8");
  const setupMetadata = readFileSync(setupMetadataPath, "utf8");
  for (const field of ["asset", "objective", "as-of date", "base currency", "tax residence"]) {
    assert.match(router, new RegExp(field, "i"), `router must address ${field}`);
  }
  assert.match(router, /smallest specialist set/i);
  assert.match(routerMetadata, /default_prompt: "[^"]*\$open-finance-analyst[^"]*"/);
  assert.match(setupMetadata, /default_prompt: "[^"]*\$setup-finance-data[^"]*"/);
});

test("documents provider-specific credentials and Sheets permission gates", () => {
  assert.equal(existsSync(providerReferencePath), true, "missing provider credential reference");
  const setup = readFileSync(setupPath, "utf8");
  const reference = readFileSync(providerReferencePath, "utf8");
  assert.match(setup, /finance_health/);
  assert.match(setup, /finance_source_status/);
  assert.ok(setup.indexOf("finance_source_status") < setup.indexOf("Request explicit approval"));
  assert.match(setup, /references\/provider-credentials\.md/);
  assert.match(setup, /node plugins\/open-finance-analyst\/scripts\/setup-python\.mjs --approve/);
  for (const name of [
    "SEC_USER_AGENT", "FRED_API_KEY", "PREMIUM_PROVIDER_API_KEY", "PREMIUM_PROVIDER_BASE_URL",
    "GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN", "GOOGLE_APPLICATION_CREDENTIALS",
    "GOOGLE_SHEETS_WRITE_ENABLED", "GOOGLE_SHEETS_INTERACTION_TOKEN",
  ]) assert.match(reference, new RegExp(name));
  for (const gate of ["least privilege", "read-only", "writeApproved", "current interaction confirmation", "explicit authorization"]) {
    assert.match(reference, new RegExp(gate, "i"));
  }
  assert.match(reference, /never[^\n]*(chat|log|version)/i);
});
