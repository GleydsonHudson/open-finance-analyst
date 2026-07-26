---
name: analyze-financial-risk
description: Measure and explain market and portfolio risk with explicit sample period, observation frequency, return convention, benchmark, confidence level, base currency, and missing-data policy. Use for volatility, drawdown, correlation, beta, value-at-risk, expected-shortfall, sensitivity, or stress-scenario requests when the assets or portfolio are already identified; do not use to ingest or repair raw holdings first.
---

# Analyze Financial Risk

Treat every risk statistic as conditional on its data, conventions, and model. Refuse precision that the sample or tool output cannot support.

## Establish the contract

1. Confirm the asset or normalized portfolio, objective, as-of date, base currency, sample start and end, observation frequency, benchmark, and requested measures.
2. Declare simple or log returns, price or total-return treatment, confidence level, tail convention, missing-data policy, and weighting method.
3. Read [the risk conventions](references/risk-conventions.md) before requesting a metric.
4. Ask for a material missing convention. If the user declines, apply a labeled assumption and show why results may differ under another choice; refuse a result when the tool cannot support a coherent sample.

## Use only the specialist tools

- Use `finance_market_history` for explicitly bounded asset and benchmark observations with requested frequency, currency, and missing-data handling.
- Use `finance_portfolio_analysis` only to validate or aggregate already supplied normalized positions and scenario exposures.
- Use `finance_risk_metrics` for volatility, drawdown, correlation, benchmark-relative, tail-risk, sensitivity, and stress calculations.

Keep calculations in the MCP tools. Select inputs, validate returned sample metadata, and explain results. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Never recompute a conflicting statistic by hand to conceal a tool limitation.

## Analyze in order

1. Align assets and benchmark to a common calendar and declared frequency. Report removed observations and effective sample size.
2. Verify return, currency, benchmark, weighting, and confidence conventions in the result.
3. Separate historical statistics from model-based tail estimates and hypothetical stress scenarios.
4. Explain magnitude, horizon, direction, diversification, concentration, and benchmark dependence without treating correlation as causation.
5. Construct named scenarios by changing stated inputs. Compare results across a small number of defensible conventions when the choice is decision-relevant.
6. Refuse extrapolation beyond supported horizons or confidence when observations are too sparse, stale, partial, or structurally mismatched.

## Report

- **Scope and conventions:** sample dates, effective observations, frequency, return type, benchmark, confidence, horizon, currency, and missing-data policy.
- **Results:** tool-returned measures with units, sign conventions, and coverage.
- **Interpretation:** principal risk drivers and what each statistic does and does not establish.
- **Scenarios:** explicit shocks, affected exposures, conditional results, and sensitivity to assumptions.
- **Limitations:** sampling error, non-stationarity, benchmark mismatch, stale or missing data, model risk, and unsupported certainty.

Do not state that a historical or modeled loss bound guarantees a future maximum loss. Do not present the analysis as personalized investment advice.
