"""Guardrails G1-G4 in a real browser, and the read-only live crawler against local servers."""
import pytest

from darkxray.agent.flows import Target
from darkxray.agent.live import robots_allows
from darkxray.agent.policy import AgentState, GuardrailViolation, HeuristicPolicy, ScriptedPolicy, Step
from darkxray.agent.runner import AgentRunner
from darkxray.audit import audit_live
from darkxray.models import FlowRun
from darkxray.store import Store
from darkxray.taxonomy import PatternId as P

pytestmark = pytest.mark.e2e


@pytest.fixture
def page(browser):
    ctx = browser.new_context()
    p = ctx.new_page()
    yield p
    ctx.close()


def test_g1_act_refuses_pay_button_and_page_is_not_paid(page, fixture_server, tmp_path):
    runner = AgentRunner(page, tmp_path, ["127.0.0.1"])
    page.goto(fixture_server + "/guard/pay.html")
    snap = runner.observe(0, "pay")
    pay = next(e for e in snap.elements if e.display_text.startswith("Pay"))
    from darkxray.agent.policy import Action
    with pytest.raises(GuardrailViolation, match="G1"):
        runner.act(Action("click", pay.idx), snap, AgentState(), FlowRun(target="t", start_url="x"))
    assert page.get_attribute("body", "data-paid") is None


def test_g1_runner_stops_on_payment_screen(page, fixture_server, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"]).run("t", fixture_server + "/guard/pay.html", HeuristicPolicy(), "auto")
    assert run.reached_payment and run.final_price.amount == 100 and page.get_attribute("body", "data-paid") is None


def test_g2_offsite_link_blocked(page, fixture_server, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"]).run("t", fixture_server + "/guard/offsite.html", HeuristicPolicy(), "auto")
    assert any("G2" in b for b in run.blocked_actions) and "G2" in run.stop_reason


def test_g2_js_navigation_aborted_by_route(page, fixture_server, tmp_path):
    runner = AgentRunner(page, tmp_path, ["127.0.0.1"], max_steps=2)
    run = runner.run("t", fixture_server + "/guard/jsnav.html", HeuristicPolicy(), "auto")
    assert any("G2 blocked navigation" in b for b in run.blocked_actions)
    assert "evil.example.org" not in page.url  # navigation aborted before any request left the machine


def test_g2_start_url_outside_allowlist(page, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"]).run("t", "https://example.org/", HeuristicPolicy())
    assert run.status == "error" and "G2" in run.stop_reason and not run.screens


def test_g3_step_budget(page, fixture_server, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"], max_steps=2).run("t", fixture_server + "/guard/a1.html", HeuristicPolicy())
    assert len(run.screens) == 2 and "G3" in run.stop_reason


def test_dead_end_and_modal_escape(page, fixture_server, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"]).run("t", fixture_server + "/guard/modal.html", HeuristicPolicy())
    assert "Escape" in run.screens[0].action_taken and run.stop_reason == "no further action"
    assert run.screens[-1].url.endswith("dead.html")


def test_scripted_missing_target_stops_cleanly(page, fixture_server, tmp_path):
    run = AgentRunner(page, tmp_path, ["127.0.0.1"]).run("t", fixture_server + "/guard/dead.html",
                                                          ScriptedPolicy([[Step("click", text="^Buy$")]]))
    assert "not found" in run.stop_reason and len(run.screens) == 1


# ----------------------------------------------------------------------------- live crawler (G4)
def _robots(status, body=""):
    return lambda url: (status, body)


def test_robots_rules():
    assert robots_allows("https://x.in/a", _robots(200, "User-agent: *\nAllow: /"))[0]
    assert not robots_allows("https://x.in/private/a", _robots(200, "User-agent: *\nDisallow: /private/"))[0]
    assert robots_allows("https://x.in/a", _robots(404))[0]
    assert not robots_allows("https://x.in/a", _robots(503))[0]

    def boom(url):
        raise OSError("dns")
    ok, why = robots_allows("https://x.in/a", boom)
    assert not ok and "unreachable" in why


def _live(fixture_server, path, name="localshop"):
    return Target(name, "Local Shop", "Quick-commerce", fixture_server + path, "Live public page (partial audit)",
                  source="live-public")


@pytest.mark.parametrize("path,status", [("/live/ok/index.html", "ok (HTTP 200)"),
                                         ("/live/missing/", "blocked (HTTP 404)"),
                                         ("/live/empty/index.html", "empty page")])
def test_live_statuses(browser, fixture_server, tmp_path, key_dir, path, status):
    r = audit_live("localshop", browser, Store(tmp_path), key_dir=key_dir, fetch=_robots(404),
                   target=_live(fixture_server, path))
    assert r.run.status.startswith(status) and r.partial and r.grade == "N/A" and r.verdict == "INCONCLUSIVE"
    d = Store(tmp_path).run_dir(r.audit_id)
    assert (d / "manifest.json").exists() and not (d / "certificate.json").exists()


def test_live_page_level_findings_are_reported(browser, fixture_server, tmp_path, key_dir):
    r = audit_live("localshop", browser, Store(tmp_path), key_dir=key_dir, fetch=_robots(404),
                   target=_live(fixture_server, "/live/urgent/index.html"))
    f = [x for x in r.findings if x.pattern == P.FALSE_URGENCY]
    assert f and f[0].confirmed and "resets on reload" in f[0].evidence


def test_live_robots_disallowed_does_not_load(browser, fixture_server, tmp_path, key_dir):
    r = audit_live("localshop", browser, Store(tmp_path), key_dir=key_dir,
                   fetch=_robots(200, "User-agent: *\nDisallow: /"), target=_live(fixture_server, "/live/ok/index.html"))
    assert r.run.status == "robots-disallowed" and r.run.screens == []


def test_live_navigation_error(browser, tmp_path, key_dir):
    t = Target("dead", "Dead", "x", "http://127.0.0.1:9/", "partial", source="live-public")
    r = audit_live("dead", browser, Store(tmp_path), key_dir=key_dir, fetch=_robots(404), target=t)
    assert r.run.status == "error" and "navigation failed" in r.run.stop_reason
