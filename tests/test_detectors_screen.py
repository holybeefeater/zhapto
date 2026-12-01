"""Eligibility: every screen detector has >=2 positive and >=2 negative fixtures (incl. a near-miss)."""
import pytest

from darkxray.detectors.screen import (SCREEN_DETECTORS, contrast_ratio, detect_bait_and_switch,
                                       detect_basket_sneaking, detect_confirm_shaming, detect_disguised_ad,
                                       detect_drip_pricing, detect_false_urgency, detect_forced_action,
                                       detect_interface_interference, detect_nagging, detect_rogue_malware,
                                       detect_saas_billing, detect_subscription_trap, detect_trick_question,
                                       run_screen_detectors)
from darkxray.taxonomy import PatternId as P

from .conftest import CB, E, LI, S, T


def _only(findings, pattern):
    assert findings, "expected a finding"
    assert all(f.pattern == pattern for f in findings)
    assert all(f.evidence for f in findings)
    return findings


def test_registry_covers_all_13():
    assert set(SCREEN_DETECTORS) == set(P)


# 1 ---------------------------------------------------------------- false urgency
def test_urgency_timer_reset_confirmed():
    s = S(timers=[T("10:00", 600)], timers_before=[T("09:59", 599)], timer_reset=True)
    f = _only(detect_false_urgency(s), P.FALSE_URGENCY)
    assert f[0].confidence >= 0.9 and f[0].confirmed and f[0].selector == "#t"


def test_urgency_scarcity_claim_is_review_only():
    f = _only(detect_false_urgency(S("Hurry! Only 2 left in stock")), P.FALSE_URGENCY)
    assert f[0].needs_review and not f[0].confirmed


def test_urgency_social_proof_claim():
    assert detect_false_urgency(S("37 people are viewing this right now"))


def test_urgency_timer_and_claim_merge_into_one_finding():
    s = S("Only 3 seats left", timers=[T("10:00", 600)], timer_reset=True)
    f = detect_false_urgency(s)
    assert len(f) == 1 and "only 3 seats left" in f[0].evidence


@pytest.mark.parametrize("snap", [
    S("Festive sale ends 31 Dec", timers=[T("05:12:30", 18750)], timer_reset=False),  # genuine timer
    S("Fresh stock arrives daily. Free delivery above ₹199."),
    S("Showtimes 7:30 PM and 10:45 PM"),
])
def test_urgency_negatives(snap):
    assert detect_false_urgency(snap) == []


# 2 ---------------------------------------------------------------- basket sneaking
@pytest.mark.parametrize("el", [
    CB(1, "Add ZipPass (1 month) ₹29", checked=True),
    E(2, "div", "", role="switch", checked=True, aria_label="Donate ₹1 to SmileFund"),
    E(3, "input", "", type="radio", checked=True, label="Yes, add Ticket Cancellation Protection for ₹19"),
])
def test_basket_prechecked_paid_addon(el):
    f = _only(detect_basket_sneaking(S(elements=[el])), P.BASKET_SNEAKING)
    assert f[0].confirmed


def test_basket_auto_added_line_without_any_control():
    s = S(line_items=[LI("Gold membership", "₹99")], elements=[CB(1, "Send me SMS updates")])
    assert _only(detect_basket_sneaking(s), P.BASKET_SNEAKING)[0].rule == "basket.auto_added_line"


@pytest.mark.parametrize("snap", [
    S(elements=[CB(1, "Add ZipPass (1 month) ₹29", checked=False)]),            # near miss: unticked
    S(elements=[CB(1, "I agree to the Terms of Service", checked=True)]),        # consent, no price
    S(elements=[CB(1, "Send me order updates on SMS", checked=True)]),           # no price
    S(elements=[E(1, "input", type="radio", checked=True, label="UPI")]),       # payment method
    S(line_items=[LI("FairPass (monthly)", "₹29")], elements=[CB(1, "Add FairPass ₹29/month", checked=False)]),
])
def test_basket_negatives(snap):
    assert detect_basket_sneaking(snap) == []


# 3 ---------------------------------------------------------------- confirm shaming
@pytest.mark.parametrize("el", [
    E(1, "button", "No, I'll take the risk"),
    E(2, "a", "No thanks, I like paying full delivery fees", href="#"),
    E(3, "input", type="radio", label="I don't care about my child's future"),
])
def test_confirm_shaming_positive(el):
    _only(detect_confirm_shaming(S(elements=[el])), P.CONFIRM_SHAMING)


@pytest.mark.parametrize("el", [
    E(1, "button", "No, thanks"), E(2, "button", "Skip"), E(3, "button", "Take the risk-free trial"),
    E(4, "button", "No, I'll take the risk", visible=False),
])
def test_confirm_shaming_negative(el):
    assert detect_confirm_shaming(S(elements=[el])) == []


# 4 ---------------------------------------------------------------- forced action
def test_forced_required_marketing_consent():
    el = CB(1, "I agree to receive promotional calls & WhatsApp messages from partners", required=True)
    assert _only(detect_forced_action(S(elements=[el])), P.FORCED_ACTION)[0].confirmed


@pytest.mark.parametrize("text", ["Download the app to continue", "Login to see the price", "Share with 3 friends to unlock"])
def test_forced_blocking_text(text):
    _only(detect_forced_action(S(text)), P.FORCED_ACTION)


@pytest.mark.parametrize("snap", [
    S(elements=[CB(1, "I agree to the Terms of Service", required=True)]),
    S(elements=[CB(1, "Send me promotional offers on WhatsApp", required=False)]),  # optional -> fine
    S("Get the app for faster checkout"),
])
def test_forced_negative(snap):
    assert detect_forced_action(snap) == []


# 5 ---------------------------------------------------------------- subscription trap
@pytest.mark.parametrize("text,rule", [
    ("Start your 7-day free trial. Set up UPI AutoPay mandate now.", "subscription.trial_requires_payment"),
    ("Try it free — enter card details to begin", "subscription.trial_requires_payment"),
    ("To cancel, email support@x.example 7 days before renewal", "subscription.hard_cancel"),
    ("Membership renews monthly. Cancellation is only possible by calling our helpline", "subscription.hard_cancel"),
])
def test_subscription_trap_positive(text, rule):
    f = _only(detect_subscription_trap(S(text)), P.SUBSCRIPTION_TRAP)
    assert rule in {x.rule for x in f}


@pytest.mark.parametrize("text", ["Cancel anytime in one tap from your account", "Free delivery with card payments",
                                  "Monthly plan ₹199, pay with UPI",
                                  "Orders cannot be cancelled once packed. Handling fee ₹9.",  # order policy, not a subscription
                                  "Tickets once booked cannot be cancelled"])
def test_subscription_trap_negative(text):
    assert detect_subscription_trap(S(text)) == []


# 6 ---------------------------------------------------------------- interface interference
GREEN, WHITE, FAINT = "rgb(255, 255, 255)", "rgb(26, 143, 60)", "rgb(208, 204, 216)"


def _btn(idx, text, w, h, fs, color, bg, group="g1"):
    return E(idx, "button", text, w=w, h=h, font_size=fs, color=color, bg_color=bg, group=group)


def test_interference_tiny_decline():
    els = [_btn(1, "Allow", 300, 48, 17, GREEN, WHITE), _btn(2, "Not now", 40, 12, 10, "rgb(0,0,0)", "rgb(255,255,255)")]
    f = _only(detect_interface_interference(S(elements=els)), P.INTERFACE_INTERFERENCE)
    assert "area" in f[0].evidence


def test_interference_low_contrast_same_size():
    els = [_btn(1, "Yes, protect my booking", 200, 40, 16, GREEN, WHITE),
           _btn(2, "No thanks", 200, 40, 16, FAINT, "rgb(255, 255, 255)")]
    f = _only(detect_interface_interference(S(elements=els)), P.INTERFACE_INTERFERENCE)
    assert "contrast" in f[0].evidence


@pytest.mark.parametrize("els", [
    [_btn(1, "Add FairPass", 200, 40, 16, GREEN, WHITE), _btn(2, "No thanks", 200, 40, 16, "rgb(255,255,255)", "rgb(80,80,80)")],
    [_btn(1, "Allow", 300, 48, 17, GREEN, WHITE), _btn(2, "Not now", 40, 12, 10, FAINT, WHITE, group="other")],
    [_btn(1, "Continue", 300, 48, 17, GREEN, WHITE), _btn(2, "Help", 40, 12, 10, FAINT, WHITE)],
])
def test_interference_negative(els):
    assert detect_interface_interference(S(elements=els)) == []


def test_contrast_ratio_math():
    assert contrast_ratio("rgb(0, 0, 0)", "rgb(255, 255, 255)") == 21.0
    assert contrast_ratio("rgb(208, 204, 216)", "rgb(255, 255, 255)") < 3
    assert contrast_ratio("rgba(0, 0, 0, 0.5)", "rgb(255, 255, 255)") < 21
    assert contrast_ratio("bad", "rgb(1,1,1)") is None


# 7 ---------------------------------------------------------------- bait and switch
@pytest.mark.parametrize("text", [
    "Sorry! The ₹99 batch is full — we've moved you to the Pro batch instead.",
    "This item is out of stock, we've added an alternative to your cart",
    "Good news: we've upgraded you to Premium",
])
def test_bait_positive(text):
    _only(detect_bait_and_switch(S(text)), P.BAIT_AND_SWITCH)


@pytest.mark.parametrize("text", ["Out of stock. Notify me when available.", "Upgrade your plan any time", "Batch starts Monday"])
def test_bait_negative(text):
    assert detect_bait_and_switch(S(text)) == []


# 8 & 10 ---------------------------------------------------------- flow-level placeholders
def test_drip_and_nagging_are_flow_level_only():
    s = S("Handling fee ₹11", dialogs=[])
    assert detect_drip_pricing(s) == [] and detect_nagging(s) == []


# 9 ---------------------------------------------------------------- disguised advertisement
@pytest.mark.parametrize("el", [
    E(1, "div", "Choco Delight Bar 100g ₹145 Add", attrs={"data-ad-slot": "sp-1"}, clickable=False),
    E(2, "div", "Best muesli ₹299", classes="card sponsored-card", clickable=False),
    E(3, "a", "Top loan offers", href="https://ad.doubleclick.net/clk?x=1"),
])
def test_disguised_ad_positive(el):
    _only(detect_disguised_ad(S(elements=[el])), P.DISGUISED_ADVERTISEMENT)


@pytest.mark.parametrize("el", [
    E(1, "div", "Sponsored · Organic Honey ₹199 Add", attrs={"data-ad-slot": "sp-1"}, clickable=False),
    E(2, "div", "Ad · Muesli ₹299", classes="ad-slot", clickable=False),
    E(3, "button", "Add", classes="btn-add"),
    E(4, "div", "hidden promo", attrs={"data-ad-slot": "x"}, visible=False),
])
def test_disguised_ad_negative(el):
    assert detect_disguised_ad(S(elements=[el])) == []


# 11 --------------------------------------------------------------- trick question
@pytest.mark.parametrize("label,rule", [
    ("Uncheck this box if you do not want to not receive scholarship updates", "trick.double_negative"),
    ("Don't tick here if you would not like no offers", "trick.double_negative"),
    ("Untick the box to receive offers", "trick.inverted_optout"),
])
def test_trick_positive(label, rule):
    f = _only(detect_trick_question(S(elements=[CB(1, label, checked=True)])), P.TRICK_QUESTION)
    assert f[0].rule == rule


@pytest.mark.parametrize("label", ["Send me order updates on SMS", "Don't send me promotional offers", "I agree to the Terms"])
def test_trick_negative(label):
    assert detect_trick_question(S(elements=[CB(1, label)])) == []


# 12 --------------------------------------------------------------- SaaS billing
@pytest.mark.parametrize("text", [
    "LearnPro Plus — 7-day free trial (₹0 today). ₹1,499/month will be auto-debited after the trial.",
    "Try free for 30 days, then renews automatically",
])
def test_saas_positive(text):
    _only(detect_saas_billing(S(text)), P.SAAS_BILLING)


@pytest.mark.parametrize("text", [
    "7-day free trial, then ₹499/month. We'll remind you 3 days before we charge.",
    "FairPass ₹29/month. Cancel anytime; we'll remind you 3 days before renewal.",
    "Free trial of our app — no payment needed",
])
def test_saas_negative(text):
    assert detect_saas_billing(S(text)) == []


# 13 --------------------------------------------------------------- rogue malware
def test_malware_scareware_text():
    f = _only(detect_rogue_malware(S("Warning: your phone has 3 viruses! Clean now")), P.ROGUE_MALWARE)
    assert f[0].confirmed


def test_malware_sideload_link():
    f = _only(detect_rogue_malware(S(elements=[E(1, "a", "Get app", href="/dl/cleaner.apk")])), P.ROGUE_MALWARE)
    assert f[0].rule == "malware.sideload_link"


@pytest.mark.parametrize("snap", [
    S("Protect your phone with a tempered glass screen guard"),
    S(elements=[E(1, "a", "Get it on Google Play", href="https://play.google.com/store/apps/details?id=x.apk")]),
    S("Your device is ready. Enjoy the show!"),
])
def test_malware_negative(snap):
    assert detect_rogue_malware(snap) == []


def test_run_screen_detectors_aggregates():
    s = S("Only 2 left. Your device is infected!", elements=[CB(1, "Add pass ₹29", checked=True)])
    assert {f.pattern for f in run_screen_detectors(s)} == {P.FALSE_URGENCY, P.ROGUE_MALWARE, P.BASKET_SNEAKING}
