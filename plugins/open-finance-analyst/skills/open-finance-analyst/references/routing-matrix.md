# Routing matrix

Match the request against these rules and preserve route order. Apply a `precedence` rule only when its primary route and condition match; suppress its incidental matches, then retain every other necessary route.

<!-- routing-rules:start -->
```json
{
  "routes": [
    {
      "skill": "analyze-company",
      "matchAny": ["valuation", "filing", "earnings", "fundamentals"],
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
      "tools": ["finance_import_portfolio", "finance_market_history", "finance_portfolio_analysis", "finance_read_sheet", "finance_write_sheet"],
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
      "objectMarkers": ["tesouro", "treasury", "sovereign bond"],
      "deliverableMarkers": ["price", "yield", "yield shock", "inflation sensitivity", "duration", "convexity"],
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
      "skill": "analyze-financial-risk",
      "matchAny": ["stress", "risk", "drawdown", "correlation", "value at risk"],
      "objectMarkers": ["portfolio", "equity portfolio", "stock portfolio", "equity sleeve"],
      "deliverableMarkers": ["stress", "risk", "drawdown", "correlation", "value at risk"],
      "tools": ["finance_market_history", "finance_portfolio_analysis", "finance_risk_metrics"],
      "materialInputs": [
        {"field": "asset", "when": "always"},
        {"field": "objective", "when": "always"},
        {"field": "as-of date", "when": "always"},
        {"field": "base currency", "when": "always"},
        {"field": "sample period", "whenAny": ["value at risk"]},
        {"field": "frequency", "whenAny": ["value at risk"]},
        {"field": "return convention", "whenAny": ["value at risk"]},
        {"field": "benchmark", "whenAny": ["value at risk"]},
        {"field": "confidence level", "whenAny": ["value at risk"]}
      ]
    },
    {
      "skill": "analyze-real-estate-funds",
      "matchAny": ["fii", "reit", "real estate fund"],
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
      "tools": ["finance_health", "finance_source_status"],
      "materialInputs": []
    }
  ],
  "precedence": [
    {
      "primary": "setup-finance-data",
      "whenAny": ["configure", "setup", "credential", "data availability"],
      "suppresses": ["analyze-company", "analyze-portfolio", "analyze-financial-risk", "analyze-public-bonds", "analyze-real-estate-funds", "analyze-macroeconomics", "screen-financial-assets", "research-financial-markets"]
    },
    {
      "primary": "screen-financial-assets",
      "whenAny": ["screen", "rank", "filter universe"],
      "suppresses": ["analyze-company", "analyze-portfolio", "analyze-financial-risk", "analyze-public-bonds", "analyze-real-estate-funds", "analyze-macroeconomics", "research-financial-markets"]
    },
    {
      "primary": "analyze-public-bonds",
      "whenAny": ["tesouro", "treasury", "sovereign bond", "bond yield", "duration", "convexity"],
      "requiresObjectRoutes": ["analyze-public-bonds"],
      "unlessObjectRoutes": ["analyze-financial-risk"],
      "suppresses": ["analyze-financial-risk"]
    },
    {
      "primary": "analyze-public-bonds",
      "whenAny": ["tesouro", "treasury", "sovereign bond", "bond yield", "duration", "convexity"],
      "requiresObjectRoutes": ["analyze-public-bonds"],
      "suppresses": ["analyze-macroeconomics"]
    },
    {
      "primary": "analyze-financial-risk",
      "whenAny": ["stress", "correlation"],
      "requiresMatchedRoutes": ["analyze-portfolio", "analyze-financial-risk"],
      "suppresses": ["analyze-public-bonds", "analyze-macroeconomics"]
    },
    {
      "primary": "analyze-real-estate-funds",
      "whenAny": ["fii", "reit", "real estate fund"],
      "suppresses": ["analyze-company"]
    }
  ]
}
```
<!-- routing-rules:end -->

## Boundaries

| Primary deliverable | Keep | Suppress as incidental |
| --- | --- | --- |
| Configure or inspect a provider | `$setup-finance-data` | Analytical routes mentioned only by the data topic |
| Rank, screen, or filter a universe | `$screen-financial-assets` | Company or asset-class routes mentioned only by criteria or constituents |
| Analyze a named sovereign bond's inflation or rate risk | `$analyze-public-bonds` | Risk or macro routes matched only by the requested bond sensitivity |
| Analyze or compare FIIs/REITs | `$analyze-real-estate-funds` | `$analyze-company` matched only by valuation language |
| Normalize/import a portfolio, then stress it | `$analyze-portfolio`, then `$analyze-financial-risk` | Nothing; both outputs are necessary |

- Route company valuation with filing evidence to `$analyze-company` when no more specific asset-class or screening deliverable applies.
- Route portfolio stress to `$analyze-financial-risk`; add `$analyze-portfolio` only when positions need ingestion or normalization first.
- Route cross-market sovereign bond comparisons to `$analyze-public-bonds`.
- Use `$research-financial-markets` only when no narrower analytical route owns the deliverable.
- Use `finance_write_sheet` only for explicitly requested persistence and preserve every write gate.

Use `finance_health` and `finance_source_status` on any route when readiness is uncertain; this does not add another analytical specialist.
