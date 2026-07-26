# Routing matrix

Match the request against these rules, preserve rule order, apply `supersedes`, and select every remaining match only when its output is necessary.

<!-- routing-rules:start -->
```json
{
  "routes": [
    {
      "skill": "analyze-company",
      "matchAny": ["valuation", "filing", "earnings", "fundamentals"],
      "supersedes": [],
      "tools": ["finance_company_facts", "finance_filings", "finance_market_history", "finance_source_status"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"}
      ]
    },
    {
      "skill": "analyze-portfolio",
      "matchAny": ["import portfolio", "normalize holdings", "portfolio composition", "portfolio exposure", "portfolio's exposure", "rebalance"],
      "supersedes": [],
      "tools": ["finance_import_portfolio", "finance_market_history", "finance_portfolio_analysis", "finance_read_sheet", "finance_write_sheet"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"},
        {"field": "base currency", "when": "always"}
      ]
    },
    {
      "skill": "analyze-financial-risk",
      "matchAny": ["stress", "risk", "drawdown", "correlation", "value at risk"],
      "supersedes": [],
      "tools": ["finance_market_history", "finance_portfolio_analysis", "finance_risk_metrics"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"},
        {"field": "base currency", "when": "always"}
      ]
    },
    {
      "skill": "analyze-public-bonds",
      "matchAny": ["tesouro", "treasury", "sovereign bond", "bond yield", "duration", "convexity"],
      "supersedes": [],
      "tools": ["finance_bond_analysis", "finance_macro_series", "finance_market_history"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"},
        {"field": "base currency", "whenAny": ["compare", "versus", "cross-currency"]},
        {"field": "tax residence", "whenAny": ["after-tax", "after tax", "tax-aware", "net of tax"]}
      ]
    },
    {
      "skill": "analyze-real-estate-funds",
      "matchAny": ["fii", "reit", "real estate fund"],
      "supersedes": [],
      "tools": ["finance_company_facts", "finance_filings", "finance_market_history"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"},
        {"field": "base currency", "whenAny": ["compare", "versus", "cross-currency"]},
        {"field": "tax residence", "whenAny": ["after-tax", "tax-aware", "cross-jurisdiction"]}
      ]
    },
    {
      "skill": "analyze-macroeconomics",
      "matchAny": ["macroeconomic", "inflation", "interest rate", "gdp", "monetary policy"],
      "supersedes": [],
      "tools": ["finance_macro_series", "finance_source_status"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"}
      ]
    },
    {
      "skill": "screen-financial-assets",
      "matchAny": ["screen", "rank", "filter universe"],
      "supersedes": ["analyze-company"],
      "tools": ["finance_company_facts", "finance_market_history", "finance_source_status"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"}
      ]
    },
    {
      "skill": "research-financial-markets",
      "matchAny": ["market research", "sector research", "market theme", "market event"],
      "supersedes": [],
      "tools": ["finance_filings", "finance_macro_series", "finance_market_history", "finance_source_status"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"}
      ]
    },
    {
      "skill": "setup-finance-data",
      "matchAny": ["configure", "setup", "data availability", "provider credential"],
      "supersedes": [],
      "tools": ["finance_health", "finance_source_status"],
      "materialInputs": []
    }
  ]
}
```
<!-- routing-rules:end -->

## Boundaries

- Route company valuation with filing evidence to `$analyze-company`.
- Route portfolio stress to `$analyze-financial-risk`; add `$analyze-portfolio` only when positions need ingestion or normalization first.
- Route cross-market sovereign bond comparisons to `$analyze-public-bonds`.
- Route ranking or screening to `$screen-financial-assets`, even when its criteria include valuation.
- Route capability and credential readiness to `$setup-finance-data` before analysis.
- Use `$research-financial-markets` only when no narrower analytical route owns the deliverable.
- Use `finance_write_sheet` only for explicitly requested persistence and preserve every write gate.

Use `finance_health` and `finance_source_status` on any route when readiness is uncertain; this does not add another analytical specialist.
