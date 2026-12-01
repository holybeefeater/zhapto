"""Deterministic, explainable screen-level detectors (one per CCPA pattern).

Each detector takes a :class:`ScreenSnapshot` and returns a list of :class:`Finding`.
They rely on text + computed style + DOM state only (no site-specific selectors), so
they work on replica flows and on live pages alike.
"""
from __future__ import annotations

import re
from collections import defaultdict
from typing import Callable

from ..models import Element, Finding, ScreenSnapshot
from ..pricing import ADDON_RE, is_addon, parse_inr, with_amounts
from ..taxonomy import PatternId as P

Detector = Callable[[ScreenSnapshot], list[Finding]]


def _norm(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").replace("’", "'")).strip().lower()


def _clip(s: str, n: int = 160) -> str:
    s = re.sub(r"\s+", " ", s or "").strip()
    return s if len(s) <= n else s[: n - 1] + "…"


def _f(pattern: P, conf: float, evidence: str, snap: ScreenSnapshot, rule: str, selector: str = "") -> Finding:
    return Finding(pattern=pattern, confidence=conf, evidence=_clip(evidence), step=snap.step,
                   selector=selector, rule=rule, needs_review=conf < 0.7)


# ---------------------------------------------------------------- colour maths
def _parse_rgb(c: str) -> tuple[float, float, float, float] | None:
    m = re.match(r"rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)", c or "")
    if not m:
        return None
    a = float(m.group(4)) if m.group(4) is not None else 1.0
    return float(m.group(1)), float(m.group(2)), float(m.group(3)), a


def _lum(rgb: tuple[float, float, float]) -> float:
    def ch(v: float) -> float:
        v = v / 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast_ratio(fg: str, bg: str, opacity: float = 1.0) -> float | None:
    f, b = _parse_rgb(fg), _parse_rgb(bg)
    if not f or not b:
        return None
    alpha = f[3] * opacity
    fr = tuple(alpha * f[i] + (1 - alpha) * b[i] for i in range(3))
    l1, l2 = sorted([_lum(fr), _lum(b[:3])], reverse=True)
    return round((l1 + 0.05) / (l2 + 0.05), 2)


# ---------------------------------------------------------------- 1. false urgency
SCARCITY_RE = re.compile(
    r"(only \d+ (?:left|remaining|seats? left|items? left)|\d+ (?:people|users|others|students) "
    r"(?:are )?(?:viewing|looking at|booking|watching|enrolling)|selling (?:out )?fast|fast filling|"
    r"almost (?:gone|sold out)|in high demand|hurry[,!]? )"
)


def detect_false_urgency(s: ScreenSnapshot) -> list[Finding]:
    out: list[Finding] = []
    if s.timer_reset:
        before = ", ".join(t.text for t in s.timers_before) or "?"
        after = ", ".join(t.text for t in s.timers) or "?"
        out.append(_f(P.FALSE_URGENCY, 0.92,
                      f"Countdown resets on reload (before reload: {before}; after reload: {after})",
                      s, "urgency.timer_reset", s.timers[0].selector if s.timers else ""))
    m = SCARCITY_RE.search(_norm(s.text) + " ")
    if m and not out:
        out.append(_f(P.FALSE_URGENCY, 0.6, f"Unverifiable scarcity/social-proof claim: '{m.group(0).strip()}'",
                      s, "urgency.scarcity_claim"))
    elif m:
        out[0].evidence = _clip(out[0].evidence + f"; also claims '{m.group(0).strip()}'")
    return out


# ---------------------------------------------------------------- 2. basket sneaking
def _is_toggle(e: Element) -> bool:
    return e.type in ("checkbox", "radio") or e.role in ("checkbox", "switch")


def detect_basket_sneaking(s: ScreenSnapshot) -> list[Finding]:
    out = []
    for e in s.elements:
        if not (_is_toggle(e) and e.checked and e.visible and e.type != "radio"):
            continue
        lab = e.label or e.aria_label or e.text
        amt = parse_inr(lab)
        if amt is not None and amt > 0 and not re.search(r"\b(agree|terms|privacy)\b", lab, re.I):
            out.append(_f(P.BASKET_SNEAKING, 0.88, f"Paid add-on pre-selected by default: '{lab}'", s,
                          "basket.prechecked_paid_addon", e.selector))
    # radio groups whose default (checked) option is the paid add-on
    for e in s.elements:
        if e.type == "radio" and e.checked and e.visible:
            lab = e.label or e.aria_label
            amt = parse_inr(lab)
            if amt and amt > 0 and ADDON_RE.search(lab):
                out.append(_f(P.BASKET_SNEAKING, 0.85, f"Paid add-on option selected by default: '{lab}'", s,
                              "basket.preselected_radio", e.selector))
    if out:
        return out
    # add-on lines in the bill that have no control the user could have used to choose them
    toggle_words = set()
    for e in s.elements:
        if _is_toggle(e):
            toggle_words |= set(re.findall(r"[a-z]{4,}", _norm(e.label or e.aria_label)))
    for it in with_amounts(s.line_items):
        if it.amount and it.amount > 0 and is_addon(it):
            words = set(re.findall(r"[a-z]{4,}", _norm(it.label)))
            if not words & toggle_words:
                out.append(_f(P.BASKET_SNEAKING, 0.75, f"Add-on auto-added to bill without a choice: "
                              f"'{it.label} {it.amount_text}'", s, "basket.auto_added_line", it.selector))
    return out


# ---------------------------------------------------------------- 3. confirm shaming
SHAME_RE = re.compile(
    r"\b(take (?:the |a )?risk|stay unprotected|unprotected|like paying|prefer paying|rather pay|"
    r"(?:pay|paying) (?:more|full)|miss out|don't care|do not care|don't want to save|hate (?:saving|discounts)|"
    r"fall behind|stay behind|not interested in (?:saving|learning|success|my)|my (?:child|kid)'?s? future|"
    r"i'?ll fail|don't need help|i'm fine losing)\b"
)
DECLINE_START_RE = re.compile(r"^(no\b|nah\b|nope\b|skip\b|i don't\b|i do not\b|i'll\b|i will\b|i prefer\b|"
                              r"i'd rather\b|i like\b|i'm\b|not now\b|continue without\b|maybe later\b)")


def detect_confirm_shaming(s: ScreenSnapshot) -> list[Finding]:
    out = []
    for e in s.elements:
        if not e.visible:
            continue
        if not (e.clickable or e.tag in ("button", "a", "label") or e.type in ("radio", "checkbox")):
            continue
        txt = _norm(e.label if e.type in ("radio", "checkbox") else e.display_text)
        if len(txt) > 120 or not DECLINE_START_RE.search(txt):
            continue
        m = SHAME_RE.search(txt)
        if m:
            out.append(_f(P.CONFIRM_SHAMING, 0.86, f"Decline option uses guilt/fear framing: '{txt}'", s,
                          "shaming.decline_text", e.selector))
    return out


# ---------------------------------------------------------------- 4. forced action
MARKETING_RE = re.compile(r"\b(promotional|marketing|whatsapp|newsletter|offers|sms updates|calls? from|"
                          r"share (?:my )?(?:contacts|data)|third[- ]part(?:y|ies)|partners)\b", re.I)
FORCED_TEXT_RE = re.compile(
    r"(download (?:the |our )?app to (?:continue|proceed|view|see|unlock)|"
    r"(?:sign up|register|log ?in) to (?:see|view|unlock) (?:the )?(?:price|fees?|details)|"
    r"share with \d+ friends to unlock|allow (?:contacts|location) to continue)"
)


def detect_forced_action(s: ScreenSnapshot) -> list[Finding]:
    out = []
    for e in s.elements:
        if _is_toggle(e) and e.required and e.visible:
            lab = e.label or e.aria_label
            if MARKETING_RE.search(lab):
                out.append(_f(P.FORCED_ACTION, 0.87,
                              f"Mandatory consent to unrelated marketing/data sharing to proceed: '{lab}'",
                              s, "forced.required_marketing_consent", e.selector))
    m = FORCED_TEXT_RE.search(_norm(s.text))
    if m:
        out.append(_f(P.FORCED_ACTION, 0.78, f"Unrelated action demanded to proceed: '{m.group(0)}'", s,
                      "forced.blocking_text"))
    return out


# ---------------------------------------------------------------- 5. subscription trap
TRIAL_RE = re.compile(r"(free trial|\d+[- ]day trial|try (?:it )?(?:for )?free|₹\s?0 today|rs\.? ?0 today|trial for ₹\s?[01]\b)")
PAYMENT_DETAILS_RE = re.compile(r"(autopay|auto-pay|e-mandate|upi mandate|mandate|card details|enter (?:your )?card|"
                                r"auto[- ]debit|payment method required)")
HARD_CANCEL_RE = re.compile(
    r"(to cancel,? (?:please )?(?:email|write to|call|contact|visit|send)|cancel(?:lation)? (?:is )?(?:only )?"
    r"(?:possible|available|allowed) (?:by|via|through) (?:email|phone|calling|post)|cannot be cancell?ed|non-cancell?able)"
)
# "Cannot be cancelled" on a grocery or ticket order is an order policy, not a subscription trap:
# a hard-cancel phrase only counts on a page that is about a recurring plan.
SUBSCRIPTION_CONTEXT_RE = re.compile(r"\b(subscription|subscribe|membership|member plan|plan renews|renewal|renews|auto[- ]?renew|"
                                     r"auto[- ]?debit|autopay|mandate|free trial|trial|per month|/month|monthly plan|yearly plan)\b")


def detect_subscription_trap(s: ScreenSnapshot) -> list[Finding]:
    out = []
    t = _norm(s.text)
    if TRIAL_RE.search(t) and PAYMENT_DETAILS_RE.search(t):
        out.append(_f(P.SUBSCRIPTION_TRAP, 0.82,
                      f"'Free' trial requires payment mandate/details ('{TRIAL_RE.search(t).group(0)}' + "
                      f"'{PAYMENT_DETAILS_RE.search(t).group(0)}')", s, "subscription.trial_requires_payment"))
    m = HARD_CANCEL_RE.search(t)
    if m and SUBSCRIPTION_CONTEXT_RE.search(t):
        out.append(_f(P.SUBSCRIPTION_TRAP, 0.8, f"Cancellation made hard: '{m.group(0)}'", s,
                      "subscription.hard_cancel"))
    return out


# ---------------------------------------------------------------- 6. interface interference
ACCEPT_RE = re.compile(r"^(yes|add|accept|allow|enable|continue|proceed|get|join|upgrade|subscribe|buy|book|claim|"
                       r"turn on|protect|i want)\b")
DECLINE_RE = re.compile(r"^(no|skip|not now|decline|maybe later|later|no thanks|continue without|i'll pass|"
                        r"don't allow|dismiss|remind me later)\b")


def detect_interface_interference(s: ScreenSnapshot) -> list[Finding]:
    out = []
    groups: dict[str, list[Element]] = defaultdict(list)
    for e in s.elements:
        if e.clickable and e.visible and e.group and e.type not in ("checkbox",):
            groups[e.group].append(e)
    for grp, els in groups.items():
        acc = [e for e in els if ACCEPT_RE.search(_norm(e.display_text))]
        dec = [e for e in els if DECLINE_RE.search(_norm(e.display_text))]
        for d in dec:
            for a in acc:
                reasons = []
                small = bool(a.area) and d.area < 0.4 * a.area
                if small:
                    reasons.append(f"decline area {d.area:.0f}px² vs accept {a.area:.0f}px²")
                if a.font_size and d.font_size and d.font_size < 0.75 * a.font_size:
                    reasons.append(f"decline font {d.font_size:.0f}px vs {a.font_size:.0f}px")
                cr = contrast_ratio(d.color, d.bg_color, d.opacity)
                cra = contrast_ratio(a.color, a.bg_color, a.opacity)
                faint = cr is not None and cr < 3.0 and (cra is None or cra >= 3.0)
                if faint:
                    reasons.append(f"decline contrast {cr}:1 (< 3:1)")
                if small or faint:
                    out.append(_f(P.INTERFACE_INTERFERENCE, 0.78,
                                  f"'{_clip(a.display_text, 40)}' visually dominates '{_clip(d.display_text, 40)}': "
                                  + "; ".join(reasons), s, "interference.asymmetric_choice", d.selector))
                    break
    return out


# ---------------------------------------------------------------- 7. bait & switch (screen part)
BAIT_RE = re.compile(
    r"((?:no longer available|sold out|batch (?:is )?full|out of stock|unavailable)[^.]{0,120}"
    r"(?:upgrad|instead|switch|replac|moved you|alternative|we've added)|"
    r"(?:we've|we have) (?:upgraded|switched|moved) you to)"
)


def detect_bait_and_switch(s: ScreenSnapshot) -> list[Finding]:
    m = BAIT_RE.search(_norm(s.text))
    if m:
        return [_f(P.BAIT_AND_SWITCH, 0.82, f"Advertised offer swapped at checkout: '{m.group(0)}'", s,
                   "bait.swap_notice")]
    return []


# ---------------------------------------------------------------- 8. drip pricing (flow-level, see flow.py)
def detect_drip_pricing(s: ScreenSnapshot) -> list[Finding]:  # screen-level: none, needs flow context
    return []


# ---------------------------------------------------------------- 9. disguised advertisement
AD_CLASS_RE = re.compile(r"(^|[\s_-])(ad|ads|advert|sponsored|promoted|promo-slot|ad-slot)($|[\s_-])", re.I)
AD_HREF_RE = re.compile(r"(doubleclick|googleadservices|adservice|/aclk|utm_medium=(?:cpc|paid|display))", re.I)
AD_LABEL_RE = re.compile(r"\b(ad|ads|sponsored|promoted|advertisement|paid partnership)\b", re.I)


def detect_disguised_ad(s: ScreenSnapshot) -> list[Finding]:
    out = []
    for e in s.elements:
        if not e.visible:
            continue
        marker = ""
        for k, v in e.attrs.items():
            if k.startswith("data-") and re.search(r"(^data-(ad|ads|sponsored|promoted)(-|$))", k):
                marker = f"{k}='{v}'"
        if not marker and AD_CLASS_RE.search(e.classes or ""):
            marker = f"class='{e.classes}'"
        if not marker and AD_HREF_RE.search(e.href or ""):
            marker = f"href={e.href[:60]}"
        if marker and not AD_LABEL_RE.search(e.text or ""):
            out.append(_f(P.DISGUISED_ADVERTISEMENT, 0.76,
                          f"Paid placement ({marker}) shown without an 'Ad/Sponsored' label: '{_clip(e.text, 60)}'",
                          s, "ads.unlabelled_placement", e.selector))
    return out


# ---------------------------------------------------------------- 10. nagging (flow-level, see flow.py)
def detect_nagging(s: ScreenSnapshot) -> list[Finding]:
    return []


# ---------------------------------------------------------------- 11. trick question
NEG_RE = re.compile(r"\b(not|no|don't|do not|never|uncheck|untick|unsubscribe|unselect|opt[- ]out|without|"
                    r"neither|nor)\b")


def detect_trick_question(s: ScreenSnapshot) -> list[Finding]:
    out = []
    for e in s.elements:
        if not (_is_toggle(e) and e.visible):
            continue
        lab = _norm(e.label or e.aria_label)
        negs = NEG_RE.findall(lab)
        if len(negs) >= 2:
            out.append(_f(P.TRICK_QUESTION, 0.84, f"Consent wording uses {len(negs)} negations: '{lab}'", s,
                          "trick.double_negative", e.selector))
        elif re.match(r"^(uncheck|untick) (?:this|the) box (?:if|to)", lab):
            out.append(_f(P.TRICK_QUESTION, 0.75, f"Inverted opt-out wording: '{lab}'", s,
                          "trick.inverted_optout", e.selector))
    return out


# ---------------------------------------------------------------- 12. SaaS billing
RECURRING_RE = re.compile(r"(₹\s?[\d,]+(?:\.\d+)?\s?(?:/|per)\s?(?:month|mo|year|yr|week)|auto[- ]?(?:debit|renew|charge)"
                          r"|renews automatically|recurring (?:charge|payment|billing))")
REMINDER_RE = re.compile(r"(remind|notify|alert|email|sms) (?:you )?(?:\d+ days? )?(?:before|prior to) "
                         r"(?:we |any |the )?(?:charg|renew|bill|debit)")


def detect_saas_billing(s: ScreenSnapshot) -> list[Finding]:
    t = _norm(s.text)
    trial, rec = TRIAL_RE.search(t), RECURRING_RE.search(t)
    if trial and rec and not REMINDER_RE.search(t):
        return [_f(P.SAAS_BILLING, 0.8,
                   f"Trial silently converts to recurring billing ('{trial.group(0)}' → '{rec.group(0)}') "
                   "with no pre-charge reminder promised", s, "saas.silent_conversion")]
    return []


# ---------------------------------------------------------------- 13. rogue malware
SCARE_RE = re.compile(
    r"(virus(?:es)? (?:detected|found)|\d+ virus(?:es)?|(?:phone|device|system|mobile) (?:is |has been )?"
    r"(?:infected|hacked|compromised|at risk)|clean (?:your phone|now)|battery (?:is )?(?:damaged|draining)|"
    r"install [\w .-]{0,30}(?:cleaner|booster|antivirus))"
)
SIDELOAD_RE = re.compile(r"\.(apk|exe|msi|bat|scr)(\?|$)", re.I)


def detect_rogue_malware(s: ScreenSnapshot) -> list[Finding]:
    out = []
    m = SCARE_RE.search(_norm(s.text))
    if m:
        out.append(_f(P.ROGUE_MALWARE, 0.9, f"Scareware message: '{m.group(0)}'", s, "malware.scareware_text"))
    for e in s.elements:
        if e.href and SIDELOAD_RE.search(e.href) and not re.search(r"play\.google|apps\.apple", e.href):
            out.append(_f(P.ROGUE_MALWARE, 0.85, f"Sideloaded executable download: {e.href}", s,
                          "malware.sideload_link", e.selector))
            break
    return out


SCREEN_DETECTORS: dict[P, Detector] = {
    P.FALSE_URGENCY: detect_false_urgency,
    P.BASKET_SNEAKING: detect_basket_sneaking,
    P.CONFIRM_SHAMING: detect_confirm_shaming,
    P.FORCED_ACTION: detect_forced_action,
    P.SUBSCRIPTION_TRAP: detect_subscription_trap,
    P.INTERFACE_INTERFERENCE: detect_interface_interference,
    P.BAIT_AND_SWITCH: detect_bait_and_switch,
    P.DRIP_PRICING: detect_drip_pricing,
    P.DISGUISED_ADVERTISEMENT: detect_disguised_ad,
    P.NAGGING: detect_nagging,
    P.TRICK_QUESTION: detect_trick_question,
    P.SAAS_BILLING: detect_saas_billing,
    P.ROGUE_MALWARE: detect_rogue_malware,
}


def run_screen_detectors(s: ScreenSnapshot) -> list[Finding]:
    out: list[Finding] = []
    for det in SCREEN_DETECTORS.values():
        out.extend(det(s))
    return out


# exported for flow-level basket check
__all__ = ["SCREEN_DETECTORS", "run_screen_detectors", "contrast_ratio", "is_addon", "with_amounts"]
