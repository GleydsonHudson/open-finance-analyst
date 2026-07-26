# Screen contract

Freeze this contract before data collection so the result cannot be tuned after observing winners.

## Required fields

| Field | Contract |
| --- | --- |
| Universe | Enumerated assets, share classes, geography, asset type, and constituent-list provenance |
| Filters | Ordered field, operator, threshold, unit, measurement period, and inclusivity |
| Ranking | Metric definitions, ascending or descending direction, weighting or lexicographic order |
| As-of date | Cutoff for prices, facts, filings, and universe membership |
| Filter missingness policy | Exclude or retain as insufficient data when evidence required by an eligibility filter is missing; never send the asset to ranking |
| Ranking missingness policy | For an otherwise eligible asset missing a ranking metric, exclude, retain as insufficient data, or rank last |
| Tie-break | Stable final rule such as identifier order, or equal-rank treatment |
| Output size | Number of results after eligibility, without relaxing filters |

An asset outside the starting universe cannot enter the result. Preserve separate securities when economics or voting rights differ.

## Filter missingness

Treat missing eligibility evidence for any required filter as a failure to establish eligibility. Apply the frozen policy by excluding the asset or retaining it as insufficient data. Never rank last an asset whose eligibility filter is missing because it has not qualified for ranking.

Do not impute, treat missing as zero, or infer a pass from another metric. Record the missing field and affected filter in the audit table.

## Ranking missingness

Apply this policy only to an otherwise eligible asset that passed every eligibility filter. When that asset has a missing ranking metric, apply the frozen ranking policy: exclude it, retain it as insufficient data, or rank last. Identify the missing metric in the output.

Do not use rank last as a substitute for missing eligibility evidence. Do not impute a ranking value unless the user explicitly requested a model before the screen was run.

## Evaluation rules

1. Evaluate every filter as `pass`, `fail`, or `missing`.
2. Apply filters before ranking unless the contract explicitly defines a top-N filter on a ranked field.
3. Compare values only when definitions, periods, units, and currencies are compatible.
4. Use data known by the as-of date for historical screens; later restatements require an explicitly labeled revised-data screen.
5. Resolve missing filter evidence under Filter missingness before constructing the eligible set.
6. Resolve a missing ranking metric under Ranking missingness only after the asset enters the eligible set.
7. Apply the tie-break only after all substantive ranking keys.

For a weighted score, document each normalization and weight. For lexicographic ranking, list keys in priority order. Do not call an ordinal rank a quantitative difference in attractiveness.

## Audit table

Include at least:

`identifier | universe status | source period | filter results | missing fields | eligible | ranking inputs | final rank | exclusion reason`

Reconcile counts with:

`starting universe = eligible + excluded + insufficient data`

If coverage is partial, label the result as a screen of the covered subset and list uncovered assets. Never invent data to complete the table.
