"""Record a real self-audit walk on the ZipKart replica with the extension, the way a shopper would on Zepto.

`python scripts/sample_self_audit.py` writes:
  web/public/samples/self-audit-zipkart.html  (the report the extension downloads, built by popup/report.js)
  web/public/samples/self-audit-zipkart.json
  web/public/guide/*.png                       (screens used on the /self-audit/ guide page)
  evidence/self-audit/*                        (the same files, kept as proof)

Each screen is captured from the browser, hashed with SHA-256 and handed to the same report builder the popup uses.
"""
import base64
import hashlib
import json
import shutil
from pathlib import Path

from playwright.sync_api import sync_playwright

from darkxray.replicas import ReplicaServer

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / "extension"
SAMPLES, GUIDE, PROOF = ROOT / "web/public/samples", ROOT / "web/public/guide", ROOT / "evidence/self-audit"


def main():
    for d in (SAMPLES, GUIDE, PROOF):
        d.mkdir(parents=True, exist_ok=True)
    with ReplicaServer() as srv, sync_playwright() as pw:
        profile = PROOF / ".profile"
        ctx = pw.chromium.launch_persistent_context(str(profile), channel="chromium", headless=True, viewport={"width": 1280, "height": 800},
                                                    args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
        sw = ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
        ext_id = sw.url.split("/")[2]
        shop = ctx.new_page()
        steps = []

        def settle():
            shop.wait_for_selector("zhapto-xray .panel .head")
            shop.wait_for_timeout(1400)
            if shop.locator("#nag-later").count() and shop.locator("#nag-later").is_visible():
                shop.click("#nag-later")
                shop.wait_for_timeout(700)

        def add(name):
            png = shop.screenshot(type="jpeg", quality=70)
            (GUIDE / f"{name}.jpg").write_bytes(png)
            data = sw.evaluate("""async (u) => { const [t] = await chrome.tabs.query({ url: u });
                                  return chrome.tabs.sendMessage(t.id, { type: 'zx:step' }); }""", shop.url)
            steps.append({"n": len(steps) + 1, **data, "shot": {"data": "data:image/jpeg;base64," + base64.b64encode(png).decode(),
                                                               "sha256": hashlib.sha256(png).hexdigest(), "bytes": len(png)}})

        shop.goto(srv.base_url + "/zipkart/index.html"); settle()
        add("1-product")
        shop.locator(".product-card", has_text="Dark Chocolate").get_by_role("button", name="Add").click()
        shop.wait_for_url("**/cart.html"); settle()
        add("2-cart")
        shop.click("text=Proceed to payment"); shop.wait_for_url("**/payment.html"); settle()
        add("3-payment")

        walk = {"site": "zipkart (replica)", "started_at": steps[0]["at"], "steps": steps}
        popup = ctx.new_page()
        tab_id = sw.evaluate("async (u) => (await chrome.tabs.query({ url: u }))[0].id", shop.url)
        popup.goto(f"chrome-extension://{ext_id}/popup/popup.html?tab={tab_id}")
        popup.evaluate("(w) => chrome.storage.session.set({ 'zx:walk': w })", walk)
        popup.reload(); popup.wait_for_selector(".walk__steps li")
        popup.set_viewport_size({"width": 380, "height": 1100})
        popup.locator("body").screenshot(path=str(GUIDE / "popup-walk.png"))
        report = popup.evaluate("(w) => ZhaptoReport.build(w, { version: chrome.runtime.getManifest().version, finished_at: w.steps[w.steps.length - 1].at })", walk)
        (SAMPLES / "self-audit-zipkart.html").write_text(report["html"], encoding="utf-8")
        (SAMPLES / "self-audit-zipkart.json").write_text(json.dumps(report["json"], indent=2, ensure_ascii=False), encoding="utf-8")
        rpt = ctx.new_page()
        rpt.set_viewport_size({"width": 1100, "height": 900})
        rpt.goto((SAMPLES / "self-audit-zipkart.html").as_uri()); rpt.wait_for_timeout(400)
        rpt.screenshot(path=str(GUIDE / "report.png"), full_page=False)
        ctx.close()
        shutil.rmtree(profile, ignore_errors=True)

    for f in [*SAMPLES.glob("self-audit-zipkart.*"), *GUIDE.glob("*")]:
        shutil.copy(f, PROOF / f.name)
    j = report["json"]
    print(json.dumps({"steps": len(j["steps"]), "found": [r["name"] for r in j["dark_pattern_checks"] if r["status"] == "found"],
                      "check": [r["name"] for r in j["dark_pattern_checks"] if r["status"] == "check"],
                      "price": {k: j["price_check"].get(k) for k in ("product_price", "items", "to_pay", "on_top")},
                      "sha256": [s["screenshot"]["sha256"][:16] for s in j["steps"]]}, indent=1, ensure_ascii=False))


if __name__ == "__main__":
    main()
