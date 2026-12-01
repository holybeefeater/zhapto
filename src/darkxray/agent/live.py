"""Read-only crawler for live public pages (guardrail G4).

* robots.txt is fetched first and honoured (RFC 9309: 4xx => allowed, 5xx/unreachable => disallowed).
* One page load per target (plus one reload only if a countdown timer needs verifying).
* No clicks, no form submission, no login. Results are always labelled *partial*.
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Callable, Optional
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx

from ..models import FlowRun
from .runner import AgentRunner

USER_AGENT_TOKEN = "darkxray-audit"


def _default_fetch(url: str) -> tuple[int, str]:
    r = httpx.get(url, timeout=15, follow_redirects=True, headers={"User-Agent": f"Mozilla/5.0 {USER_AGENT_TOKEN}/1.0"})
    return r.status_code, r.text


def robots_allows(url: str, fetch: Optional[Callable[[str], tuple[int, str]]] = None) -> tuple[bool, str]:
    fetch = fetch or _default_fetch
    parts = urlparse(url)
    robots_url = f"{parts.scheme}://{parts.netloc}/robots.txt"
    try:
        status, body = fetch(robots_url)
    except Exception as exc:
        return False, f"robots.txt unreachable ({type(exc).__name__}); treated as disallow"
    if 400 <= status < 500:
        return True, f"robots.txt HTTP {status}; treated as allow"
    if status >= 500:
        return False, f"robots.txt HTTP {status}; treated as disallow"
    rp = RobotFileParser()
    rp.parse(body.splitlines())
    ok = rp.can_fetch(USER_AGENT_TOKEN, url)
    return ok, "robots.txt allows this path" if ok else "robots.txt disallows this path"


def crawl_live(target: str, url: str, page: Any, run_dir: Path,
               fetch: Optional[Callable[[str], tuple[int, str]]] = None, settle_ms: int = 3000) -> FlowRun:
    run = FlowRun(target=target, start_url=url, mode="live")
    allowed, why = robots_allows(url, fetch)
    if not allowed:
        run.status, run.stop_reason = "robots-disallowed", why
        return run
    host = (urlparse(url).hostname or "").lower()
    base = host[4:] if host.startswith("www.") else host
    runner = AgentRunner(page, run_dir, [base], max_steps=1, full_page=False)
    try:
        resp = page.goto(url, wait_until="domcontentloaded", timeout=45000)
        page.wait_for_timeout(settle_ms)
    except Exception as exc:
        run.status, run.stop_reason = "error", f"{why}; navigation failed: {type(exc).__name__}: {str(exc)[:120]}"
        return run
    code = resp.status if resp is not None else 0
    snap = runner.observe(0, "landing")
    runner.save(snap)
    run.screens.append(snap)
    if code >= 400:
        run.status = f"blocked (HTTP {code})"
    elif len(snap.text.strip()) < 40:
        run.status = f"empty page (HTTP {code}; likely bot wall or app-only)"
    else:
        run.status = f"ok (HTTP {code})"
    run.stop_reason = f"{why}; public landing page captured (read-only, no interaction)"
    run.blocked_actions.extend(runner.blocked)
    return run
