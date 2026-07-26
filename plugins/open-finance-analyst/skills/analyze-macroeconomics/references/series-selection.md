# Series selection

Use this checklist to select and transform official macroeconomic series consistently.

## Define the construct

Write the economic concept before choosing the series. Record population, sector, geography, nominal or real basis, seasonal adjustment, price basis, unit, and coverage. Prefer the measure closest to the stated question, not the series with the most convenient history.

## Match provider and identifier

- Use FRED for an explicitly identified FRED series when configured. Treat FRED as the distributor unless its metadata identifies it as the originating agency.
- Use World Bank indicators for documented cross-country measures; record country coverage and methodological comparability.
- Use Banco Central do Brasil SGS identifiers for documented Brazilian series; record the supplied unit and any series-specific convention.

Do not substitute a similarly named series without explaining the definitional change.

## Preserve time semantics

- **Observation date:** period the value describes.
- **Release date:** date the value first became public, when known.
- **Vintage:** snapshot of values available at a particular retrieval or historical cutoff.
- **Frequency:** native cadence such as daily, monthly, quarterly, or annual.

Do not silently mix frequencies. Aggregate high-frequency data with a declared rule; do not disaggregate low-frequency data by interpolation unless the user explicitly requests a model and the result is labeled estimated. For point-in-time analysis, exclude observations released after the as-of date. If historical vintages are unavailable, label the data as the latest retrieved vintage and warn that revised values can create look-ahead bias.

## Apply transformations

- Period change: `x_t / x_(t−1) − 1`
- Year-over-year change: `x_t / x_(t−k) − 1`, where `k` matches one year at the native frequency
- Log difference: `ln(x_t) − ln(x_(t−1))`, only for positive observations
- Index rebase: `100 × x_t / x_base`
- Real value: use a documented deflator with compatible geography, frequency, and base convention

Record transformation, lag, annualization rule, and missing-value handling. Preserve the native unit alongside the transformed unit. Never label a monthly change as annualized without giving the compounding convention.

## Review data quality

Check for revised or provisional observations, breaks in series, changed definitions, rebasing, seasonal-adjustment changes, missing periods, and unequal country coverage. Report the latest observation date separately from the retrieval date.
