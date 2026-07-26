import math

import pytest

from open_finance_analytics.risk import risk_metrics


def test_max_drawdown_known_answer_and_conventions():
    result = risk_metrics([100.0, 120.0, 90.0, 110.0])

    assert result["max_drawdown"] == pytest.approx(-0.25)
    assert result["observations"] == 4
    assert result["return_observations"] == 3
    assert result["conventions"] == {
        "benchmark": None,
        "confidence": 0.95,
        "frequency": 252,
        "missing_data_policy": "reject",
        "return_convention": "simple",
    }


def test_risk_metrics_known_simple_returns_and_benchmark_beta():
    result = risk_metrics(
        [100.0, 110.0, 99.0],
        benchmark=[200.0, 220.0, 198.0],
        benchmark_label="INDEX",
        confidence=0.5,
        frequency=1,
        return_convention="simple",
        missing_data_policy="reject",
    )

    assert result["mean_return"] == pytest.approx(0.0)
    assert result["volatility"] == pytest.approx(math.sqrt(0.02))
    assert result["historical_var"] == pytest.approx(0.0)
    assert result["historical_cvar"] == pytest.approx(0.1)
    assert result["beta"] == pytest.approx(1.0)
    assert result["conventions"]["benchmark"] == "INDEX"


@pytest.mark.parametrize(
    "prices",
    [
        [100.0],
        [100.0, float("nan")],
        [100.0, float("inf")],
        [100.0, 0.0],
    ],
)
def test_risk_metrics_rejects_insufficient_non_finite_or_non_positive_prices(prices):
    with pytest.raises(ValueError):
        risk_metrics(prices)


def test_risk_metrics_drop_policy_is_explicit_and_deterministic():
    result = risk_metrics([100.0, None, 110.0], missing_data_policy="drop")

    assert result["observations"] == 2
    assert result["mean_return"] == pytest.approx(0.1)
    assert result["conventions"]["missing_data_policy"] == "drop"
