---
name: analyze-public-bonds
description: Analyze and compare Brazilian sovereigns and U.S. Treasuries with tool-supported cash flows, price, yield, Macaulay duration, and convexity using ACT/360, ACT/365, or 30/360. Use for Tesouro Direto, Treasury bills, notes, bonds, TIPS, sovereign source data, and supported rate scenarios; refuse accrued-interest, clean/dirty conversion, Actual/Actual, or after-tax certainty unless authoritative user-supplied sourced values or conversions resolve the unsupported input.
---

# Analyze Public Bonds

Compare contractual cash flows and risks on consistent conventions. Keep quoted facts, calculated analytics, scenarios, and jurisdiction-dependent caveats separate.

## Establish the contract

1. Identify the issuer, instrument, identifier, coupon or indexation, maturity, settlement date, quote type, price or yield input, face value, and currency.
2. Confirm one supported day count, payment frequency, compounding, supplied cash flows and times, redemption assumption, and inflation-index lag where relevant.
3. For cross-currency or after-tax questions, confirm comparison currency, FX date or scenario, tax residence, account context, and relevant jurisdiction. Do not infer them.
4. Read [the bond conventions](references/bond-conventions.md) before requesting analytics.

## Use only the specialist tools

- Use `finance_bond_analysis` only for source retrieval, generated level-coupon cash flows, present-value price, yield, Macaulay duration, and convexity under ACT/360, ACT/365, or 30/360.
- Use `finance_macro_series` for explicitly identified policy-rate, inflation, or other macro series needed to frame a scenario.
- Use `finance_market_history` for bounded market-price, yield, or FX history when the requested comparison needs it.

Delegate all numeric calculations to the MCP tools. Select consistent inputs, validate the returned conventions, and explain results. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Do not substitute hand-calculated price, yield, duration, or convexity for an unsupported tool result.

Supported calculations are cash flows, price, yield, Macaulay duration, and convexity under the documented tool conventions.

Refuse to calculate accrued interest, clean/dirty conversion, or Actual/Actual unless authoritative user-supplied sourced values or conversions resolve the unsupported input.

## Analyze in order

1. Reconcile supplied cash-flow times, coupon schedule, inflation indexation, principal, and quote convention.
2. Refuse to calculate accrued interest, clean/dirty conversion, or Actual/Actual. Continue only when an authoritative user-supplied sourced value or conversion supplies the unsupported element, and label it as externally supplied.
3. Report the tool's unadjusted present-value price, yield convention, Macaulay duration, and convexity only when supported inputs are present.
4. Compare Brazilian sovereigns and U.S. Treasuries only after disclosing currency, inflation basis, maturity or duration, quote convention, and observation date differences.
5. Explain rate, inflation, reinvestment, liquidity, FX, index-lag, and sovereign risks relevant to the instrument.
6. For a numeric yield scenario, make separate supported tool calls with explicit yield inputs and unchanged sourced cash flows. Otherwise describe qualitative inputs only.
7. Describe possible tax categories and missing jurisdictional inputs, but refuse a definitive after-tax ranking or liability when rules or residence-specific evidence are unavailable.

## Report

- **Instrument and conventions:** identity, supplied cash-flow terms, supported day count, compounding, currency, and tax-residence context; label any externally supplied accrued-interest or quote conversion.
- **Analytics:** tool-returned price, yield, duration, convexity, and cash-flow results with units and definitions.
- **Comparison:** normalized differences in maturity, inflation exposure, currency, liquidity, and credit or sovereign context.
- **Scenarios:** declared shocks, conditional price or return effects, and major sensitivities.
- **Limitations:** unsupported accrued-interest and Actual/Actual calculations, stale quotes, missing schedules, indexation assumptions, FX uncertainty, tax uncertainty, and unsupported precision.

Do not present yield as a guaranteed realized return or provide certain tax advice. Do not present the analysis as personalized investment advice.
