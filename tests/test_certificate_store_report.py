import json
from datetime import datetime, timezone

from darkxray import certificate as certs
from darkxray.models import AuditReport, DripResult, Finding, FlowRun
from darkxray.report import pattern_summary, render_certificate_html, render_report_html, scoreboard_rows, write_scoreboard
from darkxray.store import Store
from darkxray.taxonomy import PatternId as P

from .conftest import S


def _report(audit_id="t-1", score=42.0, grade="D", verdict="FAIL", target="t", partial=False, findings=None):
    run = FlowRun(target=target, start_url="http://x", screens=[S("x", step=0, screenshot="screens/00.png")], status="ok")
    return AuditReport(audit_id=audit_id, target=target, display_name=target.title(), vertical="Q", created_at=datetime.now(timezone.utc),
                       run=run, findings=findings if findings is not None else
                       [Finding(pattern=P.DRIP_PRICING, confidence=0.9, evidence="fee", step=0)],
                       drip=DripResult(first_shown=100, final_payable=130, delta_abs=30, delta_pct=30),
                       score=score, grade=grade, verdict=verdict, partial=partial,
                       source="live-public" if partial else "replica")


def _bundle(tmp_path):
    (tmp_path / "screens").mkdir(parents=True)
    (tmp_path / "snapshots").mkdir()
    (tmp_path / "screens" / "00.png").write_bytes(b"\x89PNG-original")
    (tmp_path / "snapshots" / "00.json").write_text("{}")
    (tmp_path / "flow_run.json").write_text("{}")
    (tmp_path / "findings.json").write_text("[]")
    return tmp_path


def test_sign_verify_roundtrip_and_validity(tmp_path):
    key = certs.load_or_create_key(tmp_path / "keys")
    run_dir = _bundle(tmp_path / "run")
    now = datetime(2026, 12, 1, tzinfo=timezone.utc)
    cert = certs.issue(_report(), run_dir, key, now=now)
    assert cert.valid_until.startswith("2027-12-01") and cert.patterns == ["drip_pricing"]
    assert (run_dir / "manifest.json").exists() and (run_dir / "certificate.json").exists()
    ok, problems = certs.verify(cert, run_dir, trusted_public_key=certs.public_key_b64(key))
    assert ok and problems == []
    # key is persisted and reloaded
    assert certs.public_key_b64(certs.load_or_create_key(tmp_path / "keys")) == certs.public_key_b64(key)


def test_tampered_evidence_fails(tmp_path):
    key = certs.load_or_create_key(tmp_path / "keys")
    run_dir = _bundle(tmp_path / "run")
    cert = certs.issue(_report(), run_dir, key)
    png = run_dir / "screens" / "00.png"
    png.write_bytes(png.read_bytes()[:-1] + b"X")  # flip one byte
    ok, problems = certs.verify(cert, run_dir)
    assert not ok and "evidence bundle altered" in problems[0]


def test_tampered_verdict_and_wrong_key_fail(tmp_path):
    key = certs.load_or_create_key(tmp_path / "k1")
    other = certs.load_or_create_key(tmp_path / "k2")
    cert = certs.issue(_report(), _bundle(tmp_path / "run"), key)
    forged = cert.model_copy(update={"verdict": "PASS"})
    assert certs.verify(forged)[0] is False
    ok, problems = certs.verify(cert, trusted_public_key=certs.public_key_b64(other))
    assert not ok and any("trusted auditor key" in p for p in problems)


def test_store_roundtrip(tmp_path):
    store = Store(tmp_path)
    aid, d = store.new_run_dir("zipkart")
    r = _report(aid, target="zipkart")
    (d / "report.json").write_text(r.model_dump_json())
    store.add(r)
    store.add(r)  # idempotent
    assert [x["audit_id"] for x in store.list()] == [aid]
    assert store.get(aid).audit_id == aid and store.get("nope") is None and store.get("../x") is None
    assert store.certificate(aid) is None and store.find_certificate("DXC-X") is None
    key = certs.load_or_create_key(tmp_path / "keys")
    c = certs.issue(r, d, key)
    assert store.find_certificate(c.certificate_id)[0] == aid
    assert store.latest_by_target()[0]["audit_id"] == aid


def test_report_html_and_summary():
    r = _report(findings=[Finding(pattern=P.NAGGING, confidence=0.6, evidence="popup x3", step=0, needs_review=True),
                          Finding(pattern=P.DRIP_PRICING, confidence=0.93, evidence="Handling fee ₹11", step=0)])
    html = render_report_html(r)
    for needle in ["Drip Pricing", "Nagging", "needs review", "confirmed", "Handling fee ₹11", "Annexure 1, item 8",
                   "screens/00.png", "+₹30"]:
        assert needle in html
    assert [p["id"] for p in pattern_summary(r)] == ["drip_pricing", "nagging"]


def test_partial_report_is_not_graded():
    html = render_report_html(_report(partial=True, grade="N/A", verdict="INCONCLUSIVE"))
    assert "not graded" in html and "g-NA" in html


def test_scoreboard_ordering_and_files(tmp_path):
    rows = scoreboard_rows([_report("a", 42, "D", target="zip"), _report("b", 100, "A", "PASS", target="fair", findings=[]),
                            _report("c", 100, "N/A", "INCONCLUSIVE", target="live", partial=True, findings=[])])
    assert [r["target"] for r in rows] == ["fair", "zip", "live"]
    j, h = write_scoreboard(rows, tmp_path)
    assert json.loads(j.read_text())[0]["grade"] == "A" and "Dark-Pattern Scoreboard" in h.read_text()
    assert "no hidden fees" in h.read_text()


def test_certificate_html(tmp_path):
    key = certs.load_or_create_key(tmp_path / "keys")
    c = certs.issue(_report(), _bundle(tmp_path / "run"), key)
    html = render_certificate_html(c)
    assert c.certificate_id in html and c.bundle_root in html and "as amended in 2026" in html
