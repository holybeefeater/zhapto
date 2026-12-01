"""Rule engine + hybrid merge with the optional LLM layer."""
from __future__ import annotations

from pathlib import Path
from typing import Optional

from .detectors import run_flow_detectors, run_screen_detectors
from .llm import LLMClassifier, NullLLM
from .models import DripResult, Finding, FlowRun
from .pricing import compute_drip


def first_price_screen(run: FlowRun):
    if run.first_price is None:
        return None
    return next((s for s in run.screens if s.step == run.first_price.step), None)


def compute_run_drip(run: FlowRun) -> DripResult:
    first_scr = first_price_screen(run)
    after = [s for s in run.screens if run.first_price is None or s.step > run.first_price.step]
    return compute_drip(run.first_price, run.final_price, first_scr, after)


def dedupe(findings: list[Finding]) -> list[Finding]:
    """One finding per (pattern, step, rule, selector); keep the most confident."""
    best: dict[tuple, Finding] = {}
    for f in findings:
        k = (f.pattern, f.step, f.rule, f.selector)
        if k not in best or f.confidence > best[k].confidence:
            best[k] = f
    return sorted(best.values(), key=lambda f: (f.step if f.step is not None else 999, f.pattern.value))


def merge(rule_findings: list[Finding], llm_findings: list[Finding]) -> list[Finding]:
    """Hybrid merge:
    * rule & LLM agree on (pattern, step)  -> confidence = min(1, max + 0.1), source 'rule+llm'
    * rule only                              -> unchanged
    * LLM only                               -> kept, needs_review=True, never 'confirmed'
    """
    out = [f.model_copy() for f in rule_findings]
    by_key = {(f.pattern, f.step): f for f in out}
    for lf in llm_findings:
        rf = by_key.get((lf.pattern, lf.step))
        if rf is not None:
            rf.confidence = round(min(1.0, max(rf.confidence, lf.confidence) + 0.1), 2)
            rf.source = "rule+llm"
            if rf.confidence >= 0.7:
                rf.needs_review = False
        else:
            out.append(lf.model_copy(update={"source": "llm", "needs_review": True}))
    return out


class HybridClassifier:
    def __init__(self, llm: Optional[LLMClassifier] = None, run_dir: Optional[Path] = None):
        self.llm = llm or NullLLM()
        self.run_dir = run_dir

    def classify(self, run: FlowRun) -> tuple[list[Finding], DripResult]:
        rule: list[Finding] = []
        llm: list[Finding] = []
        for scr in run.screens:
            rule.extend(run_screen_detectors(scr))
            if not isinstance(self.llm, NullLLM):
                png = None
                if self.run_dir and scr.screenshot and (self.run_dir / scr.screenshot).exists():
                    png = (self.run_dir / scr.screenshot).read_bytes()
                llm.extend(self.llm.classify(scr, png))
        drip = compute_run_drip(run)
        rule.extend(run_flow_detectors(run, drip))
        return dedupe(merge(dedupe(rule), llm)), drip
