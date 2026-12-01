import json
from types import SimpleNamespace

import pytest

from darkxray.classifier import HybridClassifier, dedupe, merge
from darkxray.llm import (DEFAULT_MODEL, FINDINGS_SCHEMA, ClaudeVisionLLM, MockLLM, NullLLM, make_llm,
                          parse_llm_payload)
from darkxray.models import Finding, FlowRun
from darkxray.taxonomy import PatternId as P

from .conftest import CB, S


def F(pattern, conf, step=0, source="rule", rule="r"):
    return Finding(pattern=pattern, confidence=conf, evidence="e", step=step, source=source, rule=rule,
                   needs_review=source == "llm" or conf < 0.7)


def test_merge_agreement_boosts_confidence():
    out = merge([F(P.DRIP_PRICING, 0.65)], [F(P.DRIP_PRICING, 0.6, source="llm")])
    assert len(out) == 1 and out[0].source == "rule+llm" and out[0].confidence == 0.75 and out[0].confirmed


def test_merge_rule_only_unchanged_and_llm_only_needs_review():
    out = merge([F(P.NAGGING, 0.8)], [F(P.TRICK_QUESTION, 0.95, source="llm")])
    by = {f.pattern: f for f in out}
    assert by[P.NAGGING].source == "rule" and by[P.NAGGING].confidence == 0.8
    assert by[P.TRICK_QUESTION].needs_review and not by[P.TRICK_QUESTION].confirmed


def test_merge_caps_at_one():
    assert merge([F(P.NAGGING, 0.95)], [F(P.NAGGING, 0.99, source="llm")])[0].confidence == 1.0


def test_dedupe_keeps_most_confident():
    out = dedupe([F(P.NAGGING, 0.5), F(P.NAGGING, 0.9), F(P.DRIP_PRICING, 0.9, step=None)])
    assert [f.confidence for f in out] == [0.9, 0.9] and out[-1].step is None


def test_parse_llm_payload_variants():
    good = {"findings": [{"pattern": "nagging", "confidence": 1.7, "evidence": "x" * 500},
                         {"pattern": "not_a_pattern", "confidence": 0.5, "evidence": ""},
                         {"confidence": 0.3}]}
    out = parse_llm_payload(json.dumps(good), step=4)
    assert len(out) == 1 and out[0].confidence == 1.0 and len(out[0].evidence) == 300 and out[0].step == 4
    assert out[0].source == "llm" and out[0].needs_review
    assert parse_llm_payload("not json", 0) == []
    assert parse_llm_payload({"findings": "nope"}, 0) == []
    assert parse_llm_payload([1, 2], 0) == []


def test_mock_and_null_llm():
    m = MockLLM({2: [("drip_pricing", 0.6, "fee")]})
    assert m.classify(S(step=2), None)[0].pattern == P.DRIP_PRICING and m.calls == [2]
    assert m.classify(S(step=0), None) == []
    assert NullLLM().classify(S(), None) == []
    assert isinstance(make_llm("none"), NullLLM) and isinstance(make_llm("mock"), MockLLM)
    with pytest.raises(ValueError):
        make_llm("gpt")


class FakeClient:
    def __init__(self, response=None, exc=None):
        self.kwargs = None
        self.response, self.exc = response, exc
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    def _create(self, **kwargs):
        self.kwargs = kwargs
        if self.exc:
            raise self.exc
        return self.response


def _resp(text, stop="end_turn"):
    return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="thinking"), SimpleNamespace(type="text", text=text)])


def test_claude_request_shape():
    client = FakeClient(_resp('{"findings":[{"pattern":"confirm_shaming","confidence":0.8,"evidence":"No, I will take risk"}]}'))
    llm = ClaudeVisionLLM(client=client)
    snap = S("No, I will take risk", elements=[CB(1, "Add pass ₹29", checked=True)], step=3)
    out = llm.classify(snap, b"\x89PNGfake")
    kw = client.kwargs
    assert kw["model"] == DEFAULT_MODEL == "claude-opus-5-5"
    assert kw["output_config"]["format"] == {"type": "json_schema", "schema": FINDINGS_SCHEMA}
    assert kw["fallbacks"] == "default" and "server-side-fallback-2026-07-01" in kw["betas"]
    content = kw["messages"][0]["content"]
    assert content[0]["type"] == "image" and content[0]["source"]["media_type"] == "image/png"
    assert "Add pass ₹29" in content[1]["text"] and "13 dark patterns" in kw["system"]
    assert out[0].pattern == P.CONFIRM_SHAMING and out[0].step == 3


def test_claude_without_screenshot_and_failures_degrade_gracefully():
    llm = ClaudeVisionLLM(client=FakeClient(_resp('{"findings": []}')))
    assert llm.build_request(S(), None)["messages"][0]["content"][0]["type"] == "text"
    assert ClaudeVisionLLM(client=FakeClient(exc=RuntimeError("network"))).classify(S(), None) == []
    assert ClaudeVisionLLM(client=FakeClient(_resp("", stop="refusal"))).classify(S(), None) == []
    assert ClaudeVisionLLM(client=FakeClient(_resp("garbage"))).classify(S(), None) == []


def test_hybrid_classifier_reads_screenshot_for_llm(tmp_path):
    (tmp_path / "screens").mkdir()
    (tmp_path / "screens" / "00.png").write_bytes(b"png")
    seen = {}

    class Spy(MockLLM):
        def classify(self, snap, png):
            seen[snap.step] = png
            return super().classify(snap, png)

    run = FlowRun(target="t", start_url="http://x", screens=[S("Only 2 left", step=0, screenshot="screens/00.png")])
    findings, drip = HybridClassifier(Spy({0: [("false_urgency", 0.7, "timer")]}), tmp_path).classify(run)
    assert seen[0] == b"png"
    assert findings[0].source == "rule+llm" and findings[0].confidence == 0.8 and drip.delta_abs is None
