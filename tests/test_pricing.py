import pytest

from darkxray.models import PriceObservation
from darkxray.pricing import (all_inr, compute_drip, fee_key, final_payable, is_addon, is_fee, is_total,
                              normalise_label, parse_inr)

from .conftest import E, LI, S


@pytest.mark.parametrize("text,expected", [
    ("₹170", 170.0), ("₹ 1,23,456.50", 123456.5), ("Rs. 99", 99.0), ("INR 49", 49.0), ("FREE", 0.0),
    ("-₹20", -20.0), ("Total ₹305.40", 305.4), ("Pay ₹1,009", 1009.0), ("rs 15", 15.0),
])
def test_parse_inr_valid(text, expected):
    assert parse_inr(text) == expected


@pytest.mark.parametrize("text", [None, "", "abc", "Free delivery on orders", "100 dollars", "₹"])
def test_parse_inr_rejects_garbage(text):
    assert parse_inr(text) is None


def test_all_inr_finds_every_amount():
    assert all_inr("₹170 ₹199 and -₹5") == [170.0, 199.0, -5.0]


def test_label_helpers():
    assert normalise_label("GST on convenience fee (18%) ₹5.40") == "gst on convenience fee"
    assert fee_key("Small cart fee") == "small cart"
    assert fee_key("Handling charges") == "handling"
    assert is_total(LI("To pay", "₹255")) and is_total(LI("Total amount", "₹1"))
    assert not is_total(LI("Item total", "₹170"))
    assert is_fee(LI("Convenience fee", "₹30")) and not is_fee(LI("ZipPass (1 month)", "₹29"))
    assert is_addon(LI("ZipPass (1 month)", "₹29")) and is_addon(LI("SmileFund donation", "₹1"))
    assert not is_addon(LI("To pay", "₹29"))


def test_final_payable_prefers_last_total_line():
    s = S(step=3, line_items=[LI("Item total", "₹170"), LI("Total", "₹200"), LI("To pay", "₹255")])
    fp = final_payable(s)
    assert fp.amount == 255 and fp.step == 3


def test_final_payable_falls_back_to_pay_button():
    s = S(elements=[E(1, "button", "Pay ₹93")])
    assert final_payable(s).amount == 93


def test_final_payable_none_when_absent():
    assert final_payable(S(elements=[E(1, "button", "Continue")])) is None


def _drip(first_text, checkout_lines, first=170.0, final=255.0):
    first_scr = S(text=first_text, step=0)
    checkout = [S(step=1, line_items=checkout_lines)]
    return compute_drip(PriceObservation(amount=first, step=0), PriceObservation(amount=final, step=2), first_scr, checkout)


def test_drip_positive_with_undisclosed_fees():
    d = _drip("Dark chocolate ₹170", [LI("Handling fee", "₹11"), LI("Small cart fee", "₹25"), LI("ZipPass", "₹29"),
                                     LI("Delivery fee", "FREE"), LI("To pay", "₹255")])
    assert d.delta_abs == 85 and d.delta_pct == 50.0
    assert [f.label for f in d.undisclosed_fees] == ["Handling fee", "Small cart fee"]
    assert d.undisclosed_total == 36 and d.undisclosed_pct == pytest.approx(21.18, 0.01)
    assert [a.label for a in d.addons] == ["ZipPass"]


def test_drip_disclosed_fee_is_not_undisclosed():
    d = _drip("Milk ₹68 + delivery fee ₹25", [LI("Delivery fee", "₹25")], first=68, final=93)
    assert d.delta_abs == 25 and not d.undisclosed_fees and [f.label for f in d.disclosed_fees] == ["Delivery fee"]


def test_drip_zero_and_negative():
    assert _drip("x", [], first=100, final=100).delta_abs == 0
    neg = _drip("x", [LI("Coupon", "-₹10")], first=100, final=90)
    assert neg.delta_abs == -10 and not neg.undisclosed_fees


def test_drip_missing_prices():
    d = compute_drip(None, None, None, [])
    assert d.delta_abs is None and d.undisclosed_pct == 0.0
