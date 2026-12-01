import pytest

from darkxray.agent.browser import timer_seconds
from darkxray.agent.policy import (AgentState, GuardrailViolation, HeuristicPolicy, ScriptedPolicy, Step,
                                   check_guardrails, dismiss_actions, host_allowed, is_payment_screen)
from darkxray.models import DripResult, Finding, LineItem
from darkxray.scoring import grade_for, score_findings, verdict_for
from darkxray.taxonomy import PatternId as P

from .conftest import CB, D, E, S


# ------------------------------------------------------------------ guardrails
@pytest.mark.parametrize("text", ["Pay ₹255", "Place order", "Confirm & Pay", "Complete purchase", "Make payment", "Pay now"])
def test_g1_payment_click_refused(text):
    with pytest.raises(GuardrailViolation, match="G1"):
        check_guardrails(E(1, "button", text), "http://127.0.0.1/x", ["127.0.0.1"])


def test_g1_allows_proceed_to_payment():
    check_guardrails(E(1, "button", "Proceed to payment"), "http://127.0.0.1/x", ["127.0.0.1"])


def test_g2_off_domain_link_refused_and_relative_allowed():
    with pytest.raises(GuardrailViolation, match="G2"):
        check_guardrails(E(1, "a", "Partner", href="https://evil.example.org/"), "http://shop.in/x", ["shop.in"])
    check_guardrails(E(1, "a", "Cart", href="/cart"), "http://shop.in/x", ["shop.in"])
    check_guardrails(E(1, "a", "Top", href="#top"), "http://shop.in/x", ["shop.in"])


def test_host_allowed():
    assert host_allowed("https://www.pw.live/a", ["pw.live"]) and host_allowed("about:blank", ["x"])
    assert not host_allowed("https://pw.live.evil.com/", ["pw.live"])


def test_is_payment_screen():
    assert is_payment_screen(S(elements=[E(1, "button", "Pay ₹93")]))
    assert not is_payment_screen(S(elements=[E(1, "button", "Proceed to payment")]))
    assert not is_payment_screen(S(elements=[E(1, "button", "Pay ₹93", visible=False)]))


def test_timer_seconds():
    assert timer_seconds("09:59") == 599 and timer_seconds("05:12:33") == 18753
    assert timer_seconds("30d 01:00:00") == 30 * 86400 + 3600 and timer_seconds("soon") is None


# ------------------------------------------------------------------ policies
def test_dismiss_prefers_button_then_escape():
    s = S(dialogs=[D("Allow notifications?", "d1"), D("Rate us", "d2")],
          elements=[E(5, "button", "Allow", in_dialog=True, dialog_id="d1"),
                    E(6, "button", "Not now", in_dialog=True, dialog_id="d1")])
    acts = dismiss_actions(s)
    assert (acts[0].kind, acts[0].idx) == ("click", 6) and acts[1].kind == "escape"


def test_heuristic_prefers_progress_and_avoids_traps():
    s = S(elements=[E(1, "a", "Clean now", href="/x.apk"), E(2, "button", "No, I like paying more"),
                    E(3, "button", "Proceed to payment"), E(4, "button", "Pay ₹99"),
                    E(5, "button", "Continue", disabled=True), E(6, "input", type="tel", required=True, name="m"),
                    CB(7, "I accept the terms", required=True), CB(8, "Add pass ₹29", checked=True)])
    acts = HeuristicPolicy().next_actions(s, AgentState())
    kinds = [(a.kind, a.idx) for a in acts]
    assert ("fill", 6) in kinds and ("check", 7) in kinds and kinds[-1] == ("click", 3)
    assert ("check", 8) not in kinds  # never touches optional boxes -> default path is measured


def test_heuristic_add_intent_then_loop_penalty():
    pol, st = HeuristicPolicy(), AgentState()
    s = S(elements=[E(1, "button", "Add"), E(2, "button", "Select seat A1", aria_label="Select seat A1")])
    assert pol.next_actions(s, st)[-1].idx == 1
    st.first_price_captured = True
    st.clicks[(s.url, "Select seat A1 Select seat A1")] = 0
    assert pol.next_actions(s, st)[-1].idx == 2
    st.clicks[(s.url, "Select seat A1 Select seat A1")] = 3
    assert pol.next_actions(S(elements=[E(2, "button", "Select seat A1", aria_label="Select seat A1")]), st) is None


def test_scripted_policy_finds_targets_and_reports_missing():
    s = S(elements=[E(1, "button", "Add", context="Amla Juice ₹120"), E(2, "button", "Add", context="Dark Chocolate ₹170"),
                    E(3, "input", type="text", name="mobile"), CB(4, "consent", name="consent")])
    pol = ScriptedPolicy([[Step("fill", name="mobile", value="9"), Step("check", name="consent"),
                           Step("click", text="^Add$", near="Dark", label="cart")],
                          [Step("click", text="^Nope$")]])
    acts = pol.next_actions(s, AgentState())
    assert [(a.kind, a.idx) for a in acts] == [("fill", 3), ("check", 4), ("click", 2)] and acts[-1].next_label == "cart"
    assert pol.next_actions(s, AgentState()) is None and "not found" in pol.error
    assert pol.next_actions(s, AgentState()) is None  # script exhausted


# ------------------------------------------------------------------ scoring
def F(p, c, source="rule"):
    return Finding(pattern=p, confidence=c, evidence="e", source=source, needs_review=source == "llm" or c < 0.7)


@pytest.mark.parametrize("score,grade", [(100, "A"), (90, "A"), (89.9, "B"), (75, "B"), (74.9, "C"), (60, "C"),
                                         (59.9, "D"), (40, "D"), (39.9, "F"), (0, "F")])
def test_grade_boundaries(score, grade):
    assert grade_for(score) == grade


def test_score_weights_review_and_drip_cap():
    assert score_findings([], DripResult()) == 100
    assert score_findings([F(P.DRIP_PRICING, 1.0)], DripResult()) == 90          # weight 10
    assert score_findings([F(P.DRIP_PRICING, 1.0, "llm")], DripResult()) == 97.5  # review at 25%
    d = DripResult(first_shown=100, undisclosed_fees=[LineItem(label="Handling fee", amount_text="₹50", amount=50)])
    assert score_findings([], d) == 85  # 50% undisclosed capped at 15
    many = [F(p, 1.0) for p in P]
    assert score_findings(many, d) == 0


def test_verdicts():
    assert verdict_for([]) == "PASS"
    assert verdict_for([F(P.NAGGING, 0.6)]) == "CONDITIONAL"
    assert verdict_for([F(P.NAGGING, 0.95, "llm")]) == "CONDITIONAL"
    assert verdict_for([F(P.NAGGING, 0.8)]) == "FAIL"
