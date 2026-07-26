# Bond conventions

Record every convention that determines the meaning of a result.

| Field | Required treatment |
| --- | --- |
| Day-count convention | State Actual/Actual, Actual/365, Actual/360, or 30/360 and use the instrument's documented basis |
| Compounding convention | State coupon and yield frequency and whether the quoted rate is effective or nominal |
| Accrued interest | Identify clean or dirty price, settlement date, and the included or separately calculated accrued interest |
| Currency | Identify cash-flow, quote, and comparison currencies plus any dated FX conversion |
| Tax residence | Obtain the user's tax residence and label every jurisdiction-specific tax assumption or unknown |

## Required analytics

| Output | Required treatment |
| --- | --- |
| Price | State clean or dirty, per-unit or notional basis, currency, and settlement date |
| Yield | Name yield measure, compounding, frequency, and price input; distinguish nominal from real |
| Duration | Name Macaulay, modified, or effective duration and its rate-shock convention |
| Convexity | Name the definition and units and pair it with the same price and yield conventions |

Reconcile cash-flow dates, business-day adjustments, coupon frequency, redemption, indexation, and ex-coupon treatment before comparing results. For inflation-linked instruments, identify the price index, reference date, lag, interpolation, and whether reported values are real or nominal.

For Brazilian sovereigns and U.S. Treasuries, do not assume identical settlement, quotation, inflation, liquidity, or reinvestment conventions. Normalize maturity or duration and disclose FX exposure in cross-market comparisons.

Tax outcomes may depend on residence, instrument, account, holding period, treaty, withholding, gains, and changing law. Do not state an after-tax result as certain without current authoritative inputs; label estimates as scenarios and direct the user to a qualified tax professional for advice.
