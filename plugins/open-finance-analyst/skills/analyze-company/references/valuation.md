# Valuation methods and formulas

Use this reference only after reconciling source periods, units, currency, and share class. Record every input, its source or assumption status, and its as-of date. Do not mix reporting periods to manufacture a complete series.

## Free-cash-flow approach

- `NOPAT = EBIT × (1 − normalized tax rate)`
- `FCFF = NOPAT + depreciation and amortization − capital expenditure − increase in net working capital`
- `WACC = equity weight × cost of equity + debt weight × pre-tax cost of debt × (1 − tax rate)`
- `PV of forecast FCFF = sum(FCFF_t / (1 + WACC)^t)`
- `terminal value = FCFF_(n+1) / (WACC − terminal growth)` when `WACC > terminal growth`
- `enterprise value = PV of forecast FCFF + PV of terminal value`
- `equity value = enterprise value − debt − debt-like claims + cash + non-operating assets`
- `per-share value = equity value / diluted share count`

Use a forecast horizon long enough for margins, reinvestment, and growth to approach sustainable levels. Keep terminal growth below a defensible long-run nominal growth rate in the valuation currency. Use a mid-period convention only when it is declared and applied consistently.

## Relative valuation

Select peers before observing the desired conclusion. Explain comparability in business mix, geography, growth, margins, capital intensity, leverage, accounting, and fiscal period. Define numerator, denominator, date, and whether values are trailing or forward. Do not combine enterprise-value multiples with equity denominators.

Possible cross-checks include enterprise value to revenue, enterprise value to EBIT or EBITDA, price to earnings, price to book, and free-cash-flow yield. Treat a peer multiple as a market comparison, not an intrinsic-value formula.

## Assumption ledger

For each scenario, record:

| Field | Required treatment |
| --- | --- |
| Valuation date | Use information available on or before this date |
| Currency | Identify reporting, model, and market-price currencies |
| Method | Name the primary method and independent cross-check |
| Forecast horizon | State years and transition logic |
| Operating drivers | State revenue, margin, tax, and reinvestment paths |
| Discount rate | Show cost-of-capital inputs and weighting convention |
| Terminal assumption | State terminal growth or exit multiple and rationale |
| Bridge to equity | Reconcile debt, cash, minorities, leases, pensions, and other claims |
| Share count | Use the relevant diluted share count and disclose dilution treatment |

Run sensitivities on the assumptions that dominate value. Reject combinations that are internally inconsistent, such as terminal growth at or above WACC, nominal cash flows discounted at a real rate, or a share count from a different security.

## Evidence discipline

- Preserve issuer-reported facts separately from analyst adjustments.
- Label consensus or user-provided forecasts as external assumptions.
- Cite the filing period and filing date for material accounting inputs.
- Reconcile signs for cash, debt, working capital, and non-controlling interests.
- Report ranges when model uncertainty exceeds the usefulness of a point estimate.
