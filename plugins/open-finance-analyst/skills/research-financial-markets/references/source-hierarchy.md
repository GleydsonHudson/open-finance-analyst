# Source hierarchy and status

Apply the hierarchy per claim. A lower tier may add context but must not silently replace an available higher-tier source.

## Priority order

1. **Originating primary source:** regulator filing, central bank or statistical agency release, treasury publication, court or exchange notice, and issuer-filed disclosure.
2. **Direct market observation:** dated price series or other provider-delivered observation, with provider and quality disclosed.
3. **Secondary analysis:** reputable research or reporting that interprets primary evidence or documents facts unavailable from the originator.
4. **Tertiary summary:** overview used only to find better evidence or explain background.

Prefer the filing over an issuer summary when the claim concerns filed financials. Prefer the originating regulator, central bank, or statistical agency over a republisher. When a distributor is used, name both distributor and originator if metadata supports that attribution.

## Source ledger

Record one row per source:

| Field | Required value |
| --- | --- |
| Claim supported | Specific proposition, not a topic label |
| Source tier | Primary, market observation, secondary, or tertiary |
| Originator and provider | Identify both when they differ |
| URL or identifier | Preserve the returned locator |
| Relevant date | Filing, release, publication, or observation date |
| Retrieved or accessed | Date and time evidence was obtained |
| Status | Available, unavailable, stale, or partial |
| Quality and limitations | Preserve returned metadata and analyst caveats |

Use **available** when the required evidence was retrieved and covers the claim; **unavailable** when retrieval or configuration prevents access; **stale** when the evidence predates the material cutoff; and **partial** when scope, periods, fields, or provenance are incomplete.

## Conflict and absence rules

- Prefer the higher-tier source for factual conflicts, but investigate whether dates, definitions, or revisions explain the difference.
- Preserve both values when the conflict remains unresolved.
- Label a claim unsupported when no source covers it. Do not convert absence of evidence into evidence of absence.
- Quote only text actually retrieved and keep wording attributable to its source.
- Mark inference explicitly and list the evidence needed to raise confidence.
