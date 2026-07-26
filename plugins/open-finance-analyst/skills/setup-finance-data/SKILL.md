---
name: setup-finance-data
description: Inspect and configure Open Finance Analyst data capabilities without global installs or exposed secrets. Use when a user asks to check finance data availability, enable the optional isolated Python analytics environment, diagnose unavailable sources, configure provider credentials, or prepare Google Sheets access.
---

# Set Up Finance Data

## Inspect before changing anything

1. Call `finance_health`.
2. Call `finance_source_status`.
3. Report the current capability state before requesting approval, separating:
   - core Node tools that are ready;
   - optional Python analytics that are ready or unavailable;
   - public and premium data sources that are configured or unavailable;
   - Google Sheets read and write capabilities.
4. Explain which unavailable capability, if any, the user's requested workflow actually needs. Do not configure optional components merely because they exist.

## Request explicit approval

For optional Python analytics, explain that setup creates a plugin-owned virtual environment and installs pinned dependencies. Then request approval before running this exact command from the marketplace root:

```bash
node plugins/open-finance-analyst/scripts/setup-python.mjs --approve
```

Never install packages globally. Never replace the command with a global `pip`, `python`, or `npm` install.

For a credential-backed source, first name the unavailable capability and why it is needed. Request approval to configure that specific source. Have the user place credentials in the supported environment or secure credential store; never ask the user to paste secrets into chat, and never print, log, or commit them. Do not weaken the approval and interaction-confirmation gates on `finance_write_sheet`.

## Verify

After an approved setup action, call `finance_health` and `finance_source_status` again. Report what changed, what remains unavailable, and any safe next step. Do not claim readiness unless the verification reports it.
