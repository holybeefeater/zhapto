"""Render audit reports, certificates and the scoreboard (JSON + HTML)."""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

from jinja2 import Environment, FileSystemLoader, select_autoescape

from .models import AuditReport, Certificate
from .taxonomy import PATTERNS

_env = Environment(loader=FileSystemLoader(Path(__file__).parent / "templates"),
                   autoescape=select_autoescape(["html"]))


def pattern_summary(report: AuditReport) -> list[dict]:
    agg: dict = {}
    for f in report.findings:
        conf, confirmed = agg.get(f.pattern, (0.0, False))
        agg[f.pattern] = (max(conf, f.confidence), confirmed or f.confirmed)
    rows = []
    for pid, (conf, confirmed) in agg.items():
        p = PATTERNS[pid]
        rows.append({"id": pid.value, "annexure_no": p.annexure_no, "name": p.name, "conf": conf,
                     "confirmed": confirmed, "citation": p.citation})
    return sorted(rows, key=lambda r: r["annexure_no"])


def render_report_html(report: AuditReport) -> str:
    by_step = defaultdict(list)
    for f in report.findings:
        by_step[f.step].append(f)
    names = {pid: p.name for pid, p in PATTERNS.items()}
    return _env.get_template("report.html").render(r=report, patterns=pattern_summary(report),
                                                   by_step=by_step, names=names)


def write_report(report: AuditReport, run_dir: Path) -> None:
    run_dir = Path(run_dir)
    (run_dir / "report.json").write_text(report.model_dump_json(indent=1), encoding="utf-8")
    (run_dir / "report.html").write_text(render_report_html(report), encoding="utf-8")


def render_certificate_html(cert: Certificate) -> str:
    return _env.get_template("certificate.html").render(c=cert)


def scoreboard_rows(reports: list[AuditReport]) -> list[dict]:
    rows = []
    for r in reports:
        rows.append({
            "audit_id": r.audit_id, "target": r.target, "display_name": r.display_name, "vertical": r.vertical,
            "grade": r.grade, "score": r.score, "verdict": r.verdict, "source": r.source, "partial": r.partial,
            "status": r.run.status, "drip_pct": r.drip.delta_pct, "hidden_fee_pct": r.drip.undisclosed_pct,
            "case_citation": r.case_citation,
            "patterns": [p["id"] for p in pattern_summary(r)],
        })
    return sorted(rows, key=lambda x: (x["partial"], -x["score"], x["display_name"]))


def render_scoreboard_html(rows: list[dict]) -> str:
    return _env.get_template("scoreboard.html").render(
        rows=rows, generated=datetime.now(timezone.utc).strftime("%d %b %Y %H:%M UTC"))


def write_scoreboard(rows: list[dict], out_dir: Path) -> tuple[Path, Path]:
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    j, h = out_dir / "scoreboard.json", out_dir / "scoreboard.html"
    j.write_text(json.dumps(rows, indent=1, default=str), encoding="utf-8")
    h.write_text(render_scoreboard_html(rows), encoding="utf-8")
    return j, h
