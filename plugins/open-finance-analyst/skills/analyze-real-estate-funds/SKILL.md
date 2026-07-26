---
name: analyze-real-estate-funds
description: Analyze and compare Brazilian FIIs and U.S. REITs using normalized FFO, AFFO, leverage, occupancy, tenant concentration, debt maturity, distributions, price history, jurisdiction, currency, and tax caveats. Use for fund-specific operating reviews, filing-backed FII/REIT comparisons, property-portfolio quality, financing risk, and valuation scenarios; do not use to rank a broad universe or assert certain cross-jurisdiction after-tax outcomes.
---

# Analyze Real Estate Funds

Compare the underlying economics without pretending Brazilian FIIs and U.S. REITs share identical legal, accounting, distribution, or tax frameworks.

## Establish the contract

1. Confirm the legal vehicle, traded security, objective, as-of date, reporting period, property type, jurisdiction, native currency, comparison currency, and tax residence when tax is material.
2. Identify whether each disclosed metric is reported, manager-adjusted, vendor-supplied, or analyst-defined. Do not treat labels such as FFO or AFFO as automatically comparable.
3. Read [the FII/REIT comparison contract](references/fii-reit-comparison.md) before comparing funds.
4. State missing operating, tenant, debt, currency, or jurisdiction evidence before forming a conclusion.

## Use only the specialist tools

- Use `finance_company_facts` for available structured issuer facts and reconcile taxonomy, units, periods, and currencies.
- Use `finance_filings` for primary filing metadata and evidence about properties, tenants, leases, debt, distributions, and management definitions.
- Use `finance_market_history` for bounded price or total-return history with explicit dates, interval, currency, and missing-data treatment.

Keep calculations in the MCP tools. Select and validate inputs, explain tool-returned metrics and scenarios, and refuse unsupported computations. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Never invent a missing FFO, AFFO, occupancy, tenant, or debt figure.

## Analyze in order

1. Align reporting periods, legal structures, currencies, units, and security classes.
2. Reconcile each FFO and AFFO definition to reported earnings or cash-flow evidence and list adjustments.
3. Compare leverage, occupancy, tenant concentration, lease profile, debt maturity, fixed or floating exposure, liquidity, and refinancing needs on explicitly defined measures.
4. Separate operating performance from financing, distribution policy, and market-price performance.
5. Construct base, downside, and upside scenarios from named occupancy, rent, financing, currency, or valuation assumptions. Do not imply they are forecasts.
6. Explain jurisdiction and tax differences as caveats. Refuse definitive after-tax yield or legal equivalence without current residence-specific authority.

## Report

- **Scope and comparability:** vehicle, period, jurisdiction, currencies, property type, and metric-definition differences.
- **Operating evidence:** FFO, AFFO, occupancy, tenants, leases, and property concentration with source dates.
- **Financing and distributions:** leverage definition, debt ladder, rates, liquidity, refinancing, payout, and coverage.
- **Market and scenarios:** bounded price evidence and conditional operating, financing, or FX scenarios.
- **Limitations:** missing filings, non-comparable definitions, stale observations, currency effects, jurisdiction differences, tax uncertainty, and unsupported precision.

Do not present distributions as guaranteed or the comparison as personalized investment or tax advice.
