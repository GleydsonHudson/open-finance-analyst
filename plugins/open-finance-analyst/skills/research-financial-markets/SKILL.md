---
name: research-financial-markets
description: Research a financial-market event, sector, or theme by combining filings, official macro series, and dated market history with explicit source provenance and status. Use for market narratives, event timelines, sector drivers, and cross-source research questions that no narrower company, macro, bond, portfolio, risk, real-estate, or screening workflow owns.
---

# Research Financial Markets

Produce a dated evidence chain, not a plausible-sounding market story.

## Frame the research

1. Define the market, theme or event, geography, instruments, objective, date range, and as-of date.
2. Break the question into claims that require issuer evidence, macro evidence, or price evidence.
3. Read [source hierarchy and status](references/source-hierarchy.md) before collecting evidence.

## Use only the specialist tools

- Call `finance_source_status` first and record source status without exposing configuration secrets.
- Use `finance_filings` for issuer disclosures and filing chronology.
- Use `finance_macro_series` for explicitly selected official macro data.
- Use `finance_market_history` for bounded price observations with declared interval, currency, and missing-data policy.

Prioritize primary sources before secondary sources. Treat market prices as observations, not explanations. Preserve provider, originating source when known, URL, publication or filing date, retrieval time, quality, warnings, units, currency, and limitations.

## Build the evidence chain

1. Create a source ledger before drafting conclusions. Mark each source as available, unavailable, stale, or partial.
2. Build a chronology that separates event time, publication time, filing time, observation time, and retrieval time.
3. Map each material claim to at least one source. Distinguish direct evidence, calculation, and inference.
4. Seek disconfirming evidence and alternative mechanisms. Do not infer causality solely from price movement after an event.
5. Narrow the claim when evidence is missing. Never manufacture a quotation, statistic, source, publication date, or consensus view.

## Report

Present:

- scope and as-of date;
- event chronology;
- sourced findings grouped by claim;
- calculations and market observations;
- interpretation, alternative explanations, and disconfirming evidence;
- source ledger with source status and retrieval dates;
- limitations and unanswered questions.

Use calibrated language for inference. State whether evidence supports, is consistent with, contradicts, or is insufficient to assess each important claim.
