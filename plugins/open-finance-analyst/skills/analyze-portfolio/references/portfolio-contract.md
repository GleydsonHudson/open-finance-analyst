# Portfolio contract

Apply this contract before accepting aggregate results.

| Field | Required treatment |
| --- | --- |
| Base currency | Translate every position and total into one declared base currency while retaining native-currency values and dated FX provenance |
| Incomplete positions | Identify each incomplete position, warn before analysis, and either exclude it from complete totals or place it in a separate subtotal |
| Position provenance | Preserve source, as-of date, units, currency, and quality for each position and market observation |
| Tool outputs | conventions, exposures, positions, total_market_value |

## Position completeness

A position is complete for valuation only when its security identity, account, quantity or weight, usable price or market value, currency, and relevant as-of date are known. Mark stale prices and unresolved duplicate identifiers separately. Do not infer missing quantities, prices, currencies, or identifiers.

Reconcile source totals against normalized totals. Explain discrepancies caused by excluded rows, pending trades, cash treatment, rounding, or currency conversion. State coverage as both a value and a percentage when the denominator is known.

## Capability boundary

Use one base currency for aggregation, but keep each native value visible. State the FX pair, observation date, and direction of conversion. Do not combine values converted on materially different dates without warning.

Delegate all numeric calculations to the MCP tools; do not calculate or estimate unsupported numeric results in prose.

Refuse numeric stress, correlation, sensitivity, and rebalance results, including numeric scenarios, because the portfolio tool returns only market value, positions, weights, and exposures.

Describe qualitative scenario inputs only, such as a named price or FX shock, affected positions, and timing. State that no numeric impact was calculated. Do not infer correlations, pass-through, or portfolio responses.
