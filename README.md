# Open Finance Analyst

Open Finance Analyst is an open-source Codex marketplace plugin for transparent, source-aware financial research. It provides specialist skills and a local MCP server for public-company research, macroeconomic series, sovereign bonds, portfolio imports, historical risk, and supported market-data workflows.

This project is independent of third-party products. It does not include their proprietary code, data, branding, or credentials.

## Requirements

- Codex with local marketplace discovery
- Node.js 18 or later
- npm with lockfile support
- macOS, Windows, and Linux

Python 3.11 is optional. The Node server starts without Python; tools that require the isolated analytics worker return an explicit unavailable result until it is installed.

## Install from this repository

Clone or download the repository, then run these commands from its root:

```bash
npm ci
npm run build
npm run package:check
npm run verify:install
```

Open the repository as a Codex workspace. Its `.agents/plugins/marketplace.json` points to `plugins/open-finance-analyst`, so the plugin appears in the workspace marketplace. Install **Open Finance Analyst** and restart Codex if the marketplace was already open.

For a different workspace, copy both `plugins/open-finance-analyst` and its marketplace entry while preserving the relative path `./plugins/open-finance-analyst`. Do not point a public manifest outside the workspace.

## Optional isolated Python analytics

Review the exact pinned packages in `plugins/open-finance-analyst/mcp-server/python/requirements.lock`. Creating the environment downloads those packages and requires explicit approval:

```bash
node plugins/open-finance-analyst/scripts/setup-python.mjs --approve
```

The script creates a plugin-local virtual environment and never installs Python packages globally. Without `--approve`, it reports the target and pinned packages and makes no changes or network requests.

## Configuration

Copy `.env.example` to `.env` only when a selected provider needs configuration. The supported variable names are:

- `SEC_USER_AGENT`: contact identifier required by SEC endpoints; not a secret.
- `FRED_API_KEY`: read-only FRED access.
- `PREMIUM_PROVIDER_API_KEY` and `PREMIUM_PROVIDER_BASE_URL`: optional read-only fallback provider.
- `GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN`: Google Sheets OAuth access token.
- `GOOGLE_APPLICATION_CREDENTIALS`: accepted configuration input, but not active Sheets authentication in the current runtime.
- `GOOGLE_SHEETS_WRITE_ENABLED`: disabled by default; enable only for an approved write session.
- `GOOGLE_SHEETS_INTERACTION_TOKEN`: confirmation token for the current interaction.

Never commit `.env`, OAuth tokens, API keys, or service-account files. Configure only the provider you intend to use and grant the least privilege available.

### Google Sheets gates

Reading requires `GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN` with the `spreadsheets.readonly` OAuth scope and access only to the needed sheets.

Writing requires all of the following: an OAuth token with the `spreadsheets` scope, `GOOGLE_SHEETS_WRITE_ENABLED` explicitly enabled, `writeApproved: true` in the tool call, and an `interactionToken` matching `GOOGLE_SHEETS_INTERACTION_TOKEN` for the current interaction. A missing or stale gate blocks the request before a write. Preview the target range and values before authorizing it.

## Use in Codex

After installation, ask naturally or name a specialist skill. Examples:

- “Research this public company using primary filings and state the evidence gaps.”
- “Compare these Brazilian sovereign bonds using the supplied cash flows and ACT/365.”
- “Import this CSV portfolio in EUR and report currency and position exposures.”
- “Calculate historical drawdown and volatility for this supplied price series.”
- “Read this Google Sheets range as a portfolio; do not write anything.”

Material results include provider, source URL, retrieval time, as-of time, units, currency, quality, warnings, and limitations when those fields apply.

## Broker and portfolio access

The broker adapter contract exposes read-only account, balance, position, and transaction methods. The current release does not ship live broker connectors. Portfolio ingestion currently supports bounded local CSV, XLSX, PDF, and authorized Google Sheets reads. It cannot place orders, transfer funds, rebalance accounts, or mutate broker data.

## Limitations

- Live providers can require credentials, internet access, rate-limit handling, and separate terms of service.
- The optional analytics worker must be installed before Python-backed market, portfolio, bond, or risk calculations are available.
- Brazilian FII fundamentals are not provided unless the user supplies sourced evidence; U.S. real-estate research is limited to supported SEC and market evidence.
- Bond analysis does not calculate accrued interest, clean/dirty conversion, or Actual/Actual without authoritative supplied conversions.
- Portfolio results can be incomplete because of missing prices, FX, classifications, tax lots, or unsupported file content.
- Historical statistics are not forecasts. Tax and regulatory outcomes depend on jurisdiction and user circumstances.
- The default automated suite is deterministic and offline. `npm run test:live` is an opt-in release check that needs network access and any provider credentials it exercises.

## Financial-use notice

Outputs are research aids, not personalized investment, legal, accounting, or tax advice. Verify material facts against current primary sources and consult a qualified professional before acting.

## Development

Run the complete offline release gate with:

```bash
npm run validate
npm run typecheck
npm test
npm run build
npm run test:smoke
npm run package:check
npm run verify:install
```

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). Bundled dependencies retain their own licenses and notices.
