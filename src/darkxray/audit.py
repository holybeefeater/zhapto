"""Audit orchestration: run agent → classify → score → report → sign → store."""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from . import certificate as certs
from .agent.flows import LIVE_TARGETS, REPLICAS, Target
from .agent.live import crawl_live
from .agent.policy import HeuristicPolicy, ScriptedPolicy
from .agent.runner import AgentRunner, dump_run
from .classifier import HybridClassifier
from .llm import LLMClassifier, NullLLM
from .models import AuditReport, FlowRun
from .report import pattern_summary, render_certificate_html, scoreboard_rows, write_report, write_scoreboard
from .scoring import grade_for, score_findings, verdict_for
from .store import Store

VIEWPORT = {"width": 1100, "height": 900}


def finalise(target: Target, run: FlowRun, run_dir: Path, audit_id: str, store: Store, key_dir: Optional[Path],
             llm: Optional[LLMClassifier] = None, mode: str = "scripted") -> AuditReport:
    dump_run(run, run_dir)
    findings, drip = HybridClassifier(llm or NullLLM(), run_dir).classify(run)
    (run_dir / "findings.json").write_text(json.dumps([f.model_dump(mode="json") for f in findings], indent=1),
                                           encoding="utf-8")
    score = score_findings(findings, drip)
    report = AuditReport(
        audit_id=audit_id, target=target.name, display_name=target.display_name, vertical=target.vertical,
        source="replica" if target.source == "replica" else "live-public", case_citation=target.case_citation,
        mode=mode, created_at=datetime.now(timezone.utc), run=run, findings=findings, drip=drip, score=score,
        grade=grade_for(score), verdict=verdict_for(findings), partial=target.source != "replica",
    )
    if report.partial:
        # A public landing page is not a checkout flow: never grade or certify it (defamation + accuracy risk).
        report.grade, report.verdict = "N/A", "INCONCLUSIVE"
        manifest = certs.build_manifest(run_dir)
        (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=1, sort_keys=True), encoding="utf-8")
        write_report(report, run_dir)
    else:
        write_report(report, run_dir)
        cert = certs.issue(report, run_dir, certs.load_or_create_key(key_dir))
        (run_dir / "certificate.html").write_text(render_certificate_html(cert), encoding="utf-8")
    store.add(report)
    return report


def audit_replica(name: str, base_url: str, browser: Any, store: Store, mode: str = "scripted",
                  llm: Optional[LLMClassifier] = None, key_dir: Optional[Path] = None) -> AuditReport:
    target = REPLICAS[name]
    audit_id, run_dir = store.new_run_dir(name)
    ctx = browser.new_context(viewport=VIEWPORT)
    try:
        page = ctx.new_page()
        host = base_url.split("//", 1)[1].split(":")[0].split("/")[0]
        runner = AgentRunner(page, run_dir, [host])
        policy = ScriptedPolicy(target.script) if mode == "scripted" else HeuristicPolicy()
        run = runner.run(name, base_url + target.path, policy, mode)
    finally:
        ctx.close()
    return finalise(target, run, run_dir, audit_id, store, key_dir, llm, mode)


def audit_live(name: str, browser: Any, store: Store, key_dir: Optional[Path] = None, fetch=None,
               target: Optional[Target] = None) -> AuditReport:
    target = target or LIVE_TARGETS[name]
    audit_id, run_dir = store.new_run_dir(name)
    ctx = browser.new_context(viewport={"width": 1280, "height": 1600},
                              user_agent=("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
                                          "Chrome/130.0 Safari/537.36 darkxray-audit/1.0"))
    try:
        run = crawl_live(name, target.path, ctx.new_page(), run_dir, fetch=fetch)
    finally:
        ctx.close()
    return finalise(target, run, run_dir, audit_id, store, key_dir, None, "live")


def build_scoreboard(store: Store, out_dir: Optional[Path] = None) -> list[dict]:
    reports = [r for r in (store.get(row["audit_id"]) for row in store.latest_by_target()) if r]
    rows = scoreboard_rows(reports)
    write_scoreboard(rows, out_dir or store.root)
    return rows


def ground_truth_matrix(reports: list[AuditReport]) -> list[dict]:
    """Precision/recall of detected patterns vs. planted ground truth for replica audits."""
    out = []
    for r in reports:
        t = REPLICAS.get(r.target)
        if t is None:
            continue
        found = {p["id"] for p in pattern_summary(r)}
        planted = {p.value for p in t.planted}
        tp = len(found & planted)
        out.append({
            "target": r.target, "mode": r.mode, "planted": sorted(planted), "found": sorted(found),
            "missed": sorted(planted - found), "false_positives": sorted(found - planted),
            "precision": 1.0 if not found else round(tp / len(found), 3),
            "recall": 1.0 if not planted else round(tp / len(planted), 3),
            # price ground truth applies to the scripted item; the autonomous agent may pick a different product
            "first_price_ok": (r.drip.first_shown == t.expected_first) if r.mode == "scripted" else None,
            "final_price_ok": (r.drip.final_payable is not None and abs(r.drip.final_payable - (t.expected_final or 0)) < 0.01)
            if r.mode == "scripted" else None,
        })
    return out
