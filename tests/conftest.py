"""Shared fixtures and builders for the Dark-Pattern X-Ray test-suite."""
from __future__ import annotations

import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

from darkxray.models import Dialog, Element, LineItem, ScreenSnapshot, Timer

FIXTURES = Path(__file__).parent / "fixtures"


# ----------------------------------------------------------------------------- builders
def E(idx: int = 0, tag: str = "button", text: str = "", **kw) -> Element:
    kw.setdefault("visible", True)
    kw.setdefault("clickable", tag in ("button", "a") or kw.get("type") in ("checkbox", "radio", "submit"))
    return Element(idx=idx, tag=tag, text=text, **kw)


def CB(idx: int, label: str, checked: bool = False, required: bool = False, **kw) -> Element:
    return E(idx, "input", "", type="checkbox", label=label, checked=checked, required=required, **kw)


def S(text: str = "", elements=None, step: int = 0, **kw) -> ScreenSnapshot:
    return ScreenSnapshot(step=step, url=kw.pop("url", "http://127.0.0.1/x"), text=text, elements=elements or [], **kw)


def LI(label: str, amount_text: str, **kw) -> LineItem:
    return LineItem(label=label, amount_text=amount_text, **kw)


def T(text: str, seconds: int) -> Timer:
    return Timer(text=text, seconds=seconds, selector="#t")


def D(text: str, did: str = "d0") -> Dialog:
    return Dialog(dialog_id=did, text=text)


# ----------------------------------------------------------------------------- servers
class _Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


@pytest.fixture(scope="session")
def fixture_server():
    """Serves tests/fixtures (guardrail and live-crawl test pages)."""
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_Quiet, directory=str(FIXTURES)))
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()
    httpd.server_close()


@pytest.fixture(scope="session")
def replica_server():
    from darkxray.replicas import ReplicaServer
    with ReplicaServer() as srv:
        yield srv


@pytest.fixture(scope="session")
def pw():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(pw):
    b = pw.chromium.launch()
    yield b
    b.close()


@pytest.fixture(scope="session")
def key_dir(tmp_path_factory):
    return tmp_path_factory.mktemp("keys")


@pytest.fixture(scope="session")
def audited(tmp_path_factory, replica_server, browser, key_dir):
    """Runs every replica in scripted and autonomous mode once; shared by e2e/API tests."""
    from darkxray.agent.flows import REPLICAS
    from darkxray.audit import audit_replica, build_scoreboard
    from darkxray.store import Store
    store = Store(tmp_path_factory.mktemp("runs"))
    reports = {}
    for mode in ("scripted", "auto"):
        for name in REPLICAS:
            reports[(name, mode)] = audit_replica(name, replica_server.base_url, browser, store, mode=mode, key_dir=key_dir)
    build_scoreboard(store)
    return store, reports
