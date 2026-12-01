"""Reproducible evidence pack: `python scripts/generate_evidence.py [--skip-live]`.

Produces runs/ (signed evidence bundles) and evidence/ (ground truth matrix, drip table, tamper demo,
API demo, live crawl status, rendered screenshots of report / scoreboard / certificate).
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
import time
from pathlib import Path

from fastapi.testclient import TestClient
from playwright.sync_api import sync_playwright

from darkxray import certificate as certs
from darkxray.agent.browser import launch_browser
from darkxray.agent.flows import LIVE_TARGETS, REPLICAS
from darkxray.api import create_app
from darkxray.audit import audit_live, audit_replica, build_scoreboard, ground_truth_matrix
from darkxray.replicas import ReplicaServer
from darkxray.store import Store

ROOT = Path(__file__).resolve().parents[1]
RUNS, KEYS, EV = ROOT / "runs", ROOT / "keys", ROOT / "evidence"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-live", action="store_true")
    args = ap.parse_args()
    shutil.rmtree(RUNS, ignore_errors=True)
    (EV / "screens").mkdir(parents=True, exist_ok=True)
    store = Store(RUNS)
    summary: dict = {"replica_audits": [], "live": []}
    t0 = time.time()

    with ReplicaServer() as srv, sync_playwright() as p:
        browser = p.chromium.launch()
        reports = []
        for mode in ("auto", "scripted"):  # scripted last -> scoreboard shows the ground-truth flow
            for name in REPLICAS:
                s = time.time()
                r = audit_replica(name, srv.base_url, browser, store, mode=mode, key_dir=KEYS)
                reports.append(r)
                summary["replica_audits"].append({
                    "audit_id": r.audit_id, "target": name, "mode": mode, "seconds": round(time.time() - s, 1),
                    "screens": len(r.run.screens), "reached_payment": r.run.reached_payment, "stop": r.run.stop_reason,
                    "first": r.drip.first_shown, "final": r.drip.final_payable, "delta_abs": r.drip.delta_abs,
                    "delta_pct": r.drip.delta_pct, "undisclosed": [f"{f.label} {f.amount_text}" for f in r.drip.undisclosed_fees],
                    "disclosed": [f"{f.label} {f.amount_text}" for f in r.drip.disclosed_fees],
                    "score": r.score, "grade": r.grade, "verdict": r.verdict,
                    "patterns": sorted({f.pattern.value for f in r.findings}),
                })
        browser.close()

        if not args.skip_live:
            live_browser = launch_browser(p, live=True)
            for name in LIVE_TARGETS:
                r = audit_live(name, live_browser, store, key_dir=KEYS)
                summary["live"].append({"target": name, "url": LIVE_TARGETS[name].path, "status": r.run.status,
                                        "robots": r.run.stop_reason.split(";")[0], "grade": r.grade, "verdict": r.verdict,
                                        "elements": len(r.run.screens[0].elements) if r.run.screens else 0,
                                        "patterns": sorted({f.pattern.value for f in r.findings}),
                                        "findings": [f"{f.pattern.value} ({f.confidence:.2f}): {f.evidence}" for f in r.findings],
                                        "audit_id": r.audit_id})
            live_browser.close()

        rows = build_scoreboard(store)
        matrix = ground_truth_matrix(reports)
        (EV / "ground_truth_matrix.json").write_text(json.dumps(matrix, indent=1))
        (EV / "scoreboard.json").write_text(json.dumps(rows, indent=1, default=str))

        # ---------------------------------------------------------------- tamper demo
        z = next(r for r in reports if r.target == "zipkart" and r.mode == "scripted")
        zdir = store.run_dir(z.audit_id)
        cert = store.certificate(z.audit_id)
        pub = certs.public_key_b64(certs.load_or_create_key(KEYS))
        lines = [f"certificate {cert.certificate_id} for {z.audit_id} (verdict {cert.verdict}, grade {cert.grade})",
                 f"bundle_root = {cert.bundle_root}"]
        ok, probs = certs.verify(cert, zdir, trusted_public_key=pub)
        lines.append(f"[1] verify original bundle            -> valid={ok} problems={probs}")
        png = sorted((zdir / "screens").glob("*.png"))[1]
        orig = png.read_bytes()
        png.write_bytes(orig[:-1] + bytes([orig[-1] ^ 0xFF]))
        ok, probs = certs.verify(cert, zdir, trusted_public_key=pub)
        lines.append(f"[2] flip 1 byte of {png.name:<24} -> valid={ok} problems={probs}")
        png.write_bytes(orig)
        forged = cert.model_copy(update={"verdict": "PASS", "grade": "A"})
        ok, probs = certs.verify(forged, zdir, trusted_public_key=pub)
        lines.append(f"[3] forge verdict FAIL->PASS           -> valid={ok} problems={probs}")
        ok, probs = certs.verify(cert, zdir, trusted_public_key=pub)
        lines.append(f"[4] restore byte, verify again         -> valid={ok} problems={probs}")
        (EV / "tamper_demo.txt").write_text("\n".join(lines) + "\n")

        # ---------------------------------------------------------------- API demo
        client = TestClient(create_app(RUNS, KEYS))
        api = {}
        for url in ["/health", "/patterns", "/scoreboard", f"/audits/{z.audit_id}", "/audits/does-not-exist",
                    f"/certificates/{cert.certificate_id}", "/public-key"]:
            resp = client.get(url)
            body = resp.json()
            if url == "/patterns":
                body = [f"{x['annexure_no']}. {x['name']}" for x in body]
            if url.startswith("/audits/") and resp.status_code == 200:
                body = {k: body[k] for k in ("audit_id", "grade", "score", "verdict", "drip")}
            if url == "/scoreboard":
                body = [{k: r[k] for k in ("display_name", "grade", "score", "verdict", "drip_pct")} for r in body]
            api[f"GET {url}"] = {"status": resp.status_code, "body": body}
        v1 = client.post("/certificates/verify", json={"certificate": cert.model_dump()})
        v2 = client.post("/certificates/verify", json={"certificate": forged.model_dump()})
        api["POST /certificates/verify (genuine)"] = {"status": v1.status_code, "body": v1.json()}
        api["POST /certificates/verify (forged PASS)"] = {"status": v2.status_code, "body": v2.json()}
        (EV / "api_demo.json").write_text(json.dumps(api, indent=1, ensure_ascii=False))

        # ---------------------------------------------------------------- rendered screenshots
        b2 = p.chromium.launch()
        ctx = b2.new_context(viewport={"width": 1200, "height": 900}, device_scale_factor=2)
        page = ctx.new_page()

        def shot(url: str, out: str, full: bool = True):
            page.goto(url)
            page.wait_for_timeout(300)
            page.screenshot(path=str(EV / "screens" / out), full_page=full)

        shot((RUNS / "scoreboard.html").as_uri(), "scoreboard.png")
        for r in reports:
            if r.mode == "scripted":
                shot((store.run_dir(r.audit_id) / "report.html").as_uri(), f"report_{r.target}.png")
        shot((zdir / "certificate.html").as_uri(), "certificate_zipkart.png")
        f = next(r for r in reports if r.target == "fairmart" and r.mode == "scripted")
        shot((store.run_dir(f.audit_id) / "certificate.html").as_uri(), "certificate_fairmart.png")
        for r in reports:  # raw agent screens for each replica (scripted)
            if r.mode == "scripted":
                for s in r.run.screens:
                    shutil.copy(store.run_dir(r.audit_id) / s.screenshot, EV / "screens" / f"agent_{r.target}_{Path(s.screenshot).name}")
        for row in summary["live"]:
            d = store.run_dir(row["audit_id"]) / "screens"
            for pth in d.glob("*.png"):
                shutil.copy(pth, EV / "screens" / f"live_{row['target']}.png")
        b2.close()

    summary["elapsed_seconds"] = round(time.time() - t0, 1)
    summary["matrix"] = matrix
    (EV / "summary.json").write_text(json.dumps(summary, indent=1, ensure_ascii=False))
    print(json.dumps({"matrix": [(m["target"], m["mode"], m["precision"], m["recall"]) for m in matrix],
                      "live": [(x["target"], x["status"]) for x in summary["live"]],
                      "elapsed": summary["elapsed_seconds"]}, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
