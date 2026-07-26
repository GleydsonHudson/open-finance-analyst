# Provider credentials and permissions

The server reads its configuration from the MCP process environment. Use the launcher's protected environment or secret store. `.env.example` is a names-only template; if a launcher loads a local `.env`, keep it untracked. Do not put credential values in `.mcp.json`, source files, skills, tests, or the template.

Obtain explicit authorization before adding or changing a credential, enabling writes, or broadening a scope. Apply least privilege:

| Capability | Environment configuration | Minimum permission |
| --- | --- | --- |
| SEC facts and filings | `SEC_USER_AGENT` | Provide only the required contact identifier; this is not an API secret. |
| FRED series | `FRED_API_KEY` | Use a dedicated, revocable key for read-only series access. |
| World Bank, Brazil BCB, U.S. Treasury, Brazil Treasury | None | Public read-only access. |
| Premium macro or market fallback | `PREMIUM_PROVIDER_API_KEY` and HTTPS `PREMIUM_PROVIDER_BASE_URL` | Use a dedicated key limited to the required read endpoints. |
| Google Sheets read | `GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN` | Use `https://www.googleapis.com/auth/spreadsheets.readonly` and share only required sheets. |
| Google Sheets write | The OAuth token plus `GOOGLE_SHEETS_WRITE_ENABLED=true` and `GOOGLE_SHEETS_INTERACTION_TOKEN` | Use `https://www.googleapis.com/auth/spreadsheets` only after write access is authorized. Each call also requires `writeApproved: true` and current interaction confirmation. |

`GOOGLE_APPLICATION_CREDENTIALS` is accepted by configuration, but the current Sheets runtime authenticates with `GOOGLE_SHEETS_OAUTH_ACCESS_TOKEN`; do not report a service-account file as active Sheets authentication.

Never request secret values in chat or expose them in logs or version control. Do not echo them during verification. Ask the user to configure the approved value outside the conversation, then verify only boolean capability state with `finance_source_status`.
