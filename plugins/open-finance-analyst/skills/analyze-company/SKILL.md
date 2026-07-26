---
name: analyze-company
description: Analyze a public company's reported fundamentals, filings, price history, and valuation scenarios with explicit assumptions and traceable evidence. Use for issuer-specific fundamental reviews, earnings or filing analysis, historical operating comparisons, intrinsic-value estimates, and company investment theses; do not use for ranking an asset universe or analyzing a sector-wide market theme.
---

# Analyze Company

Build an issuer-specific analysis that keeps reported evidence, derived values, and judgment visibly separate.

## Establish the scope

1. Confirm the legal issuer, security, CIK, objective, valuation date, reporting currency, and relevant share class.
2. Define the historical period and whether the user wants a compact review or a full valuation.
3. State unresolved identity or date ambiguity before retrieving data. Do not assume that a ticker uniquely identifies a legal issuer.

## Use only the specialist tools

- Call `finance_source_status` when source readiness is unknown.
- Use `finance_company_facts` for reported SEC XBRL facts.
- Use `finance_filings` for filing metadata and primary filing evidence.
- Use `finance_market_history` for explicitly bounded price history. Supply symbol, start, end, interval, currency, and a deliberate missing-data policy.

Treat tool envelopes as evidence: preserve provider, URL, retrieval time, quality, warnings, units, currency, and limitations. If a required source is unavailable, narrow the result and say what cannot be established. Never fill a missing fact with an estimate unless it is clearly labeled as an assumption.

## Analyze in order

1. Retrieve filings and facts that existed by the valuation date. Do not use a later filing as though it were known earlier.
2. Reconcile periods, units, currencies, fiscal calendars, restatements, and continuing versus discontinued operations.
3. Derive only reproducible metrics. Label every normalization and show enough inputs for the user to recompute it.
4. Read [valuation methods and formulas](references/valuation.md) before estimating value.
5. Declare the valuation assumptions explicitly: valuation date, currency, method, forecast horizon, revenue and margin path, reinvestment or capital intensity, tax rate, discount rate, terminal growth or exit multiple, net debt and non-operating adjustments, dilution, and share count.
6. Produce base, downside, and upside scenarios. Change named drivers rather than applying arbitrary discounts.
7. Compare value with the market price only when price date, currency, and share class align.

## Write the result with these exact sections

### Facts

List dated, sourced reported facts only. Distinguish fiscal periods from filing dates and note data quality.

### Calculations

Show derived metrics and valuation results with formulas referenced, input periods, units, and rounding. Keep assumptions distinct from reported values.

### Thesis

State the evidence-backed case, its key value drivers, and the conditions required for it to hold.

### Counter-thesis

Present the strongest evidence-backed alternative interpretation, not a token risk list.

### Scenarios

Compare base, downside, and upside assumptions and results. Identify the drivers with the greatest effect on value.

### Limitations

Disclose unavailable sources, stale or partial observations, taxonomy gaps, estimation choices, model sensitivity, and any mismatch between accounting data and market data.

Conclude with the principal unknowns and decision-relevant monitoring points. Do not present the analysis as personalized investment advice or imply precision beyond the evidence.
