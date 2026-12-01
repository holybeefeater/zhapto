import json

import pytest
from fastapi.testclient import TestClient

from darkxray import cli
from darkxray.agent import flows
from darkxray.api import create_app


@pytest.fixture(scope="module")
def client(audited, key_dir):
    store, _ = audited
    return TestClient(create_app(store.root, key_dir))


def _any(audited, name="zipkart"):
    return audited[1][(name, "scripted")]


def test_health_and_patterns(client):
    assert client.get("/health").json()["status"] == "ok"
    pats = client.get("/patterns").json()
    assert len(pats) == 13 and pats[7]["id"] == "drip_pricing"


def test_audits_endpoints(client, audited):
    r = _any(audited)
    assert len(client.get("/audits").json()) == 8
    body = client.get(f"/audits/{r.audit_id}").json()
    assert body["drip"]["final_payable"] == 255
    assert "Screen-by-screen evidence" in client.get(f"/audits/{r.audit_id}/report").text
    shot = r.run.screens[0].screenshot.split("/")[-1]
    resp = client.get(f"/audits/{r.audit_id}/screens/{shot}")
    assert resp.status_code == 200 and resp.headers["content-type"] == "image/png"
    for url in ["/audits/nope", "/audits/nope/report", f"/audits/{r.audit_id}/screens/missing.png", "/audits/nope/screens/x.png"]:
        assert client.get(url).status_code == 404


def test_scoreboard_endpoints(client):
    rows = client.get("/scoreboard").json()
    assert rows[0]["target"] == "fairmart" and len(rows) == 4
    assert "Dark-Pattern Scoreboard" in client.get("/scoreboard.html").text


def test_certificate_endpoints(client, audited):
    store, _ = audited
    cert = store.certificate(_any(audited).audit_id)
    assert client.get(f"/certificates/{cert.certificate_id}").json()["bundle_root"] == cert.bundle_root
    assert client.get("/certificates/DXC-NOPE").status_code == 404
    assert client.get("/public-key").json()["public_key"] == cert.public_key
    ok = client.post("/certificates/verify", json={"certificate": cert.model_dump()}).json()
    assert ok == {"valid": True, "problems": [], "evidence_checked": True}
    forged = cert.model_dump() | {"verdict": "PASS"}
    bad = client.post("/certificates/verify", json={"certificate": forged, "check_evidence": False}).json()
    assert bad["valid"] is False and bad["evidence_checked"] is False
    assert client.post("/certificates/verify", json={"certificate": {"x": 1}}).status_code == 422


# ----------------------------------------------------------------------------- CLI
@pytest.fixture(autouse=True)
def shared_browser(request, monkeypatch):
    """Playwright's sync API cannot start twice in one process: hand the CLI the session browser."""
    from contextlib import contextmanager
    if "browser" not in request.fixturenames and not request.node.name.startswith("test_cli_"):
        return

    @contextmanager
    def _session(live=False):
        yield request.getfixturevalue("browser")
    monkeypatch.setattr(cli, "browser_session", _session)


def test_cli_patterns(capsys):
    assert cli.main(["patterns"]) == 0
    assert "Drip Pricing" in capsys.readouterr().out


def test_cli_audit_scoreboard_verify(tmp_path, capsys):
    runs, keys = tmp_path / "runs", tmp_path / "keys"
    assert cli.main(["--runs", str(runs), "--keys", str(keys), "audit", "--target", "fairmart", "--mode", "auto"]) == 0
    out = capsys.readouterr().out
    rows = json.loads(out[out.index("["):])
    assert rows[0]["verdict"] == "PASS" and rows[0]["grade"] == "A"
    assert cli.main(["--runs", str(runs), "scoreboard"]) == 0
    assert "FairMart" in capsys.readouterr().out
    cert = runs / rows[0]["audit_id"] / "certificate.json"
    pub = keys / "auditor_ed25519.pub"
    assert cli.main(["verify", str(cert), "--public-key", str(pub)]) == 0
    assert '"valid": true' in capsys.readouterr().out
    data = json.loads(cert.read_text())
    data["grade"] = "A+"
    forged = tmp_path / "forged.json"
    forged.write_text(json.dumps(data))
    assert cli.main(["verify", str(forged), "--run-dir", str(cert.parent)]) == 1


def test_cli_unknown_targets(tmp_path, capsys):
    assert cli.main(["--runs", str(tmp_path), "audit", "--target", "nope"]) == 2
    assert cli.main(["--runs", str(tmp_path), "live", "--name", "nope"]) == 2


def test_cli_live_against_local_page(tmp_path, fixture_server, monkeypatch, capsys):
    monkeypatch.setitem(flows.LIVE_TARGETS, "localshop", flows.Target(
        "localshop", "Local Shop", "Quick-commerce", fixture_server + "/live/urgent/index.html",
        "Live public page (partial audit)", source="live-public"))
    assert cli.main(["--runs", str(tmp_path / "r"), "--keys", str(tmp_path / "k"), "live", "--name", "localshop"]) == 0
    out = capsys.readouterr().out
    row = json.loads(out[out.index("["):])[0]
    assert row["status"].startswith("ok") and row["grade"] == "N/A" and "false_urgency" in row["patterns"]


def test_cli_servers_start(monkeypatch, tmp_path, capsys):
    import uvicorn
    from darkxray import replicas
    monkeypatch.setattr(replicas.ThreadingHTTPServer, "serve_forever", lambda self: None)
    assert cli.main(["serve-replicas", "--port", "0"]) == 0
    assert "Replicas at" in capsys.readouterr().out
    called = {}
    monkeypatch.setattr(uvicorn, "run", lambda app, host, port: called.update(host=host, port=port, app=app))
    assert cli.main(["--runs", str(tmp_path), "api", "--port", "8123"]) == 0
    assert called["port"] == 8123 and called["app"].title == "Dark-Pattern X-Ray API"
