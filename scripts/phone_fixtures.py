"""Phone screenshots of the replica checkouts (390x844 @3x, like a real phone) for the scanner tests."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from darkxray.replicas import ReplicaServer

OUT = Path(__file__).resolve().parents[1] / "tests" / "fixtures" / "phone"

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with ReplicaServer() as srv, sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3, is_mobile=True, has_touch=True)
        pg = ctx.new_page()
        base = srv.base_url
        pg.goto(base + "/zipkart/index.html"); pg.wait_for_timeout(400); pg.click("#nag-later")
        pg.screenshot(path=str(OUT / "zipkart-product.png"))
        pg.locator(".product-card", has_text="Dark Chocolate").get_by_role("button", name="Add").click()
        pg.wait_for_url("**/cart.html"); pg.wait_for_timeout(400); pg.click("#nag-later")
        pg.locator("#bill").scroll_into_view_if_needed(); pg.wait_for_timeout(200)
        pg.screenshot(path=str(OUT / "zipkart-cart.png"))
        pg.goto(base + "/showtix/index.html"); pg.get_by_role("button", name="Book · ₹250").click()
        pg.get_by_role("button", name="Select seat A1").click(); pg.get_by_role("button", name="Proceed", exact=True).click()
        pg.wait_for_url("**/checkout.html"); pg.locator("#lines").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        pg.screenshot(path=str(OUT / "showtix-checkout.png"))
        pg.goto(base + "/fairmart/index.html"); pg.locator(".product-card", has_text="Toned Milk").get_by_role("button", name="Add").click()
        pg.wait_for_url("**/cart.html"); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / "fairmart-cart.png"))
        pg.goto(base + "/learnpro/payment.html"); pg.wait_for_timeout(300); pg.screenshot(path=str(OUT / "learnpro-payment.png"))
        b.close()
    for f in sorted(OUT.glob("*.png")): print(f.name)

if __name__ == "__main__":
    main()
