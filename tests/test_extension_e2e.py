"""End-to-end: load the real MV3 extension into Chromium and shop the replica checkouts with it.

Covers the four extension features the user asked for: x-ray overlay, drip-delta meter,
one-click untick, and local evidence (popup page renders; JSON export is exercised via messaging).
"""
from __future__ import annotations

import re
from pathlib import Path

import pytest

EXT = Path(__file__).resolve().parents[1] / "extension"
SHOTS = Path(__file__).resolve().parents[1] / "evidence" / "extension"
pytestmark = pytest.mark.e2e


@pytest.fixture(scope="module")
def ext_ctx(pw, tmp_path_factory):
    ctx = pw.chromium.launch_persistent_context(
        str(tmp_path_factory.mktemp("profile")), channel="chromium", headless=True,
        viewport={"width": 1280, "height": 900},
        args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"],
    )
    sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker", timeout=15000)
    ctx.ext_id = sw.url.split("/")[2]
    SHOTS.mkdir(parents=True, exist_ok=True)
    yield ctx
    ctx.close()


def panel(page):
    page.wait_for_selector("zhapto-xray .panel .head", timeout=10000)
    page.wait_for_timeout(900)  # debounce for late modals / re-renders
    return page.locator("zhapto-xray .panel")


def found(page) -> set[str]:
    return set(panel(page).locator(".item").evaluate_all("els => els.map(e => e.dataset.key)"))


def test_zipkart_overlay_meter_untick_nagging_timer(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    base = replica_server.base_url + "/zipkart/"
    page.goto(base + "index.html")
    landing = found(page)
    assert {"disguised_advertisement", "interface_interference", "false_urgency"} <= landing
    assert page.locator("zhapto-xray .mark").count() >= 3  # marks drawn on the page

    # dismiss the nag the way a shopper would, then add the ₹170 item: the first price is captured
    page.click("#nag-later")
    page.locator(".product-card", has_text="Dark Chocolate").get_by_role("button", name="Add").click()
    page.wait_for_url("**/cart.html")
    cart = found(page)
    assert {"drip_pricing", "basket_sneaking", "confirm_shaming", "interface_interference"} <= cart
    meter = panel(page).locator(".meter").inner_text()
    assert "₹170" in meter and "₹255" in meter and "₹56 of fees was not on the product page" in meter
    page.screenshot(path=str(SHOTS / "zipkart_cart_overlay.png"))

    # one-click untick removes the pre-ticked ₹29 pass
    panel(page).get_by_role("button", name=re.compile(r"Untick 1 add-on")).click()
    page.wait_for_timeout(1200)
    assert page.is_checked("#zippass") is False
    assert "₹226" in panel(page).locator(".meter").inner_text()

    # third page view with the same notification prompt -> nagging
    page.click("#nag-later")
    page.get_by_role("button", name="Proceed to payment").click()
    page.wait_for_url("**/payment.html")
    assert "nagging" in found(page)

    # back on the landing page the "deal" countdown has restarted -> false urgency confirmed
    page.goto(base + "index.html")
    page.wait_for_timeout(1500)
    marks = page.locator("zhapto-xray .mark--false_urgency")
    assert marks.count() >= 1 and "mark--review" not in (marks.first.get_attribute("class") or "")
    page.close()


def test_showtix_unticks_donation_and_protection(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    base = replica_server.base_url + "/showtix/"
    page.goto(base + "index.html")
    assert {"rogue_malware", "false_urgency"} <= found(page)
    page.get_by_role("button", name="Book · ₹250").click()
    page.wait_for_url("**/seats.html")
    page.get_by_role("button", name="Select seat A1").click()
    page.get_by_role("button", name="Proceed", exact=True).click()
    page.wait_for_url("**/checkout.html")
    assert {"drip_pricing", "basket_sneaking", "confirm_shaming", "interface_interference"} <= found(page)
    page.screenshot(path=str(SHOTS / "showtix_checkout_overlay.png"))
    panel(page).get_by_role("button", name=re.compile(r"Untick 2 add-ons")).click()
    page.wait_for_timeout(1200)
    assert "₹285.4" in panel(page).locator(".meter").inner_text()  # 305.40 - ₹1 donation - ₹19 protection
    page.close()


def test_learnpro_lead_form_flags_forced_action_and_trick_question(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    page.goto(replica_server.base_url + "/learnpro/lead.html")
    assert {"forced_action", "trick_question"} <= found(page)
    page.close()


def test_fairmart_control_is_clean(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    base = replica_server.base_url + "/fairmart/"
    page.goto(base + "index.html")
    assert found(page) == set()
    page.locator(".product-card", has_text="Toned Milk").get_by_role("button", name="Add").click()
    page.wait_for_url("**/cart.html")
    assert found(page) == set()
    assert "Every fee was on the product page" in panel(page).locator(".meter").inner_text()
    page.screenshot(path=str(SHOTS / "fairmart_clean.png"))
    page.close()


def test_popup_renders_and_never_runs_on_extension_pages(ext_ctx):
    page = ext_ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"chrome-extension://{ext_ctx.ext_id}/popup/popup.html")
    page.wait_for_timeout(800)
    assert "Open a shopping page" in page.inner_text("body") and errors == []
    page.close()


def test_evidence_export_payload(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    page.goto(replica_server.base_url + "/learnpro/payment.html")
    panel(page)
    sw = ext_ctx.service_workers[0]
    evidence = sw.evaluate("""async (url) => {
        const [tab] = await chrome.tabs.query({ url: url + '*' });
        return chrome.tabs.sendMessage(tab.id, { type: 'zx:evidence' });
    }""", replica_server.base_url + "/learnpro/payment.html")
    pats = {f["pattern"] for f in evidence["findings"]}
    assert {"subscription_trap", "saas_billing"} <= pats
    assert evidence["standard"].startswith("CCPA") and "not a legal finding" in evidence["note"]
    # the 13 patterns are reported row by row, separately from the price check
    rows = evidence["dark_pattern_checks"]
    assert [r["annexure"] for r in rows] == list(range(1, 14))
    by = {r["pattern"]: r for r in rows}
    assert by["subscription_trap"]["status"] == "found" and by["subscription_trap"]["evidence"]
    assert by["rogue_malware"]["status"] == "clear" and by["rogue_malware"]["checked"]
    assert "price_check" in evidence
    page.close()


def test_panel_lists_all_13_checks(ext_ctx, replica_server):
    page = ext_ctx.new_page()
    page.goto(replica_server.base_url + "/zipkart/index.html")
    panel(page)
    checks = page.locator("zhapto-xray .panel .checks")
    assert "all 13 ccpa checks" in checks.locator("summary").inner_text().lower()
    checks.locator("summary").click()
    assert checks.locator(".check").count() == 13
    page.close()
