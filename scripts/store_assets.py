"""Chrome Web Store graphics: `python scripts/store_assets.py` -> store/*.png

Screenshots are real captures of the extension running on the replica checkouts (1280x800).
Promo tiles are rendered from HTML in the site's design tokens.
"""
import re
from pathlib import Path

from playwright.sync_api import sync_playwright

from darkxray.replicas import ReplicaServer

ROOT = Path(__file__).resolve().parents[1]
EXT, OUT = ROOT / "extension", ROOT / "store"
MARK = (ROOT / "web" / "public" / "icon.svg").read_text()
FONTS = ROOT / "web" / "node_modules"

TILE = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: D; font-weight: 900; src: url("{d}"); }}
@font-face {{ font-family: T; font-weight: 100 900; src: url("{t}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{m}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{mx}"); unicode-range: U+20A0-20C0; }}
html,body {{ margin:0; width:{w}px; height:{h}px; background:#07090c; color:#e3ecee; overflow:hidden; font-family:T, sans-serif; }}
.wrap {{ position:absolute; inset:0; padding:{pad}px; display:flex; flex-direction:column; justify-content:center; gap:{gap}px; }}
.brand {{ display:flex; align-items:center; gap:{bg}px; font:900 {bs}px/1 D; text-transform:uppercase; letter-spacing:.02em; }}
.brand svg {{ width:{bs}px; height:{bs}px; }}
h1 {{ margin:0; font:900 {hs}px/.9 D; text-transform:uppercase; max-width:{hw}px; }}
.slip {{ position:absolute; right:{sr}px; top:50%; transform:translateY(-50%) rotate(-3deg); width:{sw}px; background:#f3efe6; color:#1c1a1f; padding:18px 18px 22px; font:400 {fs}px/1.6 M; display:{sd}; }}
.slip b {{ display:block; text-align:center; letter-spacing:.08em; margin-bottom:8px; }}
.r {{ display:flex; justify-content:space-between; }} .hl {{ background:#ffd60a; margin:0 -6px; padding:0 6px; }}
.tot {{ border-top:1px dashed #9c969f; margin-top:6px; padding-top:6px; font-weight:700; }}
.beam {{ position:absolute; top:0; bottom:0; right:{br}px; width:2px; background:#bff4ff; box-shadow:0 0 18px rgb(191 244 255/.6); display:{sd}; }}
p {{ margin:0; color:#9cb0b7; font-size:{ps}px; max-width:{pw}px; }}
</style></head><body><div class="beam"></div><div class="slip"><b>AUDITED BILL</b>
<div class="r"><span>Dark chocolate</span><span>₹170.00</span></div>
<div class="r hl"><span>Handling fee</span><span>₹11.00</span></div><div class="r hl"><span>Small cart fee</span><span>₹25.00</span></div>
<div class="r hl"><span>Rain fee</span><span>₹20.00</span></div><div class="r"><span>Pass (ticked for you)</span><span>₹29.00</span></div>
<div class="r tot"><span>To pay</span><span>₹255.00</span></div></div>
<div class="wrap"><div class="brand">{mark}<span>Zhapto</span></div><h1>{title}</h1><p>{sub}</p></div></body></html>"""


def tile(page, name, w, h, title, sub, big):
    files = {
        "d": FONTS / "@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2",
        "t": FONTS / "@fontsource-variable/schibsted-grotesk/files/schibsted-grotesk-latin-wght-normal.woff2",
        "m": FONTS / "@fontsource-variable/martian-mono/files/martian-mono-latin-wght-normal.woff2",
        "mx": FONTS / "@fontsource-variable/martian-mono/files/martian-mono-latin-ext-wght-normal.woff2",
    }
    html = TILE.format(**{k: v.as_uri() for k, v in files.items()}, w=w, h=h, mark=re.sub(r'<rect width="32" height="32"[^>]*/>', "", MARK),
                       title=title, sub=sub,
                       pad=72 if big else 28, gap=22 if big else 12, bg=14 if big else 8, bs=40 if big else 22,
                       hs=96 if big else 44, hw=760 if big else 400, ps=24 if big else 14, pw=640 if big else 380,
                       sr=110, sw=380, fs=15, sd="block" if big else "none", br=560)
    p = OUT / f"{name}.html"
    p.write_text(html)
    page.set_viewport_size({"width": w, "height": h})
    page.goto(p.as_uri())
    page.wait_for_timeout(400)
    page.screenshot(path=str(OUT / f"{name}.png"))
    p.unlink()


def main():
    OUT.mkdir(exist_ok=True)
    with ReplicaServer() as srv, sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(
            str(OUT / ".profile"), channel="chromium", headless=True, viewport={"width": 1280, "height": 800},
            args=[f"--disable-extensions-except={EXT}", f"--load-extension={EXT}"])
        page = ctx.new_page()
        settle = lambda: (page.wait_for_selector("zhapto-xray .panel .head"), page.wait_for_timeout(1500))

        page.goto(srv.base_url + "/zipkart/index.html"); settle()
        page.click("#nag-later")
        page.locator(".product-card", has_text="Dark Chocolate").get_by_role("button", name="Add").click()
        page.wait_for_url("**/cart.html"); settle(); page.click("#nag-later"); page.wait_for_timeout(900)
        page.screenshot(path=str(OUT / "screenshot-1-drip-and-sneaking.png"))

        page.goto(srv.base_url + "/learnpro/payment.html"); settle()
        page.screenshot(path=str(OUT / "screenshot-2-subscription-trap.png"))
        page.goto(srv.base_url + "/showtix/index.html"); settle()
        page.get_by_role("button", name="Book · ₹250").click(); page.wait_for_url("**/seats.html")
        page.get_by_role("button", name="Select seat A1").click()
        page.get_by_role("button", name="Proceed", exact=True).click(); page.wait_for_url("**/checkout.html"); settle()
        page.screenshot(path=str(OUT / "screenshot-3-shaming-and-untick.png"))

        page.goto(srv.base_url + "/learnpro/lead.html"); settle()
        page.screenshot(path=str(OUT / "screenshot-4-forced-consent.png"))

        page.goto(srv.base_url + "/fairmart/index.html"); settle()
        page.locator(".product-card", has_text="Toned Milk").get_by_role("button", name="Add").click()
        page.wait_for_url("**/cart.html"); settle()
        page.screenshot(path=str(OUT / "screenshot-5-fair-checkout.png"))

        tile(page, "promo-small-440x280", 440, 280, "Checkout x-ray", "Marks the 13 CCPA dark patterns and hidden fees.", False)
        tile(page, "promo-marquee-1400x560", 1400, 560, "See the bill before you pay it",
             "Marks the 13 CCPA dark patterns inside Indian checkouts and shows every fee that joined after the first price.", True)
        ctx.close()
    import shutil
    shutil.rmtree(OUT / ".profile", ignore_errors=True)
    for p in sorted(OUT.glob("*.png")):
        print(p.name)


if __name__ == "__main__":
    main()
