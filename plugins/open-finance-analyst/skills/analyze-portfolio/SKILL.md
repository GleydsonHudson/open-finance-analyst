---
name: analyze-portfolio
description: Analyze investment-portfolio holdings, composition, concentration, allocation, exposures, and rebalance scenarios in a declared base currency with position-level provenance and explicit incomplete-data warnings. Use for importing or normalizing portfolios, reviewing current allocation, aggregating market values, comparing target weights, or preparing an explicitly authorized spreadsheet update; do not use for standalone statistical risk measurement when holdings are already normalized.
---

# Analyze Portfolio

Validate the holdings before interpreting them. Keep reported positions, market observations, derived portfolio results, and proposed changes visibly separate.

## Establish the contract

1. Confirm the objective, as-of date, declared base currency, accounts in scope, and whether cash, liabilities, derivatives, and pending trades belong in the analysis.
2. Identify every position by security and account. Require quantity or weight, price or market value, native currency, and valuation date. Ask about material ambiguity rather than guessing.
3. Read [the portfolio contract](references/portfolio-contract.md). Apply its completeness, currency, provenance, and reconciliation rules.
4. Warn about every incomplete position before calculating totals. Exclude it from complete-position totals or show it in a separate subtotal; never silently treat a missing value as zero.

## Use only the specialist tools

- Use `finance_import_portfolio` for an authorized workspace file and `finance_read_sheet` for an authorized Google Sheet range.
- Use `finance_market_history` only for bounded observations needed to value dated positions or construct declared scenarios.
- Use `finance_portfolio_analysis` for normalization, aggregation, allocation, concentration, and portfolio scenario calculations.
- Use `finance_write_sheet` only when the user explicitly requests persistence and every write gate succeeds. Preview the intended range and values before writing.

Keep calculations in the MCP tools. Select and validate inputs, preserve each tool envelope's provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations, then explain the returned results. Do not recreate portfolio arithmetic in prose.

## Analyze in order

1. Reconcile imported totals with source totals by account and currency. Report discrepancies.
2. Translate values into the declared base currency using dated rates or tool-returned conversions. Preserve native-currency values and disclose FX dates.
3. Separate complete, incomplete, stale, duplicated, and unresolved positions. State how each category affects coverage.
4. Explain allocation, concentration, currency, geography, sector, issuer, and asset-class exposures only when supported by the returned classifications.
5. Construct base, adverse, and user-defined scenarios with named changes. Present them as conditional estimates, not forecasts.
6. If rebalancing is requested, distinguish target weights from executable trades and surface unresolved constraints, costs, taxes, liquidity, and lot-level data.

## Report

- **Scope and coverage:** as-of date, base currency, accounts, complete value, excluded or separate incomplete value, and reconciliation status.
- **Holdings and provenance:** position-level native and base values with source, dates, quality, and warnings.
- **Portfolio results:** tool-returned allocation, concentration, exposure, and scenario results with units and conventions.
- **Scenarios:** named input shocks, conditional results, and the positions driving the change.
- **Limitations:** stale prices, missing positions, unavailable FX, classification gaps, tax-lot gaps, and unsupported certainty.

Refuse to claim complete coverage when position evidence is incomplete. Do not present a rebalance as personalized investment advice or imply that a scenario will occur.
