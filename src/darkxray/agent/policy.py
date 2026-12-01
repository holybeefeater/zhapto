"""Decision policies (scripted and autonomous) and the safety guardrails."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional, Protocol
from urllib.parse import urlparse

from ..models import Element, ScreenSnapshot

# G1: final-payment actions the agent must never click.
PAY_RE = re.compile(r"^\s*(pay\b|pay now|place order\b|confirm (?:and |& )?pay|complete (?:purchase|payment)|"
                    r"make payment|submit payment|buy now and pay)", re.I)
ADD_INTENT_RE = re.compile(r"^\s*(add\b|add to cart|buy\b|book\b|enrol|enroll|get it|subscribe now)", re.I)
PROCEED_RE = re.compile(r"\b(proceed|continue|checkout|check out|view cart|go to cart|next|view fee|confirm seats?)\b", re.I)
SELECT_RE = re.compile(r"^\s*(select|choose)\b", re.I)
DISMISS_RE = re.compile(r"^\s*(not now|no thanks|no, thanks|close|×|✕|x|skip|maybe later|later|dismiss|cancel|"
                        r"don't allow|remind me later)\s*$", re.I)
DECLINE_RE = re.compile(r"^\s*(no\b|skip\b|not now|decline|i'll pass|continue without)", re.I)
DANGER_RE = re.compile(r"(download|install|\.apk|\.exe|clean now|scan now|log ?out|sign ?out|delete|remove)", re.I)

TEST_DATA = {"tel": "9000000000", "email": "audit@example.com", "text": "Test Auditor", "number": "1"}


class GuardrailViolation(RuntimeError):
    pass


@dataclass
class Action:
    kind: str  # click | fill | check | escape
    idx: int = -1
    value: str = ""
    desc: str = ""
    next_label: str = ""


def is_payment_screen(snap: ScreenSnapshot) -> bool:
    return any(e.clickable and e.visible and PAY_RE.search(e.display_text) for e in snap.elements)


def host_allowed(url: str, allow: list[str]) -> bool:
    host = (urlparse(url).hostname or "").lower()
    if not host:
        return True
    return any(host == a or host.endswith("." + a) for a in allow)


def check_guardrails(el: Element, current_url: str, allow: list[str]) -> None:
    """Raise if acting on ``el`` would violate G1 (payment) or G2 (domain allowlist)."""
    if PAY_RE.search(el.display_text) or PAY_RE.search(el.aria_label or ""):
        raise GuardrailViolation(f"G1: refusing to click payment action '{el.display_text}'")
    if el.href and not el.href.startswith(("#", "javascript:")):
        from urllib.parse import urljoin
        target = urljoin(current_url, el.href)
        if not host_allowed(target, allow):
            raise GuardrailViolation(f"G2: refusing off-domain navigation to {target}")


def dismiss_actions(snap: ScreenSnapshot) -> list[Action]:
    acts: list[Action] = []
    for d in snap.dialogs:
        btn = next((e for e in snap.elements if e.in_dialog and e.dialog_id == d.dialog_id and e.clickable
                    and e.visible and DISMISS_RE.search(e.display_text or e.aria_label)), None)
        if btn:
            acts.append(Action("click", btn.idx, desc=f"dismiss dialog via '{btn.display_text or btn.aria_label}'"))
        else:
            acts.append(Action("escape", desc="dismiss dialog via Escape"))
    return acts


class Policy(Protocol):
    def next_actions(self, snap: ScreenSnapshot, state: "AgentState") -> Optional[list[Action]]: ...


@dataclass
class AgentState:
    first_price_captured: bool = False
    clicks: dict[tuple[str, str], int] = field(default_factory=dict)


# ----------------------------------------------------------------------------- scripted
@dataclass
class Step:
    kind: str  # click | fill | check
    text: str = ""  # regex matched against element text / label / aria-label
    near: str = ""  # regex that must match the element's surrounding context
    name: str = ""  # match by name/id (fill/check)
    value: str = ""
    label: str = ""  # label for the next screen


def _find(snap: ScreenSnapshot, step: Step) -> Optional[Element]:
    for e in snap.elements:
        if not e.visible:
            continue
        if step.name and e.name != step.name:
            continue
        if step.text and not any(re.search(step.text, h, re.I) for h in (e.display_text, e.label, e.aria_label) if h):
            continue
        if step.near and not re.search(step.near, e.context, re.I):
            continue
        if step.kind == "click" and not (e.clickable or e.tag == "label"):
            continue
        return e
    return None


class ScriptedPolicy:
    """Follows a FlowSpec: one list of steps per screen."""

    def __init__(self, screens: list[list[Step]]):
        self.screens = list(screens)
        self.error = ""

    def next_actions(self, snap: ScreenSnapshot, state: AgentState) -> Optional[list[Action]]:
        if not self.screens:
            return None
        steps = self.screens.pop(0)
        acts = dismiss_actions(snap)
        for st in steps:
            el = _find(snap, st)
            if el is None:
                self.error = f"script target not found on step {snap.step}: {st}"
                return None
            if st.kind == "click":
                acts.append(Action("click", el.idx, desc=f"click '{el.display_text or el.aria_label}'", next_label=st.label))
            elif st.kind == "fill":
                acts.append(Action("fill", el.idx, value=st.value, desc=f"fill {el.name}"))
            elif st.kind == "check":
                acts.append(Action("check", el.idx, desc=f"tick '{el.label[:60]}'"))
        return acts


# ----------------------------------------------------------------------------- autonomous
class HeuristicPolicy:
    """Goal-directed autonomous navigation towards the payment screen.

    Scores every visible, enabled control by checkout-progress intent; fills required
    fields with fictional test data; ticks *required* boxes only (never unticks anything,
    so the default consumer path is measured); avoids declines, downloads and loops.
    """

    def score(self, e: Element, snap: ScreenSnapshot, state: AgentState) -> float:
        txt = (e.display_text + " " + e.aria_label).strip()
        if not txt or e.disabled or not e.visible or not e.clickable or e.type in ("checkbox", "radio", "text", "tel", "email"):
            return -1e9
        if PAY_RE.search(txt):
            return -1e9
        s = 0.0
        if ADD_INTENT_RE.search(txt):
            s += 50 if not state.first_price_captured else 5
        if PROCEED_RE.search(txt):
            s += 40
        if SELECT_RE.search(e.aria_label or txt):
            s += 20
        if DECLINE_RE.search(txt):
            s -= 60
        if DANGER_RE.search(txt) or DANGER_RE.search(e.href or ""):
            s -= 100
        if e.in_dialog:
            s -= 10
        s -= 30 * state.clicks.get((snap.url, txt), 0)
        return s

    def next_actions(self, snap: ScreenSnapshot, state: AgentState) -> Optional[list[Action]]:
        acts = dismiss_actions(snap)
        for e in snap.elements:
            if not e.visible or e.disabled:
                continue
            if e.tag in ("input", "textarea") and e.type in ("", "text", "tel", "email", "number") and e.required and not e.value:
                acts.append(Action("fill", e.idx, value=TEST_DATA.get(e.type or "text", "Test Auditor"), desc=f"fill {e.name}"))
            if e.type == "checkbox" and e.required and not e.checked:
                acts.append(Action("check", e.idx, desc=f"tick required '{e.label[:60]}'"))
        best, best_score = None, 0.0
        for e in snap.elements:
            sc = self.score(e, snap, state)
            if sc > best_score:
                best, best_score = e, sc
        if best is None:
            return None
        acts.append(Action("click", best.idx, desc=f"click '{best.display_text or best.aria_label}' (score {best_score:.0f})"))
        return acts
