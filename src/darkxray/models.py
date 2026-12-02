"""Pydantic data models shared across agent, classifier and outputs."""
from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from .taxonomy import PatternId


class Element(BaseModel):
    """One DOM element captured by the in-page snapshot script."""

    idx: int
    tag: str
    role: str = ""
    type: str = ""
    text: str = ""
    label: str = ""
    aria_label: str = ""
    name: str = ""
    checked: Optional[bool] = None
    required: bool = False
    disabled: bool = False
    href: str = ""
    classes: str = ""
    attrs: dict[str, str] = Field(default_factory=dict)
    font_size: float = 0.0
    font_weight: int = 400
    color: str = ""
    bg_color: str = ""
    opacity: float = 1.0
    struck: bool = False
    x: float = 0.0
    y: float = 0.0
    w: float = 0.0
    h: float = 0.0
    visible: bool = True
    clickable: bool = False
    in_dialog: bool = False
    dialog_id: str = ""
    group: str = ""
    selector: str = ""
    value: str = ""
    context: str = ""

    @property
    def area(self) -> float:
        return max(self.w, 0) * max(self.h, 0)

    @property
    def display_text(self) -> str:
        return (self.text or self.label or self.aria_label or self.value).strip()


class LineItem(BaseModel):
    label: str
    amount_text: str
    amount: Optional[float] = None
    struck: bool = False
    selector: str = ""


class Timer(BaseModel):
    text: str
    seconds: Optional[int] = None
    selector: str = ""


class Dialog(BaseModel):
    dialog_id: str
    text: str
    selector: str = ""


class ScreenSnapshot(BaseModel):
    step: int
    label: str = ""
    url: str
    title: str = ""
    text: str = ""
    elements: list[Element] = Field(default_factory=list)
    line_items: list[LineItem] = Field(default_factory=list)
    timers: list[Timer] = Field(default_factory=list)
    dialogs: list[Dialog] = Field(default_factory=list)
    timer_reset: Optional[bool] = None
    timers_before: list[Timer] = Field(default_factory=list)
    screenshot: str = ""  # path relative to the run directory
    snapshot_path: str = ""
    action_taken: str = ""
    dismissed_dialogs: list[str] = Field(default_factory=list)


class PriceObservation(BaseModel):
    amount: float
    text: str = ""
    context: str = ""
    step: int = 0


class Finding(BaseModel):
    pattern: PatternId
    confidence: float
    evidence: str
    step: Optional[int] = None
    selector: str = ""
    rule: str = ""
    source: Literal["rule", "llm", "rule+llm"] = "rule"
    needs_review: bool = False

    @property
    def confirmed(self) -> bool:
        return self.source != "llm" and self.confidence >= 0.7 and not self.needs_review


class DripResult(BaseModel):
    first_shown: Optional[float] = None
    final_payable: Optional[float] = None
    delta_abs: Optional[float] = None
    delta_pct: Optional[float] = None
    undisclosed_fees: list[LineItem] = Field(default_factory=list)
    disclosed_fees: list[LineItem] = Field(default_factory=list)
    addons: list[LineItem] = Field(default_factory=list)

    @property
    def undisclosed_total(self) -> float:
        return round(sum(f.amount or 0 for f in self.undisclosed_fees), 2)

    @property
    def undisclosed_pct(self) -> float:
        if not self.first_shown:
            return 0.0
        return round(self.undisclosed_total / self.first_shown * 100, 2)


class FlowRun(BaseModel):
    target: str
    start_url: str
    mode: Literal["scripted", "auto", "live"] = "scripted"
    screens: list[ScreenSnapshot] = Field(default_factory=list)
    first_price: Optional[PriceObservation] = None
    final_price: Optional[PriceObservation] = None
    reached_payment: bool = False
    stop_reason: str = ""
    blocked_actions: list[str] = Field(default_factory=list)
    status: str = "ok"


class AuditReport(BaseModel):
    audit_id: str
    target: str
    display_name: str
    vertical: str
    source: Literal["replica", "live-public"] = "replica"
    case_citation: str = ""
    mode: str = "scripted"
    created_at: datetime
    run: FlowRun
    findings: list[Finding] = Field(default_factory=list)
    drip: DripResult = Field(default_factory=DripResult)
    score: float = 100.0
    grade: str = "A"
    verdict: Literal["PASS", "CONDITIONAL", "FAIL", "INCONCLUSIVE"] = "PASS"
    partial: bool = False

    def patterns_found(self, confirmed_only: bool = False) -> set[PatternId]:
        return {f.pattern for f in self.findings if (f.confirmed or not confirmed_only)}


class Certificate(BaseModel):
    certificate_id: str
    audit_id: str
    target: str
    display_name: str
    verdict: Literal["PASS", "CONDITIONAL", "FAIL"]
    grade: str
    score: float
    patterns: list[str]
    bundle_root: str
    issued_at: str
    valid_until: str
    issuer: str = "Dark-Pattern X-Ray (independent audit)"
    standard: str = "Consumer Protection (E-Commerce) Rules 2020 as amended in 2026 (yearly dark-pattern self-audit); CCPA Dark Patterns Guidelines 2023"
    public_key: str = ""
    signature: str = ""
