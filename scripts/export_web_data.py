"""Bake audit evidence into the web app: `python scripts/export_web_data.py`.

Writes web/src/data/site.json, web/src/data/reports/<audit_id>.json and copies every evidence file
the certificate covers into web/public/evidence/<audit_id>/ so a visitor's browser can re-hash the
bundle and verify the Ed25519 signature itself.
"""
from __future__ import annotations

import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from darkxray import certificate as certs
from darkxray.agent.flows import LIVE_TARGETS, REPLICAS
from darkxray.report import pattern_summary, scoreboard_rows
from darkxray.store import Store
from darkxray.taxonomy import PATTERNS

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
DATA, EVIDENCE = WEB / "src" / "data", WEB / "public" / "evidence"


def main() -> None:
    store = Store(ROOT / "runs")
    reports = [r for r in (store.get(x["audit_id"]) for x in store.latest_by_target()) if r]
    shutil.rmtree(DATA / "reports", ignore_errors=True)
    shutil.rmtree(EVIDENCE, ignore_errors=True)
    (DATA / "reports").mkdir(parents=True)
    EVIDENCE.mkdir(parents=True)

    public_key = None
    summaries = []
    for r in reports:
        run_dir = store.run_dir(r.audit_id)
        out = EVIDENCE / r.audit_id
        manifest = json.loads((run_dir / "manifest.json").read_text())
        for rel in manifest["files"]:
            (out / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(run_dir / rel, out / rel)
        cert = store.certificate(r.audit_id)
        cert_block = None
        if cert:
            public_key = cert.public_key
            cert_block = {
                **cert.model_dump(),
                # exact bytes that were signed (Python canonical JSON), so the browser verifies byte-for-byte
                "payload_canonical": certs.canonical(cert.model_dump(exclude={"signature", "public_key"})).decode("utf-8"),
            }
        by_step: dict = {}
        for f in r.findings:
            by_step.setdefault(f.step, []).append({
                "pattern": f.pattern.value, "name": PATTERNS[f.pattern].name, "annexure": PATTERNS[f.pattern].annexure_no,
                "confidence": round(f.confidence, 2), "evidence": f.evidence, "rule": f.rule, "selector": f.selector,
                "confirmed": f.confirmed, "source": f.source,
            })
        screens = [{
            "step": s.step, "label": s.label, "url": s.url, "title": s.title,
            "screenshot": f"/evidence/{r.audit_id}/{s.screenshot}" if s.screenshot else None,
            "action": s.action_taken, "timer_reset": s.timer_reset,
            "timers_before": [t.text for t in s.timers_before], "timers_after": [t.text for t in s.timers],
            "findings": by_step.get(s.step, []),
        } for s in r.run.screens]
        target = REPLICAS.get(r.target) or LIVE_TARGETS.get(r.target)
        report = {
            "audit_id": r.audit_id, "target": r.target, "display_name": r.display_name, "vertical": r.vertical,
            "source": r.source, "partial": r.partial, "mode": r.mode, "created_at": r.created_at.isoformat(),
            "case_citation": r.case_citation, "url": target.path if target and target.source != "replica" else None,
            "score": r.score, "grade": r.grade, "verdict": r.verdict, "status": r.run.status,
            "stop_reason": r.run.stop_reason, "reached_payment": r.run.reached_payment,
            "drip": {
                "first_shown": r.drip.first_shown, "final_payable": r.drip.final_payable, "delta_abs": r.drip.delta_abs,
                "delta_pct": r.drip.delta_pct, "undisclosed_pct": r.drip.undisclosed_pct,
                "undisclosed": [{"label": f.label, "amount": f.amount} for f in r.drip.undisclosed_fees],
                "disclosed": [{"label": f.label, "amount": f.amount} for f in r.drip.disclosed_fees],
                "addons": [{"label": f.label, "amount": f.amount} for f in r.drip.addons],
                "first_context": r.run.first_price.context if r.run.first_price else None,
            },
            "patterns": pattern_summary(r), "screens": screens,
            "orphan_findings": by_step.get(None, []),
            "manifest": manifest, "certificate": cert_block,
        }
        (DATA / "reports" / f"{r.audit_id}.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
        summaries.append(report)

    site = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "public_key": public_key,
        "patterns": [{"id": p.id.value, "annexure": p.annexure_no, "name": p.name, "definition": p.definition,
                      "weight": p.weight, "signals": list(p.signals), "citation": p.citation} for p in PATTERNS.values()],
        "scoreboard": scoreboard_rows(reports),
        "audit_ids": [r.audit_id for r in reports],
    }
    (DATA / "site.json").write_text(json.dumps(site, ensure_ascii=False, indent=1))
    print(f"exported {len(reports)} reports, evidence {sum(1 for _ in EVIDENCE.rglob('*') if _.is_file())} files")


if __name__ == "__main__":
    main()
