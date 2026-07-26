---
name: analyze-portfolio
description: Normalize investment-portfolio holdings and report market value, position weights, and asset-class, currency, and sector exposures in a declared base currency with position-level provenance and explicit incomplete-data warnings. Use for importing portfolios, reviewing supported exposures, or preparing an explicitly authorized spreadsheet update; do not use for rebalancing, numeric stress scenarios, correlation, sensitivity, or standalone statistical risk measurement.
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
- Use `finance_market_history` only for bounded close-price observations. Its currency input labels the series; it does not perform FX conversion.
- Use `finance_portfolio_analysis` only for total market value, normalized position market values and weights, and asset-class, currency, and sector exposures.
- Use `finance_write_sheet` only when the user explicitly requests persistence and every write gate succeeds. Preview the intended range and values before writing.

Delegate all numeric calculations to the MCP tools. Select and validate inputs, preserve each tool envelope's provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations, then explain the returned results. Do not recreate portfolio arithmetic in prose.

Refuse numeric stress, scenario, correlation, sensitivity, concentration, geography, issuer, and rebalance results.

Describe qualitative scenario inputs only and state that no numeric impact was calculated.

## Analyze in order

1. Reconcile imported totals with source totals by account and currency. Report discrepancies.
2. Require an explicit `fxRateToBase` for every foreign-currency position. Preserve native-currency evidence and disclose the supplied FX source and date; no specialist tool retrieves or verifies that conversion.
3. Separate complete, incomplete, stale, duplicated, and unresolved positions. State how each category affects coverage.
4. Explain only the returned total market value, normalized position values and weights, and asset-class, currency, and sector exposures.
5. Refuse numeric stress, scenario, correlation, sensitivity, concentration, geography, issuer, and rebalance results. Describe qualitative scenario inputs only and state that no numeric impact was calculated.

## Report

- **Scope and coverage:** as-of date, base currency, accounts, complete value, excluded or separate incomplete value, and reconciliation status.
- **Holdings and provenance:** position-level native and base values with source, dates, quality, and warnings.
- **Portfolio results:** tool-returned total market value, normalized positions, and exposures with units and conventions.
- **Unsupported requests:** qualitative inputs the user could define, plus a clear statement that no numeric stress, correlation, sensitivity, or rebalance result is available.
- **Limitations:** stale prices, missing positions, unavailable FX, classification gaps, tax-lot gaps, and unsupported certainty.

Refuse to claim complete coverage when position evidence is incomplete. Do not present unsupported portfolio arithmetic or personalized investment advice.
