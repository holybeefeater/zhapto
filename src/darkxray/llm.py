"""Optional LLM vision layer.

Rules are the source of truth for certification. The LLM (Claude) is a second opinion:
it can corroborate rule findings (confidence boost) or propose new ones, which are
always routed to human review (DECEPTICON / arXiv 2603.03881 show 32-71% per-step
accuracy for LLM-only dark-pattern detection).
"""
from __future__ import annotations

import base64
import json
import logging
from typing import Any, Protocol

from .models import Finding, ScreenSnapshot
from .taxonomy import PATTERNS, PatternId

log = logging.getLogger(__name__)

DEFAULT_MODEL = "claude-opus-5-5"

FINDINGS_SCHEMA: dict[str, Any] = {
    "type": "object",
    "properties": {
        "findings": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "pattern": {"type": "string", "enum": [p.value for p in PatternId]},
                    "confidence": {"type": "number"},
                    "evidence": {"type": "string"},
                },
                "required": ["pattern", "confidence", "evidence"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["findings"],
    "additionalProperties": False,
}

SYSTEM_PROMPT = (
    "You audit Indian e-commerce screens for the 13 dark patterns in Annexure 1 of the CCPA Guidelines for "
    "Prevention and Regulation of Dark Patterns, 2023. Report only patterns clearly visible on THIS screen, "
    "quote the on-screen evidence verbatim, and use confidence below 0.5 when unsure. Pattern ids:\n"
    + "\n".join(f"- {p.id.value}: {p.definition}" for p in PATTERNS.values())
)


class LLMClassifier(Protocol):
    name: str

    def classify(self, snap: ScreenSnapshot, screenshot_png: bytes | None) -> list[Finding]: ...


class NullLLM:
    name = "none"

    def classify(self, snap: ScreenSnapshot, screenshot_png: bytes | None) -> list[Finding]:
        return []


class MockLLM:
    """Deterministic stand-in used in tests and demos: returns canned findings per step."""

    name = "mock"

    def __init__(self, canned: dict[int, list[tuple[str, float, str]]] | None = None):
        self.canned = canned or {}
        self.calls: list[int] = []

    def classify(self, snap: ScreenSnapshot, screenshot_png: bytes | None) -> list[Finding]:
        self.calls.append(snap.step)
        return parse_llm_payload({"findings": [
            {"pattern": p, "confidence": c, "evidence": e} for p, c, e in self.canned.get(snap.step, [])
        ]}, snap.step)


def parse_llm_payload(payload: Any, step: int) -> list[Finding]:
    """Validate an LLM JSON payload; anything malformed is dropped, never raised."""
    out: list[Finding] = []
    if isinstance(payload, str):
        try:
            payload = json.loads(payload)
        except json.JSONDecodeError:
            log.warning("LLM returned non-JSON output; ignoring")
            return out
    if not isinstance(payload, dict) or not isinstance(payload.get("findings"), list):
        return out
    for item in payload["findings"]:
        try:
            pid = PatternId(item["pattern"])
            conf = max(0.0, min(1.0, float(item["confidence"])))
            out.append(Finding(pattern=pid, confidence=conf, evidence=str(item.get("evidence", ""))[:300],
                               step=step, source="llm", rule="llm.vision", needs_review=True))
        except (KeyError, ValueError, TypeError):
            continue
    return out


class ClaudeVisionLLM:
    """Claude vision classifier using structured JSON output.

    ``client`` defaults to ``anthropic.Anthropic()`` (reads ANTHROPIC_API_KEY or an `ant auth` profile).
    Server-side refusal fallback is enabled so a policy decline re-runs on a fallback model.
    """

    name = "claude"

    def __init__(self, client: Any = None, model: str = DEFAULT_MODEL, effort: str = "low"):
        if client is None:  # pragma: no cover - requires the optional dependency + credentials
            import anthropic
            client = anthropic.Anthropic()
        self.client = client
        self.model = model
        self.effort = effort

    def build_request(self, snap: ScreenSnapshot, screenshot_png: bytes | None) -> dict[str, Any]:
        content: list[dict[str, Any]] = []
        if screenshot_png:
            content.append({"type": "image", "source": {"type": "base64", "media_type": "image/png",
                                                        "data": base64.standard_b64encode(screenshot_png).decode()}})
        controls = [
            {"text": e.display_text[:80], "tag": e.tag, "type": e.type, "checked": e.checked, "required": e.required}
            for e in snap.elements if e.clickable or e.type in ("checkbox", "radio")
        ][:80]
        content.append({"type": "text", "text": (
            f"Screen {snap.step} ({snap.label}) URL: {snap.url}\n"
            f"Visible text (truncated):\n{snap.text[:6000]}\n\n"
            f"Interactive controls (JSON): {json.dumps(controls, ensure_ascii=False)}\n\n"
            "Return the dark patterns present on this screen."
        )})
        return {
            "model": self.model,
            "max_tokens": 4096,
            "system": SYSTEM_PROMPT,
            "betas": ["server-side-fallback-2026-07-01"],
            "fallbacks": "default",
            "output_config": {"effort": self.effort, "format": {"type": "json_schema", "schema": FINDINGS_SCHEMA}},
            "messages": [{"role": "user", "content": content}],
        }

    def classify(self, snap: ScreenSnapshot, screenshot_png: bytes | None) -> list[Finding]:
        try:
            resp = self.client.beta.messages.create(**self.build_request(snap, screenshot_png))
        except Exception as exc:  # network/API errors must never break an audit
            log.warning("Claude classification failed for step %s: %s", snap.step, exc)
            return []
        if getattr(resp, "stop_reason", None) == "refusal":
            return []
        text = next((b.text for b in resp.content if getattr(b, "type", "") == "text"), "")
        return parse_llm_payload(text, snap.step)


def make_llm(kind: str) -> LLMClassifier:
    if kind == "none":
        return NullLLM()
    if kind == "mock":
        return MockLLM()
    if kind == "claude":  # pragma: no cover - needs credentials
        return ClaudeVisionLLM()
    raise ValueError(f"unknown LLM kind: {kind}")
