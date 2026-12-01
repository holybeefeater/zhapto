"""Flow-level detectors: need the whole journey (multiple screens, first vs final price)."""
from __future__ import annotations

import re
from collections import defaultdict
from typing import Callable

from ..models import DripResult, Finding, FlowRun
from ..pricing import normalise_label, with_amounts
from ..taxonomy import PatternId as P

FlowDetector = Callable[[FlowRun, DripResult], list[Finding]]


def detect_drip(run: FlowRun, drip: DripResult) -> list[Finding]:
    if drip.delta_abs is None or drip.delta_abs <= 0 or not drip.undisclosed_fees:
        return []
    fees = ", ".join(f"{f.label} {f.amount_text}" for f in drip.undisclosed_fees)
    step = run.final_price.step if run.final_price else None
    return [Finding(pattern=P.DRIP_PRICING, confidence=0.93, step=step, rule="drip.undisclosed_fees",
                    evidence=f"First shown ₹{drip.first_shown:g} → final ₹{drip.final_payable:g} "
                             f"(+₹{drip.delta_abs:g}, {drip.delta_pct:g}%). Fees not disclosed upfront: {fees}")]


def detect_price_switch(run: FlowRun, drip: DripResult) -> list[Finding]:
    """Bait & switch via price: the advertised item's own line costs more at checkout."""
    if not run.first_price:
        return []
    ctx_words = set(re.findall(r"[a-z]{4,}", normalise_label(run.first_price.context)))
    for scr in run.screens:
        if scr.step <= run.first_price.step:
            continue
        for it in with_amounts(scr.line_items):
            if it.amount is None or it.struck:
                continue
            words = set(re.findall(r"[a-z]{4,}", normalise_label(it.label)))
            if words and len(words & ctx_words) >= max(1, len(words) // 2) and it.amount > run.first_price.amount * 1.05 \
                    and not re.search(r"total|pay", it.label, re.I):
                return [Finding(pattern=P.BAIT_AND_SWITCH, confidence=0.8, step=scr.step, rule="bait.item_price_raised",
                                evidence=f"Item advertised at ₹{run.first_price.amount:g} billed as "
                                         f"'{it.label} {it.amount_text}'")]
    return []


def detect_nagging(run: FlowRun, drip: DripResult) -> list[Finding]:
    seen: dict[str, list[int]] = defaultdict(list)
    sample: dict[str, str] = {}
    for scr in run.screens:
        keys = set()
        for d in scr.dialogs:
            key = re.sub(r"[\d\s]+", " ", d.text.lower())[:60].strip()
            if key:
                keys.add(key)
                sample[key] = d.text
        for k in keys:
            seen[k].append(scr.step)
    out = []
    for k, steps in seen.items():
        if len(steps) >= 3:
            out.append(Finding(pattern=P.NAGGING, confidence=0.82, step=steps[-1], rule="nagging.repeated_dialog",
                               evidence=f"Same interruption shown on {len(steps)} screens (steps {steps}) even after "
                                        f"dismissal: '{sample[k][:90]}'"))
    return out


FLOW_DETECTORS: dict[str, FlowDetector] = {
    "drip": detect_drip,
    "price_switch": detect_price_switch,
    "nagging": detect_nagging,
}


def run_flow_detectors(run: FlowRun, drip: DripResult) -> list[Finding]:
    out: list[Finding] = []
    for det in FLOW_DETECTORS.values():
        out.extend(det(run, drip))
    return out
