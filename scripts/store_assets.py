"""Chrome Web Store graphics: `python scripts/store_assets.py` -> store/*.png

Screenshots are real captures of the extension running on the replica checkouts (1280x800).
Promo tiles are rendered from HTML in the site's "Interference" tokens (DESIGN.md).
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
@font-face {{ font-family: D; font-weight: 100 900; font-stretch: 50% 150%; src: url("{d}"); }}
@font-face {{ font-family: T; font-weight: 100 900; src: url("{t}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{m}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{mx}"); unicode-range: U+20A0-20C0; }}
html,body {{ margin:0; width:{w}px; height:{h}px; background:#F1F1EE; color:#0B0B0C; overflow:hidden; font-family:T, sans-serif; }}
.field {{ position:absolute; top:0; right:0; bottom:0; width:{fw}px; background:repeating-linear-gradient(90deg,#0B0B0C 0 3px,transparent 3px 6px); }}
.code {{ position:absolute; top:0; right:0; bottom:0; width:{fw}px; font:900 {cs}px/1 D; font-stretch:125%; text-transform:uppercase; color:transparent;
        background:repeating-linear-gradient(90deg,#F1F1EE 0 3px,#0B0B0C 3px 6px); -webkit-background-clip:text; background-clip:text; }}
.code div {{ white-space:nowrap; position:absolute; left:{cp}px; right:{cp}px; display:flex; justify-content:space-between; }}
.dec {{ position:absolute; top:0; bottom:0; left:{dl}px; width:{dw}px; border-inline:4px solid #D4FF3A;
       background:repeating-linear-gradient(90deg,transparent 0 3px,#0B0B0C 3px 6px); background-position:-{dx}px 0; }}
.wrap {{ position:absolute; left:{pad}px; top:0; bottom:0; width:{ww}px; display:flex; flex-direction:column; justify-content:center; gap:{gap}px; }}
.brand {{ display:flex; align-items:center; gap:{bg}px; font:900 {bs}px/1 D; font-stretch:150%; text-transform:uppercase; }}
.brand svg {{ width:{bs}px; height:{bs}px; }}
h1 {{ margin:0; font:900 {hs}px/.86 D; font-stretch:150%; text-transform:uppercase; letter-spacing:-.02em;
      background:repeating-linear-gradient(180deg,#0B0B0C 0 {sp}px,transparent {sp}px {sp2}px); -webkit-background-clip:text; background-clip:text; color:transparent; }}
p {{ margin:0; font-size:{ps}px; line-height:1.35; font-weight:500; }}
</style></head><body><div class="field"></div><div class="code">
<div style="top:22%"><span>Handling</span><span>₹11</span></div><div style="top:38%"><span>Small cart</span><span>₹25</span></div>
<div style="top:54%"><span>Rain fee</span><span>₹20</span></div><div style="top:70%"><span>Pass</span><span>₹29</span></div></div>
<div class="dec"></div>
<div class="wrap"><div class="brand">{mark}<span>Zhapto</span></div><h1>{title}</h1><p>{sub}</p></div></body></html>"""


def tile(page, name, w, h, title, sub, big):
    f = FONTS / "@fontsource-variable"
    files = {
        "d": f / "anybody/files/anybody-latin-wdth-normal.woff2",
        "t": f / "familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2",
        "m": f / "martian-mono/files/martian-mono-latin-wght-normal.woff2",
        "mx": f / "martian-mono/files/martian-mono-latin-ext-wght-normal.woff2",
    }
    fw = 500 if big else 150
    dw = 170 if big else 54
    dl = w - fw + (fw - dw) // 2
    html = TILE.format(**{k: v.as_uri() for k, v in files.items()}, w=w, h=h, mark=MARK, title=title, sub=sub,
                       fw=fw, cs=40 if big else 11, cp=40 if big else 10, dl=dl, dw=dw, dx=(dl + 4 - (w - fw) + 3) % 6,
                       pad=72 if big else 24, ww=(w - fw - 120) if big else (w - fw - 40), gap=26 if big else 12,
                       bg=14 if big else 8, bs=40 if big else 22, hs=84 if big else 34, sp=3 if big else 2, sp2=6 if big else 4,
                       ps=24 if big else 13)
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

        tile(page, "promo-small-440x280", 440, 280, "Decode the bill", "Marks the 13 CCPA dark patterns and hidden fees.", False)
        tile(page, "promo-marquee-1400x560", 1400, 560, "The price is an optical illusion",
             "Marks the 13 CCPA dark patterns inside Indian checkouts and shows every fee that joined after the first price.", True)
        ctx.close()
    import shutil
    shutil.rmtree(OUT / ".profile", ignore_errors=True)
    for p in sorted(OUT.glob("*.png")):
        print(p.name)


if __name__ == "__main__":
    main()
