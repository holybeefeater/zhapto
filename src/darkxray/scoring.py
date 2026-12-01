"""Score (0-100), letter grade and certificate verdict."""
from __future__ import annotations

from .models import DripResult, Finding
from .taxonomy import PATTERNS

GRADE_BANDS = [(90, "A"), (75, "B"), (60, "C"), (40, "D"), (0, "F")]
REVIEW_FACTOR = 0.25
DRIP_PENALTY_CAP = 15.0


def grade_for(score: float) -> str:
    for floor, g in GRADE_BANDS:
        if score >= floor:
            return g
    return "F"  # pragma: no cover - unreachable (score is clamped to >= 0)


def score_findings(findings: list[Finding], drip: DripResult) -> float:
    """100 − Σ(weight × max confidence per pattern; review-only patterns at 25%) − min(15, undisclosed-fee %)."""
    per_pattern: dict = {}
    for f in findings:
        conf, confirmed = per_pattern.get(f.pattern, (0.0, False))
        per_pattern[f.pattern] = (max(conf, f.confidence), confirmed or f.confirmed)
    penalty = 0.0
    for pid, (conf, confirmed) in per_pattern.items():
        penalty += PATTERNS[pid].weight * conf * (1.0 if confirmed else REVIEW_FACTOR)
    penalty += min(DRIP_PENALTY_CAP, drip.undisclosed_pct)
    return round(max(0.0, 100.0 - penalty), 1)


def verdict_for(findings: list[Finding]) -> str:
    if any(f.confirmed for f in findings):
        return "FAIL"
    if findings:
        return "CONDITIONAL"
    return "PASS"
