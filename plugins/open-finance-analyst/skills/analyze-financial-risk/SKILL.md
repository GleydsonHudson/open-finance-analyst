---
name: analyze-financial-risk
description: Measure and explain supported historical market risk with explicit sample period, observation frequency, return convention, benchmark, confidence level, currency, and missing-data policy. Use for mean or annualized return, volatility, maximum drawdown, historical value-at-risk, historical conditional value-at-risk, and beta when price series are available; refuse numeric stress, correlation, sensitivity, and hypothetical-scenario results.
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
- Use `finance_portfolio_analysis` only to obtain supported market-value positions and exposures before selecting a price series.
- Use `finance_risk_metrics` only for observations, mean and annualized return, volatility, maximum drawdown, historical VaR, historical CVaR, and beta.

Delegate all numeric calculations to the MCP tools. Select inputs, validate returned sample metadata, and explain results. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Never recompute a conflicting statistic by hand to conceal a tool limitation.

Refuse numeric stress, correlation, sensitivity, and hypothetical scenario results.

Describe qualitative scenario inputs only and state that no numeric impact was calculated.

## Analyze in order

1. Align assets and benchmark to a common calendar and declared frequency. Report removed observations and effective sample size.
2. Verify return, currency, benchmark, weighting, and confidence conventions in the result.
3. Treat VaR and CVaR as empirical historical-tail statistics from the supplied series, not modeled guarantees.
4. Explain magnitude, horizon, direction, and benchmark dependence only from returned results. Beta requires an aligned benchmark series.
5. Refuse numeric stress, correlation, sensitivity, and hypothetical scenario results. Describe qualitative scenario inputs only and state that no numeric impact was calculated.
6. Refuse extrapolation beyond supported horizons or confidence when observations are too sparse, stale, partial, or structurally mismatched.

## Report

- **Scope and conventions:** sample dates, effective observations, frequency, return type, benchmark, confidence, horizon, currency, and missing-data policy.
- **Results:** tool-returned measures with units, sign conventions, and coverage.
- **Interpretation:** principal risk drivers and what each statistic does and does not establish.
- **Unsupported requests:** qualitative scenario inputs and a clear refusal to provide unavailable numeric stress, correlation, sensitivity, or scenario outputs.
- **Limitations:** sampling error, non-stationarity, benchmark mismatch, stale or missing data, model risk, and unsupported certainty.

Do not state that a historical or modeled loss bound guarantees a future maximum loss. Do not present the analysis as personalized investment advice.
