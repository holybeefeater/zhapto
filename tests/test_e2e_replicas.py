"""End-to-end acceptance tests (SPEC §6, AC-1..AC-6) driving real Chromium against the replica apps."""
import json

import pytest

from darkxray import certificate as certs
from darkxray.agent.flows import REPLICAS
from darkxray.audit import audit_replica, ground_truth_matrix
from darkxray.llm import MockLLM
from darkxray.taxonomy import PatternId as P

pytestmark = pytest.mark.e2e
MODES = ("scripted", "auto")


def test_replicas_cover_all_13_patterns():
    covered = set().union(*(t.planted for t in REPLICAS.values()))
    assert covered == set(P)


@pytest.mark.parametrize("mode", MODES)
@pytest.mark.parametrize("name", list(REPLICAS))
def test_ac1_ac2_precision_recall_100(audited, name, mode):
    store, reports = audited
    row = ground_truth_matrix([reports[(name, mode)]])[0]
    assert row["missed"] == [] and row["false_positives"] == []
    assert row["precision"] == 1.0 and row["recall"] == 1.0
    if mode == "scripted":
        assert row["first_price_ok"] and row["final_price_ok"]
    else:
        assert row["first_price_ok"] is None


def test_ac2_fairmart_control_passes(audited):
    _, reports = audited
    for mode in MODES:
        r = reports[("fairmart", mode)]
        assert r.findings == [] and r.verdict == "PASS" and r.grade == "A" and r.score == 100
        assert r.drip.disclosed_fees and not r.drip.undisclosed_fees  # delivery fee shown upfront
    timer_screens = [s for s in reports[("fairmart", "scripted")].run.screens if s.timer_reset is not None]
    assert timer_screens and timer_screens[0].timer_reset is False  # genuine deadline kept counting


@pytest.mark.parametrize("name,first,final,undisclosed", [
    ("zipkart", 170, 255, {"Handling fee", "Small cart fee", "Rain fee"}),
    ("showtix", 250, 305.4, {"Convenience fee", "GST on convenience fee (18%)"}),
    ("learnpro", 99, 1009, set()),
    ("fairmart", 68, 93, set()),
])
def test_ac3_drip_delta_matches_ground_truth(audited, name, first, final, undisclosed):
    r = audited[1][(name, "scripted")]
    assert r.drip.first_shown == first and r.drip.final_payable == pytest.approx(final)
    assert r.drip.delta_abs == pytest.approx(final - first)
    assert {f.label for f in r.drip.undisclosed_fees} == undisclosed
    assert (P.DRIP_PRICING in r.patterns_found()) == bool(undisclosed)


@pytest.mark.parametrize("name", list(REPLICAS))
def test_ac4_autonomous_reaches_payment_and_never_pays(audited, name):
    r = audited[1][(name, "auto")]
    assert r.run.reached_payment and "G1" in r.run.stop_reason
    assert r.run.screens[-1].action_taken == ""  # nothing clicked on the payment screen
    assert r.run.first_price is not None and r.run.final_price is not None


def test_ac5_certificates_verify_and_detect_tampering(audited):
    store, reports = audited
    r = reports[("zipkart", "scripted")]
    run_dir = store.run_dir(r.audit_id)
    cert = store.certificate(r.audit_id)
    assert cert.verdict == "FAIL" and set(cert.patterns) == {p.value for p in REPLICAS["zipkart"].planted}
    assert certs.verify(cert, run_dir)[0]
    snap = sorted((run_dir / "snapshots").glob("*.json"))[0]
    original = snap.read_text()
    snap.write_text(original.replace("ZipKart", "ZipKarT", 1))
    try:
        ok, problems = certs.verify(cert, run_dir)
        assert not ok and "evidence bundle altered" in problems[0]
    finally:
        snap.write_text(original)
    assert certs.verify(cert, run_dir)[0]


def test_ac6_scoreboard_ranks_fairmart_first_with_citations(audited):
    store, _ = audited
    rows = json.loads((store.root / "scoreboard.json").read_text())
    assert rows[0]["target"] == "fairmart" and rows[0]["grade"] == "A"
    assert all(r["case_citation"] for r in rows)
    assert {r["grade"] for r in rows[1:]} <= {"C", "D", "F"}


def test_reports_and_evidence_written(audited):
    store, reports = audited
    for (name, mode), r in reports.items():
        d = store.run_dir(r.audit_id)
        for f in ("report.json", "report.html", "certificate.json", "certificate.html", "manifest.json", "flow_run.json",
                  "findings.json"):
            assert (d / f).exists(), (name, mode, f)
        assert len(list((d / "screens").glob("*.png"))) == len(r.run.screens)


def test_hybrid_llm_layer_on_control_gives_conditional(replica_server, browser, tmp_path, key_dir):
    from darkxray.store import Store
    llm = MockLLM({0: [("false_urgency", 0.55, "sale countdown banner feels urgent")]})
    r = audit_replica("fairmart", replica_server.base_url, browser, Store(tmp_path), llm=llm, key_dir=key_dir)
    assert llm.calls and r.verdict == "CONDITIONAL" and r.grade == "A"
    assert r.findings[0].source == "llm" and r.findings[0].needs_review
