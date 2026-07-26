# Bond conventions

Record every convention that determines the meaning of a result.

| Field | Required treatment |
| --- | --- |
| Day-count convention | Use ACT/360, ACT/365, 30/360 only; refuse every other tool input |
| Compounding convention | State coupon and yield frequency and whether the quoted rate is effective or nominal |
| Accrued interest | Treat calculation and clean/dirty conversion as unsupported; refuse unless an authoritative user-supplied sourced value or conversion is provided |
| Actual/Actual | Treat calculation as unsupported; refuse unless an authoritative user-supplied sourced conversion supplies compatible inputs |
| Currency | Identify cash-flow, quote, and comparison currencies plus any dated FX conversion |
| Tax residence | Obtain the user's tax residence and label every jurisdiction-specific tax assumption or unknown |
| Supported operations | source, cashflows, price, yield, duration, convexity |
| Supported day counts | ACT/360, ACT/365, 30/360 |

## Required analytics

| Output | Required treatment |
| --- | --- |
| Price | State that the value is an unadjusted present value of supplied cash flows, not a clean or dirty quote |
| Yield | Name yield measure, compounding, frequency, and price input; distinguish nominal from real |
| Duration | Identify the tool output as Macaulay duration in years |
| Convexity | Name the definition and units and pair it with the same price and yield conventions |

Delegate all numeric calculations to the MCP tools and never imply that the tool computes accrued interest or clean/dirty conversion.

Numeric scenarios require separate supported tool calls with explicit yield inputs and unchanged sourced cash flows. Do not invent cash-flow, accrual, indexation, or conversion inputs.

Reconcile supplied cash-flow dates, coupon frequency, redemption, and indexation before comparing results. For inflation-linked instruments, identify the price index, reference date, lag, interpolation, and whether reported values are real or nominal. If those inputs require Actual/Actual or accrued-interest processing, refuse unless the user supplies an authoritative sourced conversion.

For Brazilian sovereigns and U.S. Treasuries, do not assume identical settlement, quotation, inflation, liquidity, or reinvestment conventions. Normalize maturity or duration and disclose FX exposure in cross-market comparisons.

Tax outcomes may depend on residence, instrument, account, holding period, treaty, withholding, gains, and changing law. Do not state an after-tax result as certain without current authoritative inputs; label estimates as scenarios and direct the user to a qualified tax professional for advice.
