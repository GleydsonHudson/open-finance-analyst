# Screen contract

Freeze this contract before data collection so the result cannot be tuned after observing winners.

## Required fields

| Field | Contract |
| --- | --- |
| Universe | Enumerated assets, share classes, geography, asset type, and constituent-list provenance |
| Filters | Ordered field, operator, threshold, unit, measurement period, and inclusivity |
| Ranking | Metric definitions, ascending or descending direction, weighting or lexicographic order |
| As-of date | Cutoff for prices, facts, filings, and universe membership |
| Missing-data policy | Exclude, rank last, or retain as insufficient data; never impute unless an explicit model is requested |
| Tie-break | Stable final rule such as identifier order, or equal-rank treatment |
| Output size | Number of results after eligibility, without relaxing filters |

An asset outside the starting universe cannot enter the result. Preserve separate securities when economics or voting rights differ.

## Evaluation rules

1. Evaluate every filter as `pass`, `fail`, or `missing`.
2. Apply filters before ranking unless the contract explicitly defines a top-N filter on a ranked field.
3. Compare values only when definitions, periods, units, and currencies are compatible.
4. Use data known by the as-of date for historical screens; later restatements require an explicitly labeled revised-data screen.
5. Apply the missing-data policy uniformly. Missing is not zero, false, or a worst observed value.
6. Apply the tie-break only after all substantive ranking keys.

For a weighted score, document each normalization and weight. For lexicographic ranking, list keys in priority order. Do not call an ordinal rank a quantitative difference in attractiveness.

## Audit table

Include at least:

`identifier | universe status | source period | filter results | missing fields | eligible | ranking inputs | final rank | exclusion reason`

Reconcile counts with:

`starting universe = eligible + excluded + insufficient data`

If coverage is partial, label the result as a screen of the covered subset and list uncovered assets. Never invent data to complete the table.
