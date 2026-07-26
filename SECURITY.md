# Security Policy

Report suspected vulnerabilities through the repository host's private vulnerability-reporting channel. Do not open a public issue. If private reporting is unavailable, ask the maintainer for a private contact channel without including vulnerability details.

Include the affected version, impact, reproducible steps, and a minimal proof of concept. Remove credentials, access tokens, personal data, portfolio data, and sensitive customer data from every report and attachment. Maintainers will acknowledge the report privately and coordinate disclosure after a fix is available.

The project maintains no production credentials. Keep local secrets in an ignored `.env` and keep credential or service-account files outside the repository. Use dedicated, least-privilege, revocable credentials.

If a secret is committed, logged, pasted into an issue, or otherwise exposed, treat it as compromised: revoke or rotate it immediately at the provider, remove it from local files and logs, review provider audit records, and replace it only through a private secret store. Deleting the visible text or rewriting a branch does not make the old credential safe.
