"""Capture one example per CCPA pattern from the replica checkouts, with the real extension marking it.

`python scripts/pattern_gallery.py` -> web/public/examples/replica/<pattern>.jpg and a manifest of what the
extension reported on that screen. These are the "proof" half of /patterns/; real-app screenshots sit beside them.
"""
import json
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

from darkxray.replicas import ReplicaServer

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"
OUT = ROOT / "web/public/examples/replica"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {}
    with ReplicaServer() as srv, sync_playwright() as pw:
        prof = OUT / ".profile"
        ctx = pw.chromium.launch_persistent_context(str(prof), channel="chromium", headless=True, viewport={"width": 1280, "height": 800},
                                                    args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        page = ctx.new_page()
        base = srv.base_url

        def settle(dismiss=True):
            page.wait_for_selector("zhapto-xray .panel .head")
            page.wait_for_timeout(1300)
            if dismiss and page.locator("#nag-later").count() and page.locator("#nag-later").is_visible():
                page.click("#nag-later"); page.wait_for_timeout(700)

        def status():
            return sw.evaluate("""async (u) => { const [t] = await chrome.tabs.query({ url: u });
                                   return chrome.tabs.sendMessage(t.id, { type: 'zx:status' }); }""", page.url)

        def shot(pattern):
            mark = page.locator(f"zhapto-xray .mark--{pattern}").first
            if mark.count():
                box = mark.bounding_box()
                if box:
                    page.evaluate("(y) => window.scrollBy(0, y)", box["y"] - 240)
                    page.wait_for_timeout(300)
            else:
                page.evaluate("window.scrollTo(0, 0)")
                page.wait_for_timeout(200)
            f = next((x for x in status()["findings"] if x["pattern"] == pattern), None)
            assert f, f"extension did not report {pattern} on {page.url}"
            page.screenshot(path=str(OUT / f"{pattern}.jpg"), type="jpeg", quality=82)
            manifest[pattern] = {"page": page.url.replace(base, ""), "evidence": f["evidence"], "confirmed": f["confirmed"], "marked": bool(mark.count())}
            print(f"{pattern:26} {'mark' if mark.count() else 'panel'}  {f['evidence'][:70]}")

        # ZipKart: grocery checkout
        page.goto(base + "/zipkart/index.html"); settle()
        shot("disguised_advertisement"); shot("false_urgency")
        page.locator(".product-card", has_text="Dark Chocolate").get_by_role("button", name="Add").click()
        page.wait_for_url("**/cart.html"); settle()
        shot("basket_sneaking"); shot("confirm_shaming"); shot("interface_interference"); shot("drip_pricing")
        page.click("text=Proceed to payment"); page.wait_for_url("**/payment.html"); settle(dismiss=False)
        shot("nagging")
        # ShowTix: ticketing
        page.goto(base + "/showtix/index.html"); settle()
        shot("rogue_malware")
        # LearnPro: ed-tech
        page.goto(base + "/learnpro/index.html"); settle()
        page.locator("text=Enrol now").first.click(); page.wait_for_url("**/lead.html"); settle()
        shot("forced_action"); shot("trick_question")
        page.fill("[name=student_name]", "Test Auditor"); page.fill("[name=mobile]", "9000000000")
        page.check("[name=consent_marketing]")
        page.locator("text=View fee").first.click(); page.wait_for_url("**/checkout.html"); settle()
        shot("bait_and_switch")
        page.locator("text=Continue to payment").first.click(); page.wait_for_url("**/payment.html"); settle()
        shot("subscription_trap"); shot("saas_billing")
        ctx.close()
        shutil.rmtree(prof, ignore_errors=True)
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1, ensure_ascii=False), encoding="utf-8")
    every = {p["id"] for p in json.loads((ROOT / "web/src/data/site.json").read_text())["patterns"]}
    missing = sorted(every - set(manifest))
    print("missing:", missing or "none")


if __name__ == "__main__":
    main()
