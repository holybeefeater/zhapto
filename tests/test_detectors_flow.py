from darkxray.classifier import compute_run_drip
from darkxray.detectors.flow import detect_drip, detect_nagging, detect_price_switch, run_flow_detectors
from darkxray.models import DripResult, FlowRun, PriceObservation
from darkxray.taxonomy import PatternId as P

from .conftest import D, LI, S


def _run(screens, first=None, final=None):
    return FlowRun(target="t", start_url="http://x", screens=screens, first_price=first, final_price=final)


def _zip_run(first_text="Dark Chocolate ₹170 Add"):
    return _run(
        [S(first_text, step=0), S(step=1, line_items=[LI("Handling fee", "₹11"), LI("Rain fee", "₹20"), LI("To pay", "₹201")]),
         S(step=2, line_items=[LI("Amount payable", "₹201")])],
        PriceObservation(amount=170, step=0, context="Dark Chocolate ₹170 Add"),
        PriceObservation(amount=201, step=2))


def test_drip_undisclosed_positive():
    run = _zip_run()
    f = detect_drip(run, compute_run_drip(run))
    assert len(f) == 1 and f[0].pattern == P.DRIP_PRICING and "Handling fee" in f[0].evidence and f[0].step == 2


def test_drip_disclosed_negative():
    run = _zip_run("Dark Chocolate ₹170 + handling fee ₹11 + rain fee ₹20 Add")
    drip = compute_run_drip(run)
    assert drip.delta_abs == 31 and detect_drip(run, drip) == []


def test_drip_no_delta_negative():
    assert detect_drip(_run([]), DripResult(first_shown=100, final_payable=100, delta_abs=0)) == []
    assert detect_drip(_run([]), DripResult()) == []


def test_price_switch_positive():
    run = _run([S(step=0), S(step=1, line_items=[LI("Pro batch (JEE 2027)", "₹999")])],
               PriceObservation(amount=99, step=0, context="JEE Crash Course live batch ₹99 Enrol now"))
    f = detect_price_switch(run, DripResult())
    assert f and f[0].pattern == P.BAIT_AND_SWITCH


def test_price_switch_negative_same_price_and_totals():
    run = _run([S(step=0), S(step=1, line_items=[LI("Dark Chocolate 100g", "₹170"), LI("Total chocolate", "₹999")])],
               PriceObservation(amount=170, step=0, context="Dark Chocolate 100g ₹170"))
    assert detect_price_switch(run, DripResult()) == []
    assert detect_price_switch(_run([]), DripResult()) == []


def test_nagging_three_screens_positive():
    screens = [S(step=i, dialogs=[D(f"Turn on notifications {i}")]) for i in range(3)]
    f = detect_nagging(_run(screens), DripResult())
    assert len(f) == 1 and f[0].pattern == P.NAGGING and "[0, 1, 2]" in f[0].evidence


def test_nagging_negatives():
    two = [S(step=i, dialogs=[D("Turn on notifications")]) for i in range(2)]
    different = [S(step=0, dialogs=[D("Rate us")]), S(step=1, dialogs=[D("Turn on notifications")]),
                 S(step=2, dialogs=[D("Install our app")])]
    assert detect_nagging(_run(two), DripResult()) == []
    assert detect_nagging(_run(different), DripResult()) == []


def test_run_flow_detectors_combines():
    run = _zip_run()
    run.screens = [s.model_copy(update={"dialogs": [D("Allow notifications?")]}) for s in run.screens]
    assert {f.pattern for f in run_flow_detectors(run, compute_run_drip(run))} == {P.DRIP_PRICING, P.NAGGING}
