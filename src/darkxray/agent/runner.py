"""The observe → decide → act → record loop."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any, Optional

from ..models import FlowRun, PriceObservation, ScreenSnapshot
from ..pricing import final_payable, parse_inr
from .browser import BrowserSession
from .policy import (ADD_INTENT_RE, Action, AgentState, GuardrailViolation, Policy, check_guardrails,
                     host_allowed, is_payment_screen)


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (s or "screen").lower()).strip("-")[:40] or "screen"


class AgentRunner:
    def __init__(self, page: Any, run_dir: Path, allow_domains: list[str], max_steps: int = 25,
                 timer_wait_ms: int = 2500, full_page: bool = True):
        self.page = page
        self.session = BrowserSession(page)
        self.run_dir = Path(run_dir)
        self.allow = [a.lower() for a in allow_domains]
        self.max_steps = max_steps  # G3
        self.timer_wait_ms = timer_wait_ms
        self.full_page = full_page
        self.blocked: list[str] = []
        self.page.route("**/*", self._route)

    # G2: abort any top-level navigation outside the allowlist, whatever triggered it.
    def _route(self, route: Any) -> None:
        req = route.request
        if req.is_navigation_request() and req.frame == self.page.main_frame and not host_allowed(req.url, self.allow):
            self.blocked.append(f"G2 blocked navigation to {req.url}")
            route.abort()
            return
        route.continue_()

    # ------------------------------------------------------------------ recording
    def observe(self, step: int, label: str) -> ScreenSnapshot:
        snap = self.session.observe(step, label)
        if snap.timers:
            before = snap.timers
            self.page.wait_for_timeout(self.timer_wait_ms)
            self.session.reload()
            snap = self.session.observe(step, label)
            snap.timers_before = before
            snap.timer_reset = _timers_reset(before, snap.timers)
        name = f"{step:02d}_{_slug(label or snap.title)}"
        snap.screenshot = f"screens/{name}.png"
        snap.snapshot_path = f"snapshots/{name}.json"
        self.session.screenshot(self.run_dir / snap.screenshot, full_page=self.full_page)
        return snap

    def save(self, snap: ScreenSnapshot) -> None:
        p = self.run_dir / snap.snapshot_path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(snap.model_dump_json(indent=1), encoding="utf-8")

    # ------------------------------------------------------------------ acting
    def act(self, a: Action, snap: ScreenSnapshot, state: AgentState, run: FlowRun) -> None:
        if a.kind == "escape":
            self.session.press_escape()
            return
        el = next((e for e in snap.elements if e.idx == a.idx), None)
        if el is None:
            raise GuardrailViolation(f"unknown element idx {a.idx}")
        if a.kind == "fill":
            self.session.fill(a.idx, a.value)
            return
        if a.kind == "check":
            self.session.check(a.idx)
            return
        check_guardrails(el, snap.url, self.allow)
        text = el.display_text or el.aria_label
        if not state.first_price_captured and ADD_INTENT_RE.search(text):
            near = self.session.price_near(a.idx)
            amt = parse_inr(near["text"]) if near else None
            if amt is not None:
                run.first_price = PriceObservation(amount=amt, text=near["text"], context=near["context"], step=snap.step)
                state.first_price_captured = True
        state.clicks[(snap.url, (el.display_text + " " + el.aria_label).strip())] = \
            state.clicks.get((snap.url, (el.display_text + " " + el.aria_label).strip()), 0) + 1
        self.session.click(a.idx)

    # ------------------------------------------------------------------ loop
    def run(self, target: str, start_url: str, policy: Policy, mode: str = "scripted",
            first_label: str = "landing") -> FlowRun:
        run = FlowRun(target=target, start_url=start_url, mode=mode)
        if not host_allowed(start_url, self.allow):
            run.status, run.stop_reason = "error", "G2: start URL outside allowlist"
            return run
        self.page.goto(start_url, wait_until="load")
        state = AgentState()
        label = first_label
        for step in range(self.max_steps):
            snap = self.observe(step, label)
            run.screens.append(snap)
            if is_payment_screen(snap):
                run.reached_payment = True
                run.final_price = final_payable(snap)
                run.stop_reason = "payment screen reached (G1: payment never submitted)"
                self.save(snap)
                break
            actions = policy.next_actions(snap, state)
            if not actions:
                run.stop_reason = getattr(policy, "error", "") or "no further action"
                self.save(snap)
                break
            try:
                for a in actions:
                    if a.desc.startswith("dismiss"):
                        snap.dismissed_dialogs.append(a.desc)
                    self.act(a, snap, state, run)
                snap.action_taken = "; ".join(a.desc for a in actions)
            except GuardrailViolation as exc:
                run.blocked_actions.append(str(exc))
                run.stop_reason = str(exc)
                self.save(snap)
                break
            self.save(snap)
            label = next((a.next_label for a in reversed(actions) if a.next_label), "") or f"step-{step + 1}"
        else:
            run.stop_reason = f"G3: step budget of {self.max_steps} exhausted"
        run.blocked_actions.extend(self.blocked)
        return run


def _timers_reset(before: list, after: list) -> Optional[bool]:
    pairs = [(b.seconds, a.seconds) for b, a in zip(before, after) if b.seconds is not None and a.seconds is not None]
    if not pairs:
        return None
    return any(a >= b for b, a in pairs)


def dump_run(run: FlowRun, run_dir: Path) -> None:
    (Path(run_dir) / "flow_run.json").write_text(json.dumps(run.model_dump(mode="json"), indent=1), encoding="utf-8")
