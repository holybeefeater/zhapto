"""File-based store: runs/<audit_id>/{screens,snapshots,report.json,report.html,certificate.json,...} + index.json."""
from __future__ import annotations

import json
import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from .models import AuditReport, Certificate


def default_runs_dir() -> Path:
    return Path(os.environ.get("DARKXRAY_RUNS", Path.cwd() / "runs"))


class Store:
    def __init__(self, root: Optional[Path] = None):
        self.root = Path(root or default_runs_dir())
        self.root.mkdir(parents=True, exist_ok=True)

    @property
    def index_path(self) -> Path:
        return self.root / "index.json"

    def new_run_dir(self, target: str) -> tuple[str, Path]:
        audit_id = f"{target}-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S')}-{secrets.token_hex(2)}"
        d = self.root / audit_id
        d.mkdir(parents=True)
        return audit_id, d

    def run_dir(self, audit_id: str) -> Path:
        return self.root / audit_id

    def _read_index(self) -> list[dict]:
        if not self.index_path.exists():
            return []
        return json.loads(self.index_path.read_text(encoding="utf-8"))

    def add(self, report: AuditReport) -> None:
        idx = [r for r in self._read_index() if r["audit_id"] != report.audit_id]
        idx.append({
            "audit_id": report.audit_id, "target": report.target, "display_name": report.display_name,
            "vertical": report.vertical, "source": report.source, "created_at": report.created_at.isoformat(),
            "score": report.score, "grade": report.grade, "verdict": report.verdict, "partial": report.partial,
            "status": report.run.status,
        })
        self.index_path.write_text(json.dumps(idx, indent=1), encoding="utf-8")

    def list(self) -> list[dict]:
        return sorted(self._read_index(), key=lambda r: r["created_at"], reverse=True)

    def get(self, audit_id: str) -> Optional[AuditReport]:
        p = self.run_dir(audit_id) / "report.json"
        if not p.exists() or "/" in audit_id or ".." in audit_id:
            return None
        return AuditReport.model_validate_json(p.read_text(encoding="utf-8"))

    def certificate(self, audit_id: str) -> Optional[Certificate]:
        p = self.run_dir(audit_id) / "certificate.json"
        if not p.exists() or "/" in audit_id or ".." in audit_id:
            return None
        return Certificate.model_validate_json(p.read_text(encoding="utf-8"))

    def find_certificate(self, certificate_id: str) -> Optional[tuple[str, Certificate]]:
        for row in self._read_index():
            c = self.certificate(row["audit_id"])
            if c and c.certificate_id == certificate_id:
                return row["audit_id"], c
        return None

    def latest_by_target(self) -> list[dict]:
        latest: dict[str, dict] = {}
        for r in sorted(self._read_index(), key=lambda r: r["created_at"]):
            latest[r["target"]] = r
        return list(latest.values())
