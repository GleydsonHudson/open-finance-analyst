# Risk conventions

Record these choices with every risk result.

| Field | Required treatment |
| --- | --- |
| Sample period | State start and end dates, lookback rationale, and effective observation count |
| Observation frequency | Choose daily, weekly, or monthly observations and do not silently mix frequencies |
| Return convention | Declare simple or log returns and apply the choice consistently to assets and benchmark |
| Benchmark | Identify benchmark identifier, currency, and total-price treatment, or state that none is used |
| Confidence level | State the numeric level and tail convention for tail-risk measures |
| Missing-data convention | Declare calendar alignment and gap policy; refuse calculation when alignment would make the sample incoherent |

## Additional controls

- Declare horizon, annualization factor, weighting scheme, and whether distributions are empirical or modeled.
- Use adjusted or total-return series consistently when distributions or splits are material.
- Preserve base and native currencies and disclose whether FX risk is included, hedged, or held constant.
- For correlation or beta, name the aligned pairwise sample rather than assuming every asset uses the same count.
- For stress tests, distinguish observed historical episodes from hypothetical shocks and identify every mapped exposure.
- Report confidence intervals or qualitative confidence when available. A confidence level is a model input, not a promise about realized losses.

If missing values, stale observations, or sparse samples materially change the result, compare a defensible alternative convention or refuse the calculation. Never fill price gaps solely to improve apparent completeness.
