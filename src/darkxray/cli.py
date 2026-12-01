"""Command-line interface: `darkxray <command>`."""
from __future__ import annotations

import argparse
import json
import sys
from contextlib import contextmanager
from pathlib import Path
from typing import Optional

from . import certificate as certs
from .agent.flows import LIVE_TARGETS, REPLICAS
from .models import Certificate
from .store import Store
from .taxonomy import PATTERNS


@contextmanager
def browser_session(live: bool = False):  # pragma: no cover - replaced by the shared browser in tests
    """Start Playwright + Chromium (through the environment proxy for live crawls)."""
    from playwright.sync_api import sync_playwright
    from .agent.browser import launch_browser
    with sync_playwright() as p:
        b = launch_browser(p, live=live)
        try:
            yield b
        finally:
            b.close()


def _print(obj) -> None:
    print(json.dumps(obj, indent=2, default=str, ensure_ascii=False))


def cmd_patterns(args) -> int:
    for p in PATTERNS.values():
        print(f"{p.annexure_no:>2}. {p.name:<25} weight={p.weight:<3} {p.definition}")
    return 0


def cmd_serve_replicas(args) -> int:
    from .replicas import ReplicaServer
    srv = ReplicaServer(port=args.port)
    print(f"Replicas at {srv.base_url}/{{zipkart,learnpro,showtix,fairmart}}/index.html  (Ctrl-C to stop)")
    try:
        srv.httpd.serve_forever()
    except KeyboardInterrupt:  # pragma: no cover
        pass
    finally:
        srv.httpd.server_close()
    return 0


def cmd_audit(args) -> int:
    from .audit import audit_replica, build_scoreboard
    from .llm import make_llm
    from .replicas import ReplicaServer
    store = Store(args.runs)
    names = list(REPLICAS) if args.target == "all" else [args.target]
    for n in names:
        if n not in REPLICAS:
            print(f"unknown target {n}; choose from {', '.join(REPLICAS)} or all", file=sys.stderr)
            return 2
    llm = make_llm(args.llm)
    rows = []
    with ReplicaServer() as srv, browser_session() as browser:
        for n in names:
            r = audit_replica(n, srv.base_url, browser, store, mode=args.mode, llm=llm, key_dir=args.keys)
            rows.append({"audit_id": r.audit_id, "target": n, "grade": r.grade, "score": r.score, "verdict": r.verdict,
                         "drip": f"₹{r.drip.first_shown:g} → ₹{r.drip.final_payable:g}" if r.drip.final_payable else "n/a",
                         "patterns": sorted({f.pattern.value for f in r.findings}),
                         "report": str(store.run_dir(r.audit_id) / "report.html")})
    build_scoreboard(store)
    _print(rows)
    return 0


def cmd_live(args) -> int:
    from .audit import audit_live, build_scoreboard
    store = Store(args.runs)
    names = list(LIVE_TARGETS) if args.name == "all" else [args.name]
    unknown = [n for n in names if n not in LIVE_TARGETS]
    if unknown:
        print(f"unknown live target {unknown[0]}; choose from {', '.join(LIVE_TARGETS)} or all", file=sys.stderr)
        return 2
    out = []
    with browser_session(live=True) as browser:
        for n in names:
            r = audit_live(n, browser, store, key_dir=args.keys)
            out.append({"target": n, "status": r.run.status, "grade": r.grade,
                        "patterns": sorted({f.pattern.value for f in r.findings}), "audit_id": r.audit_id})
    build_scoreboard(store)
    _print(out)
    return 0


def cmd_scoreboard(args) -> int:
    from .audit import build_scoreboard
    store = Store(args.runs)
    rows = build_scoreboard(store)
    for i, r in enumerate(rows, 1):
        print(f"{i:>2}. {r['display_name']:<28} {r['grade']}  {r['score']:>5}  {r['verdict']:<11} "
              f"{'partial' if r['partial'] else ''}")
    print(f"\nWritten to {store.root / 'scoreboard.html'}")
    return 0


def cmd_verify(args) -> int:
    cert = Certificate.model_validate_json(Path(args.certificate).read_text(encoding="utf-8"))
    run_dir = Path(args.run_dir) if args.run_dir else Path(args.certificate).parent
    trusted = Path(args.public_key).read_text().strip() if args.public_key else None
    ok, problems = certs.verify(cert, run_dir, trusted_public_key=trusted)
    _print({"certificate_id": cert.certificate_id, "valid": ok, "problems": problems})
    return 0 if ok else 1


def cmd_api(args) -> int:
    import uvicorn
    from .api import create_app
    uvicorn.run(create_app(args.runs, args.keys), host=args.host, port=args.port)
    return 0


def build_parser() -> argparse.ArgumentParser:
    ap = argparse.ArgumentParser(prog="darkxray", description="Dark-Pattern X-Ray for Indian apps (CCPA 2023 guidelines)")
    ap.add_argument("--runs", type=Path, default=None, help="evidence store directory (default ./runs)")
    ap.add_argument("--keys", type=Path, default=None, help="auditor signing-key directory (default ./keys)")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("patterns", help="list the 13 CCPA dark patterns").set_defaults(fn=cmd_patterns)
    s = sub.add_parser("serve-replicas", help="serve the local replica apps")
    s.add_argument("--port", type=int, default=8765)
    s.set_defaults(fn=cmd_serve_replicas)
    a = sub.add_parser("audit", help="audit replica checkout flows")
    a.add_argument("--target", default="all")
    a.add_argument("--mode", choices=["scripted", "auto"], default="scripted")
    a.add_argument("--llm", choices=["none", "mock", "claude"], default="none")
    a.set_defaults(fn=cmd_audit)
    lv = sub.add_parser("live", help="read-only crawl of live public pages")
    lv.add_argument("--name", default="all")
    lv.set_defaults(fn=cmd_live)
    sub.add_parser("scoreboard", help="rebuild the public scoreboard").set_defaults(fn=cmd_scoreboard)
    v = sub.add_parser("verify", help="verify a certificate against its evidence bundle")
    v.add_argument("certificate")
    v.add_argument("--run-dir", default=None)
    v.add_argument("--public-key", default=None, help="file containing the trusted auditor public key (base64)")
    v.set_defaults(fn=cmd_verify)
    s2 = sub.add_parser("api", help="run the REST API")
    s2.add_argument("--host", default="127.0.0.1")
    s2.add_argument("--port", type=int, default=8000)
    s2.set_defaults(fn=cmd_api)
    return ap


def main(argv: Optional[list[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    return args.fn(args)


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
