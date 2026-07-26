---
name: analyze-macroeconomics
description: Analyze macroeconomic conditions and policy questions from explicitly selected official time series while preserving frequency, units, transformations, release timing, and data vintage. Use for inflation, growth, labor, interest-rate, monetary-policy, or cross-country macro analysis; do not use for issuer valuation or asset-universe ranking.
---

# Analyze Macroeconomics

Make every macro conclusion reproducible from identified series and time-aware evidence.

## Define the question

1. Confirm geography, variable, objective, sample period, as-of date, and comparison basis.
2. Translate broad concepts such as inflation or growth into measurable indicators. Ask only when competing definitions would materially change the conclusion.
3. Read [series selection](references/series-selection.md) before choosing a provider, frequency, transformation, or vintage treatment.

## Use only the specialist tools

- Call `finance_source_status` before retrieval when provider readiness is unknown.
- Call `finance_macro_series` with an explicit official source and its valid identifier fields.

Preserve provider, URL, retrieval time, quality, warnings, units, limitations, observation dates, and any release metadata returned. If the requested historical vintage is not available, say that the series is the latest retrieved vintage and do not imply it reproduces the information set available at an earlier date.

## Build the analysis

1. Create a series ledger containing identifier, definition, unit, native frequency, seasonal adjustment, observation span, release date or cadence, requested as-of date, retrieved vintage, and transformation.
2. Inspect missing observations, breaks, rebasing, methodology changes, revisions, and provisional values before calculating changes.
3. Align series deliberately. Do not silently mix frequencies, interpolate missing releases, or treat publication date as observation date.
4. Apply transformations only after recording the native unit and frequency. Distinguish level, period-over-period change, year-over-year change, annualized rate, real value, and index rebasing.
5. Separate evidence from interpretation. Identify plausible mechanisms, competing explanations, and evidence that would falsify the preferred interpretation.

## Report

Provide:

- the question, geography, sample, and as-of date;
- the series ledger, including frequency and vintage;
- the observed pattern and reproducible transformations;
- the interpretation and at least one competing explanation;
- policy or market implications stated conditionally;
- source quality, revisions, unavailable vintages, and other limitations.

Avoid causal language unless the design supports it. Do not treat correlation, timing, or a single release surprise as proof of causation.
