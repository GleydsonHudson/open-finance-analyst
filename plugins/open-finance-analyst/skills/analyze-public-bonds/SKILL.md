---
name: analyze-public-bonds
description: Analyze and compare Brazilian sovereigns and U.S. Treasuries using explicit settlement, day-count, compounding, accrued-interest, currency, inflation, and tax-residence conventions. Use for Tesouro Direto or other Brazilian government bonds, Treasury bills, notes, bonds, TIPS, sovereign price or yield comparisons, duration, convexity, and rate or inflation scenarios; do not claim jurisdiction-specific after-tax certainty.
---

# Analyze Public Bonds

Compare contractual cash flows and risks on consistent conventions. Keep quoted facts, calculated analytics, scenarios, and jurisdiction-dependent caveats separate.

## Establish the contract

1. Identify the issuer, instrument, identifier, coupon or indexation, maturity, settlement date, quote type, price or yield input, face value, and currency.
2. Confirm day-count, payment frequency, compounding, clean or dirty price, accrued-interest treatment, redemption assumption, and inflation-index lag where relevant.
3. For cross-currency or after-tax questions, confirm comparison currency, FX date or scenario, tax residence, account context, and relevant jurisdiction. Do not infer them.
4. Read [the bond conventions](references/bond-conventions.md) before requesting analytics.

## Use only the specialist tools

- Use `finance_bond_analysis` for price, yield, cash-flow, accrued-interest, duration, convexity, and rate-scenario calculations.
- Use `finance_macro_series` for explicitly identified policy-rate, inflation, or other macro series needed to frame a scenario.
- Use `finance_market_history` for bounded market-price, yield, or FX history when the requested comparison needs it.

Keep calculations in the MCP tools. Select consistent inputs, validate the returned conventions, and explain results. Preserve provider, URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations. Do not substitute hand-calculated price, yield, duration, or convexity for an unsupported tool result.

## Analyze in order

1. Reconcile settlement, coupon schedule, inflation indexation, principal, and quote convention.
2. Report clean price, accrued interest, dirty price, yield convention, duration type, and convexity only when the necessary inputs are present.
3. Compare Brazilian sovereigns and U.S. Treasuries after normalizing currency, inflation basis, maturity or duration, quote convention, and observation date.
4. Explain rate, inflation, reinvestment, liquidity, FX, index-lag, and sovereign risks relevant to the instrument.
5. Construct parallel and user-defined rate or inflation scenarios with named shocks. Treat scenario results as conditional, not forecasts.
6. Describe possible tax categories and missing jurisdictional inputs, but refuse a definitive after-tax ranking or liability when rules or residence-specific evidence are unavailable.

## Report

- **Instrument and conventions:** identity, settlement, cash-flow terms, day count, compounding, accrued interest, currency, and tax-residence context.
- **Analytics:** tool-returned price, yield, duration, convexity, and cash-flow results with units and definitions.
- **Comparison:** normalized differences in maturity, inflation exposure, currency, liquidity, and credit or sovereign context.
- **Scenarios:** declared shocks, conditional price or return effects, and major sensitivities.
- **Limitations:** stale quotes, missing schedules, indexation assumptions, FX uncertainty, tax uncertainty, and unsupported precision.

Do not present yield as a guaranteed realized return or provide certain tax advice. Do not present the analysis as personalized investment advice.
