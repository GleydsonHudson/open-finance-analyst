import pytest

from open_finance_analytics.fixed_income import (
    bond_cashflows,
    convexity,
    duration,
    price_from_yield,
    yield_from_price,
)


def test_zero_coupon_price_known_answer():
    assert price_from_yield(
        [100.0],
        [1.0],
        annual_yield=0.05,
        frequency=1,
    ) == pytest.approx(95.238095, rel=1e-7)


def test_yield_from_price_inverts_periodic_price():
    assert yield_from_price(
        [5.0, 105.0],
        [1.0, 2.0],
        price=95.5110870740941,
        frequency=1,
        day_count="ACT/365",
        compounding="periodic",
    ) == pytest.approx(0.075, rel=1e-10)


def test_bond_cashflows_known_answer_and_conventions():
    result = bond_cashflows(
        face_value=100.0,
        annual_coupon_rate=0.06,
        years_to_maturity=2.0,
        frequency=2,
        day_count="30/360",
    )

    assert result == {
        "cashflows": [3.0, 3.0, 3.0, 103.0],
        "times": [0.5, 1.0, 1.5, 2.0],
        "conventions": {
            "compounding": "periodic",
            "day_count": "30/360",
            "frequency": 2,
        },
    }


def test_zero_coupon_duration_and_convexity_known_answers():
    assert duration(
        [100.0],
        [2.0],
        annual_yield=0.05,
        frequency=1,
        day_count="ACT/365",
        compounding="periodic",
    ) == pytest.approx(2.0)
    assert convexity(
        [100.0],
        [2.0],
        annual_yield=0.05,
        frequency=1,
        day_count="ACT/365",
        compounding="periodic",
    ) == pytest.approx(6.0 / 1.05**2)


@pytest.mark.parametrize(
    ("cashflows", "times", "annual_yield"),
    [
        ([100.0], [0.0], 0.05),
        ([100.0, 5.0], [1.0, 1.0], 0.05),
        ([100.0], [float("nan")], 0.05),
        ([100.0], [1.0], -1.0),
        ([-100.0], [1.0], 0.05),
    ],
)
def test_price_from_yield_rejects_invalid_cashflows_timing_or_yield_domain(
    cashflows, times, annual_yield
):
    with pytest.raises(ValueError):
        price_from_yield(
            cashflows,
            times,
            annual_yield=annual_yield,
            frequency=1,
            day_count="ACT/365",
            compounding="periodic",
        )


def test_bond_cashflows_rejects_implicit_stub_timing():
    with pytest.raises(ValueError):
        bond_cashflows(
            face_value=100.0,
            annual_coupon_rate=0.06,
            years_to_maturity=1.1,
            frequency=2,
            day_count="ACT/365",
        )
