---
name: screen-financial-assets
description: Filter and rank a user-defined universe of public financial assets with explicit eligibility rules, as-of dates, ranking direction, tie-breaks, and missing-data treatment. Use for reproducible stock or asset screens and shortlists; do not use for deep analysis of one issuer or claim an exhaustive market screen without a supplied universe.
---

# Screen Financial Assets

Run only a reproducible screen over an explicit universe. Never invent constituents, fundamentals, prices, ranks, or missing values.

## Freeze the contract

Read [the screen contract](references/screen-contract.md), then confirm these fields before retrieving data:

- universe and inclusion boundary;
- filters with operators, thresholds, units, and required periods;
- ranking metrics, direction, weighting or lexicographic order, and tie-break rule;
- as-of date and any historical lookback;
- currency and comparability rules where relevant;
- filter missingness policy for evidence required to establish eligibility;
- ranking missingness policy for otherwise eligible assets missing a ranking metric.

Ask one concise question if a missing field could change membership or rank. Otherwise state the chosen assumption. Do not quietly broaden the universe or alter a threshold to obtain more results.

## Use only the specialist tools

- Call `finance_source_status` when source readiness is unknown.
- Use `finance_company_facts` for reported facts for identified issuers in the supplied universe.
- Use `finance_market_history` for explicitly bounded prices or returns with declared interval, currency, and missing-data policy.

The available tools do not discover a complete exchange or index universe. Require the user to supply constituents or a traceable constituent list already available in context. Treat every requested but unavailable field as missing, not zero.

## Execute reproducibly

1. Normalize identifiers without merging different issuers or share classes.
2. Retrieve data available on or before the as-of date and retain provider metadata, units, period ends, and retrieval time.
3. Apply eligibility filters in the declared order and record a pass, fail, or missing result for every asset and rule.
4. Apply the filter missingness policy. Exclude the asset or retain it as insufficient data when evidence required by any eligibility filter is missing; never rank it last.
5. Admit only assets that pass every eligibility filter, then calculate ranking metrics consistently across comparable periods and units.
6. Apply the ranking missingness policy only to an otherwise eligible asset with a missing ranking metric. Rank it last only when the frozen contract selected that option.
7. Sort with the declared direction and tie-break rule. Preserve equal ranks when the contract calls for ties.
8. Perform a completeness check: starting universe count must reconcile to eligible, excluded, and insufficient-data counts.

## Report

Return:

- the frozen screen contract and as-of date;
- universe provenance and starting count;
- an audit table with each filter result and missing field;
- the ranked eligible results with metric values, units, periods, and tie-breaks;
- excluded and insufficient-data assets with reasons, plus any otherwise eligible asset ranked last because a ranking metric was missing;
- source status, coverage limitations, and a statement that the screen is not a recommendation.

Do not backfill gaps from memory, infer a reported figure from rank, or present a partial universe as an exhaustive market result.
