"""Phone scanner end-to-end: the built site in a phone-sized Chromium, real on-device OCR, real service worker."""
from __future__ import annotations

import functools
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "web" / "out"
PHONE = ROOT / "tests" / "fixtures" / "phone"
SHOTS = ROOT / "evidence" / "scanner"
pytestmark = [pytest.mark.e2e, pytest.mark.skipif(not (OUT / "scan" / "index.html").exists(), reason="run `npm run build` in web/ first")]


class _H(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest": "application/manifest+json", ".js": "text/javascript", ".wasm": "application/wasm"}

    def log_message(self, *a):
        pass


@pytest.fixture(scope="module")
def site():
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(_H, directory=str(OUT)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{httpd.server_address[1]}"
    httpd.shutdown()


@pytest.fixture
def phone(browser):
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.errors = errors
    yield page
    ctx.close()


def wait_result(page):
    page.wait_for_selector("#scan-result", timeout=90000)
    return page.locator("#scan-result")


def test_upload_cart_screenshot_reads_and_checks_the_bill(phone, site):
    SHOTS.mkdir(parents=True, exist_ok=True)
    phone.goto(site + "/scan/")
    phone.set_input_files("input[type=file]:not([capture])", str(PHONE / "zipkart-cart.png"))
    r = wait_result(phone)
    text = r.inner_text()
    assert "Adds up: every line was checked against the total." in text
    assert "₹255" in text and "+₹85" in text
    for fee in ("Handling fee", "Small cart fee", "Rain fee"):
        assert phone.locator(".scan-line--fee", has_text=fee).count() == 1
    assert "basket sneaking" in text.lower()
    phone.screenshot(path=str(SHOTS / "scan-zipkart-cart.png"), full_page=True)
    assert phone.errors == []


def test_product_page_plus_cart_flags_drip_pricing(phone, site):
    phone.goto(site + "/scan/")
    phone.set_input_files("input[type=file]:not([capture])", [str(PHONE / "zipkart-product.png"), str(PHONE / "zipkart-cart.png")])
    text = wait_result(phone).inner_text()
    assert "Not on the product page: Handling fee, Small cart fee, Rain fee" in text
    assert "drip pricing" in text.lower()
    assert phone.locator(".checklist__row").count() == 13, "all 13 CCPA patterns are listed, not just the price"


def test_editing_a_line_recomputes(phone, site):
    phone.goto(site + "/scan/")
    phone.set_input_files("input[type=file]:not([capture])", str(PHONE / "fairmart-cart.png"))
    wait_result(phone)
    assert "Adds up" in phone.locator(".scan-check").inner_text()
    phone.get_by_label("Amount for Delivery fee").fill("40")
    assert "do not add up" in phone.locator(".scan-check").inner_text()
    phone.get_by_label("Amount for Delivery fee").fill("25")
    assert "Adds up after your edits." in phone.locator(".scan-check").inner_text()


def test_android_share_target_through_service_worker(phone, site):
    phone.goto(site + "/scan/")
    phone.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller !== null || (location.reload(), false)", timeout=15000)
    png = (PHONE / "showtix-checkout.png").read_bytes()
    # what Android's share sheet does: POST the screenshot to the manifest's share_target action
    phone.evaluate("""async (bytes) => {
        const fd = new FormData();
        fd.append('screenshots', new File([new Uint8Array(bytes)], 'showtix.png', { type: 'image/png' }));
        const r = await fetch('/scan/share', { method: 'POST', body: fd, redirect: 'manual' });
        return r.type;
    }""", list(png))
    phone.goto(site + "/scan/?shared=1")
    text = wait_result(phone).inner_text()
    assert "₹305.40" in text and "Convenience fee" in text
    assert phone.url.endswith("/scan/")
    SHOTS.mkdir(parents=True, exist_ok=True)
    phone.screenshot(path=str(SHOTS / "scan-shared-showtix.png"), full_page=True)


def test_screenshot_is_never_uploaded(phone, site):
    posts = []
    phone.on("request", lambda req: posts.append(req.url) if req.method != "GET" else None)
    phone.goto(site + "/scan/")
    phone.set_input_files("input[type=file]:not([capture])", str(PHONE / "learnpro-payment.png"))
    text = wait_result(phone).inner_text()
    assert "subscription trap" in text.lower() and "saas billing" in text.lower()
    assert posts == [], posts


def test_scan_another_bill_goes_back_to_the_top(phone, site):
    phone.goto(site + "/scan/")
    phone.set_input_files("input[type=file]:not([capture])", str(PHONE / "fairmart-cart.png"))
    wait_result(phone)
    phone.get_by_role("button", name="Scan another bill").scroll_into_view_if_needed()
    assert phone.evaluate("scrollY") > 400
    phone.get_by_role("button", name="Scan another bill").click()
    phone.wait_for_function("scrollY < 10", timeout=5000)
    assert phone.get_by_role("button", name="Choose screenshots").is_visible()
