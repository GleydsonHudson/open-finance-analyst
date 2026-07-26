# Routing matrix

Select the narrowest row that covers the requested deliverable. Use the exact skill name shown.

| Specialist skill | Route when the primary deliverable is | Relevant tools |
| --- | --- | --- |
| analyze-company | Company fundamentals, filings, earnings, or valuation | `finance_company_facts`, `finance_filings`, `finance_market_history`, `finance_source_status` |
| analyze-portfolio | Portfolio ingestion, composition, exposure, performance, or rebalancing inputs | `finance_import_portfolio`, `finance_read_sheet`, `finance_portfolio_analysis`, `finance_market_history`, `finance_write_sheet` |
| analyze-financial-risk | Risk metrics, benchmark-relative risk, drawdowns, correlations, or stress scenarios | `finance_risk_metrics`, `finance_market_history`, `finance_portfolio_analysis` |
| analyze-public-bonds | Sovereign bond cash flows, price, yield, duration, convexity, or cross-market comparison | `finance_bond_analysis`, `finance_macro_series`, `finance_market_history` |
| analyze-real-estate-funds | Brazilian FII or U.S. REIT fundamentals and comparison | `finance_company_facts`, `finance_filings`, `finance_market_history` |
| analyze-macroeconomics | Macro indicators, policy, cycles, country comparisons, or time-series interpretation | `finance_macro_series`, `finance_source_status` |
| screen-financial-assets | A defined universe filtered or ranked by explicit criteria | `finance_company_facts`, `finance_market_history`, `finance_source_status` |
| research-financial-markets | Market, sector, theme, event, or multi-source research without a narrower analysis | `finance_filings`, `finance_macro_series`, `finance_market_history`, `finance_source_status` |
| setup-finance-data | Capability checks, optional Python setup, provider configuration, or Sheets access | `finance_health`, `finance_source_status` |

## Boundaries

- Route company valuation with filing evidence to `$analyze-company`.
- Route a portfolio stress request to `$analyze-financial-risk`; add `$analyze-portfolio` only when positions first require ingestion or exposure normalization.
- Route comparisons of Brazilian sovereign bonds and U.S. Treasuries to `$analyze-public-bonds`.
- Route installation and provider-readiness requests to `$setup-finance-data` before any analytical specialist.
- Use `$research-financial-markets` only when no narrower analytical row owns the deliverable.
- Use `finance_write_sheet` only for an explicitly requested persistent output and preserve its configuration, approval, and current-interaction confirmation gates.

`finance_health` and `finance_source_status` may support any route when capability readiness is uncertain; they do not require an additional analytical specialist.
