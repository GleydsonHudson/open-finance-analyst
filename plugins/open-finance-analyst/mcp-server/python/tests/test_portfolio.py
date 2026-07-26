import pytest

from open_finance_analytics.portfolio import portfolio_exposures


def test_portfolio_exposures_known_answer_and_conventions():
    result = portfolio_exposures(
        [
            {
                "symbol": "AAA",
                "quantity": 2.0,
                "price": 50.0,
                "asset_class": "equity",
                "currency": "USD",
                "sector": "technology",
            },
            {
                "symbol": "BND",
                "quantity": 5.0,
                "price": 20.0,
                "asset_class": "bond",
                "currency": "USD",
                "sector": "government",
            },
        ],
        base_currency="USD",
        missing_data_policy="reject",
    )

    assert result["total_market_value"] == pytest.approx(200.0)
    assert result["positions"] == [
        {"symbol": "AAA", "market_value": 100.0, "weight": 0.5},
        {"symbol": "BND", "market_value": 100.0, "weight": 0.5},
    ]
    assert result["exposures"] == {
        "asset_class": {"bond": 0.5, "equity": 0.5},
        "currency": {"USD": 1.0},
        "sector": {"government": 0.5, "technology": 0.5},
    }
    assert result["conventions"] == {
        "base_currency": "USD",
        "missing_data_policy": "reject",
        "weight_basis": "market_value",
    }


def test_portfolio_exposures_applies_explicit_fx_rate_to_base_currency():
    result = portfolio_exposures(
        [
            {
                "symbol": "EUR-ASSET",
                "quantity": 1.0,
                "price": 100.0,
                "currency": "EUR",
                "fx_rate_to_base": 1.2,
            }
        ],
        base_currency="USD",
        missing_data_policy="reject",
    )

    assert result["total_market_value"] == pytest.approx(120.0)
    assert result["positions"][0]["market_value"] == pytest.approx(120.0)


@pytest.mark.parametrize(
    "positions",
    [
        [],
        [{"symbol": "A", "quantity": 1.0, "price": float("nan"), "currency": "USD"}],
        [{"symbol": "A", "quantity": 1.0, "price": -1.0, "currency": "USD"}],
        [{"symbol": "A", "quantity": 1.0, "price": 1.0, "currency": "EUR"}],
    ],
)
def test_portfolio_exposures_rejects_empty_invalid_or_unconvertible_positions(positions):
    with pytest.raises(ValueError):
        portfolio_exposures(
            positions,
            base_currency="USD",
            missing_data_policy="reject",
        )
