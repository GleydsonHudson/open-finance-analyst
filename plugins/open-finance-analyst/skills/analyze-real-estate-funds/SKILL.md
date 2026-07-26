---
name: analyze-real-estate-funds
description: Review U.S. REIT SEC facts and filings by CIK and compare sourced operating disclosures such as FFO, AFFO, leverage, occupancy, tenant concentration, and debt maturity. Use for filing-backed U.S. REIT research and bounded market history. Brazilian FII fundamentals are unsupported by the installed tools unless the user supplies sourced evidence; disclose that limitation and refuse unsupported fundamental conclusions.
---

# Analyze Real Estate Funds

Compare the underlying economics without pretending Brazilian FIIs and U.S. REITs share identical legal, accounting, distribution, or tax frameworks.

## Establish the contract

1. Confirm the legal vehicle, traded security, objective, as-of date, reporting period, property type, jurisdiction, native currency, comparison currency, and tax residence when tax is material. Require a SEC CIK before retrieving U.S. REIT fundamentals.
2. Identify whether each disclosed metric is reported, manager-adjusted, vendor-supplied, or analyst-defined. Do not treat labels such as FFO or AFFO as automatically comparable.
3. Read [the FII/REIT comparison contract](references/fii-reit-comparison.md) before comparing funds.
4. State missing operating, tenant, debt, currency, or jurisdiction evidence before forming a conclusion.

## Use only the specialist tools

- Use `finance_company_facts` only for official SEC company facts for a U.S. REIT identified by CIK.
- Use `finance_filings` only for official SEC filing records for a U.S. REIT identified by CIK.
- Use `finance_market_history` for bounded price or total-return history with explicit dates, interval, currency, and missing-data treatment.

Delegate all numeric calculations to the MCP tools. The company tools retrieve evidence but do not calculate FFO, AFFO, leverage, occupancy, tenant concentration, or debt schedules. Report issuer-disclosed values and definitions only; refuse derived values. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Never invent a missing figure.

Use SEC tools only for a U.S. REIT with a CIK.

Refuse a fundamental conclusion for a Brazilian FII when sourced user evidence is unavailable or insufficient.

## Analyze in order

1. Branch on jurisdiction. Use SEC tools only for a U.S. REIT with a CIK. For a Brazilian FII, disclose that tool-backed fundamentals are unavailable and require user-supplied sourced evidence.
2. Align reporting periods, legal structures, currencies, units, and security classes.
3. For a U.S. REIT, report each issuer-disclosed FFO or AFFO definition and disclosed leverage, occupancy, tenants, leases, or debt maturity without inventing or deriving missing metrics.
4. For a Brazilian FII, summarize user-supplied sourced evidence only. Refuse a fundamental conclusion when that evidence is unavailable or insufficient.
5. Separate operating evidence from market-price history. Do not calculate valuation or operating scenarios.
6. Explain jurisdiction and tax differences as caveats. Refuse definitive after-tax yield or legal equivalence without current residence-specific authority.

## Report

- **Scope and comparability:** vehicle, period, jurisdiction, currencies, property type, and metric-definition differences.
- **Operating evidence:** issuer-disclosed or user-supplied sourced FFO, AFFO, occupancy, tenants, leases, and debt facts with source dates.
- **Financing and distributions:** leverage definition, debt ladder, rates, liquidity, refinancing, payout, and coverage.
- **Market evidence:** bounded price history, separate from unsupported fundamentals or scenarios.
- **Limitations:** missing filings, non-comparable definitions, stale observations, currency effects, jurisdiction differences, tax uncertainty, and unsupported precision.

Do not present distributions as guaranteed or the comparison as personalized investment or tax advice.
