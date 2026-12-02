"""Tamper-evident evidence bundle + Ed25519-signed audit certificate (for the yearly self-audit under the 2026 E-Commerce amendment).

* manifest.json = SHA-256 of every evidence file (screens, DOM snapshots, flow run, findings).
* bundle_root   = SHA-256 of the canonical manifest JSON.
* certificate   = signed over all fields except signature/public_key; verifiable by anyone with the public key.
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from .models import AuditReport, Certificate

EVIDENCE_GLOBS = ["screens/*.png", "snapshots/*.json", "flow_run.json", "findings.json"]
VALIDITY_DAYS = 365


def default_key_dir() -> Path:
    return Path(os.environ.get("DARKXRAY_KEY_DIR", Path.cwd() / "keys"))


def load_or_create_key(key_dir: Optional[Path] = None) -> Ed25519PrivateKey:
    key_dir = Path(key_dir or default_key_dir())
    path = key_dir / "auditor_ed25519.pem"
    if path.exists():
        key = serialization.load_pem_private_key(path.read_bytes(), password=None)
        assert isinstance(key, Ed25519PrivateKey)
        return key
    key_dir.mkdir(parents=True, exist_ok=True)
    key = Ed25519PrivateKey.generate()
    path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                       serialization.NoEncryption()))
    os.chmod(path, 0o600)
    (key_dir / "auditor_ed25519.pub").write_text(public_key_b64(key), encoding="utf-8")
    return key


def public_key_b64(key: Ed25519PrivateKey) -> str:
    raw = key.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
    return base64.b64encode(raw).decode()


def _sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def canonical(obj) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


def build_manifest(run_dir: Path) -> dict:
    run_dir = Path(run_dir)
    files = {}
    for pattern in EVIDENCE_GLOBS:
        for p in sorted(run_dir.glob(pattern)):
            files[p.relative_to(run_dir).as_posix()] = _sha256(p)
    return {"algorithm": "sha256", "files": files}


def bundle_root(manifest: dict) -> str:
    return hashlib.sha256(canonical(manifest)).hexdigest()


def _payload(cert: Certificate) -> bytes:
    return canonical(cert.model_dump(exclude={"signature", "public_key"}))


def issue(report: AuditReport, run_dir: Path, key: Ed25519PrivateKey, now: Optional[datetime] = None) -> Certificate:
    run_dir = Path(run_dir)
    manifest = build_manifest(run_dir)
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=1, sort_keys=True), encoding="utf-8")
    now = now or datetime.now(timezone.utc)
    cert = Certificate(
        certificate_id="DXC-" + secrets.token_hex(6).upper(),
        audit_id=report.audit_id, target=report.target, display_name=report.display_name,
        verdict=report.verdict, grade=report.grade, score=report.score,
        patterns=sorted({f.pattern.value for f in report.findings}),
        bundle_root=bundle_root(manifest),
        issued_at=now.isoformat(timespec="seconds"),
        valid_until=(now + timedelta(days=VALIDITY_DAYS)).isoformat(timespec="seconds"),
        public_key=public_key_b64(key),
    )
    cert.signature = base64.b64encode(key.sign(_payload(cert))).decode()
    (run_dir / "certificate.json").write_text(cert.model_dump_json(indent=1), encoding="utf-8")
    return cert


def verify(cert: Certificate, run_dir: Optional[Path] = None, trusted_public_key: Optional[str] = None) -> tuple[bool, list[str]]:
    """Verify signature (against ``trusted_public_key`` if given) and, if ``run_dir`` given, the evidence bundle."""
    problems: list[str] = []
    pub_b64 = trusted_public_key or cert.public_key
    if trusted_public_key and cert.public_key != trusted_public_key:
        problems.append("certificate public key is not the trusted auditor key")
    try:
        pub = Ed25519PublicKey.from_public_bytes(base64.b64decode(pub_b64))
        pub.verify(base64.b64decode(cert.signature), _payload(cert))
    except (InvalidSignature, ValueError):
        problems.append("signature invalid: certificate fields were altered or signed by another key")
    if run_dir is not None:
        actual = bundle_root(build_manifest(Path(run_dir)))
        if actual != cert.bundle_root:
            problems.append(f"evidence bundle altered: expected root {cert.bundle_root[:16]}…, found {actual[:16]}…")
    return (not problems), problems
