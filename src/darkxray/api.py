"""REST API (FastAPI): audits, scoreboard, certificates."""
from __future__ import annotations

from pathlib import Path
from typing import Optional

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse
from pydantic import BaseModel

from . import __version__
from . import certificate as certs
from .models import Certificate
from .report import render_scoreboard_html, scoreboard_rows
from .store import Store
from .taxonomy import PATTERNS


class VerifyRequest(BaseModel):
    certificate: Certificate
    check_evidence: bool = True


def create_app(runs_dir: Optional[Path] = None, key_dir: Optional[Path] = None) -> FastAPI:
    store = Store(runs_dir)
    app = FastAPI(title="Dark-Pattern X-Ray API", version=__version__)

    def trusted_key() -> str:
        return certs.public_key_b64(certs.load_or_create_key(key_dir))

    def _rows() -> list[dict]:
        reports = [r for r in (store.get(x["audit_id"]) for x in store.latest_by_target()) if r]
        return scoreboard_rows(reports)

    @app.get("/health")
    def health():
        return {"status": "ok", "version": __version__, "audits": len(store.list())}

    @app.get("/patterns")
    def patterns():
        return [{"id": p.id.value, "annexure_no": p.annexure_no, "name": p.name, "definition": p.definition,
                 "weight": p.weight, "signals": list(p.signals), "citation": p.citation} for p in PATTERNS.values()]

    @app.get("/audits")
    def audits():
        return store.list()

    @app.get("/audits/{audit_id}")
    def audit(audit_id: str):
        r = store.get(audit_id)
        if r is None:
            raise HTTPException(404, "audit not found")
        return r.model_dump(mode="json")

    @app.get("/audits/{audit_id}/report", response_class=HTMLResponse)
    def audit_report(audit_id: str):
        if store.get(audit_id) is None:
            raise HTTPException(404, "audit not found")
        return HTMLResponse((store.run_dir(audit_id) / "report.html").read_text(encoding="utf-8"))

    @app.get("/audits/{audit_id}/screens/{name}")
    def audit_screen(audit_id: str, name: str):
        if store.get(audit_id) is None or "/" in name or ".." in name:
            raise HTTPException(404, "not found")
        p = store.run_dir(audit_id) / "screens" / name
        if not p.exists():
            raise HTTPException(404, "not found")
        return FileResponse(p, media_type="image/png")

    @app.get("/scoreboard")
    def scoreboard():
        return _rows()

    @app.get("/scoreboard.html", response_class=HTMLResponse)
    def scoreboard_html():
        return HTMLResponse(render_scoreboard_html(_rows()))

    @app.get("/certificates/{certificate_id}")
    def certificate(certificate_id: str):
        hit = store.find_certificate(certificate_id)
        if hit is None:
            raise HTTPException(404, "certificate not found")
        return hit[1].model_dump()

    @app.get("/public-key")
    def public_key():
        return {"algorithm": "Ed25519", "public_key": trusted_key()}

    @app.post("/certificates/verify")
    def verify(req: VerifyRequest):
        run_dir = None
        if req.check_evidence:
            d = store.run_dir(req.certificate.audit_id)
            if "/" not in req.certificate.audit_id and d.exists():
                run_dir = d
        ok, problems = certs.verify(req.certificate, run_dir, trusted_public_key=trusted_key())
        return {"valid": ok, "problems": problems, "evidence_checked": run_dir is not None}

    return app
