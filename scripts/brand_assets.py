"""Brand rasters from web/public/icon.svg: `python scripts/brand_assets.py`

Writes the extension icons (16-128), the PWA icons (192, 512, maskable, apple-touch) and web/public/share-card.png.
Below 48px the Z's lines blur into grey, so the small icons fill the Z solid white.
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SVG = (ROOT / "web" / "public" / "icon.svg").read_text()
SOLID = SVG.replace('fill="url(#l)"', 'fill="#FFFFFF"')
FONTS = ROOT / "web" / "node_modules" / "@fontsource-variable"


def icon_html(svg: str, size: int, pad: float = 0) -> str:
    inner = size - 2 * round(size * pad)
    svg = svg.replace("<svg ", '<svg width="100%" height="100%" ')
    return (f'<html><body style="margin:0;width:{size}px;height:{size}px;background:#0B0B0C;display:grid;place-items:center">'
            f'<div style="width:{inner}px;height:{inner}px">{svg}</div></body></html>')


OG = """<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: D; font-weight: 100 900; font-stretch: 50% 150%; src: url("{d}"); }}
@font-face {{ font-family: T; font-weight: 100 900; src: url("{t}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{m}"); }}
@font-face {{ font-family: M; font-weight: 100 900; src: url("{mx}"); unicode-range: U+20A0-20C0; }}
html,body {{ margin:0; width:1200px; height:630px; background:#F1F1EE; color:#0B0B0C; overflow:hidden; font-family:T; }}
.field {{ position:absolute; top:0; right:0; bottom:0; width:430px; background:repeating-linear-gradient(90deg,#0B0B0C 0 3px,transparent 3px 6px); }}
.code {{ position:absolute; top:0; right:0; bottom:0; width:430px; font:900 34px/1 D; font-stretch:125%; text-transform:uppercase;
        color:transparent; background:repeating-linear-gradient(90deg,#F1F1EE 0 3px,#0B0B0C 3px 6px); -webkit-background-clip:text; background-clip:text; }}
.code div {{ position:absolute; left:34px; right:34px; display:flex; justify-content:space-between; }}
.dec {{ position:absolute; top:0; bottom:0; right:150px; width:150px; background:repeating-linear-gradient(90deg,transparent 0 3px,#0B0B0C 3px 6px);
       background-position:-{decx}px 0; border-inline:4px solid #FF3B1F; }}
.wrap {{ position:absolute; left:64px; top:56px; bottom:56px; width:640px; display:flex; flex-direction:column; justify-content:space-between; }}
.brand {{ display:flex; align-items:center; gap:14px; font:900 34px/1 D; font-stretch:150%; }}
.brand svg {{ width:40px; height:40px; }}
h1 {{ margin:0; font:900 76px/.86 D; font-stretch:150%; text-transform:uppercase; letter-spacing:-.02em;
      background:repeating-linear-gradient(180deg,#0B0B0C 0 3px,transparent 3px 6px); -webkit-background-clip:text; background-clip:text; color:transparent; }}
p {{ margin:0; font:500 24px/1.35 T; color:#0B0B0C; }} p b {{ font-family:M; background:#FF3B1F; padding:0 4px; }}
</style></head><body><div class="field"></div><div class="code">
<div style="top:150px"><span>Handling</span><span>₹11</span></div><div style="top:230px"><span>Small cart</span><span>₹25</span></div>
<div style="top:310px"><span>Rain fee</span><span>₹20</span></div><div style="top:390px"><span>Pass</span><span>₹29</span></div></div>
<div class="dec"></div>
<div class="wrap"><div class="brand">{mark}<span>ZHAPTO</span></div><h1>The price is an optical illusion.</h1>
<p>₹170 on the card, <b>₹255</b> at payment. A dark-pattern scanner for Indian checkouts.</p></div></body></html>"""


def main():
    ext, pub = ROOT / "extension" / "icons", ROOT / "web" / "public"
    jobs = [(ext / f"icon{s}.png", s, SOLID if s < 48 else SVG, 0) for s in (16, 32, 48, 128)]
    jobs += [(pub / "icons" / "icon-192.png", 192, SVG, 0), (pub / "icons" / "icon-512.png", 512, SVG, 0),
             (pub / "icons" / "icon-maskable-512.png", 512, SVG, .12), (pub / "icons" / "apple-touch-icon.png", 180, SVG, .08)]
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for path, size, svg, pad in jobs:
            pg = b.new_page(viewport={"width": size, "height": size})
            pg.set_content(icon_html(svg, size, pad))
            pg.screenshot(path=str(path), omit_background=False)
            pg.close()
            print(path.relative_to(ROOT))
        files = {"d": FONTS / "anybody/files/anybody-latin-wdth-normal.woff2",
                 "t": FONTS / "familjen-grotesk/files/familjen-grotesk-latin-wght-normal.woff2",
                 "m": FONTS / "martian-mono/files/martian-mono-latin-wght-normal.woff2",
                 "mx": FONTS / "martian-mono/files/martian-mono-latin-ext-wght-normal.woff2"}
        html = OG.format(**{k: v.as_uri() for k, v in files.items()}, mark=SVG, decx=3)
        tmp = ROOT / "web" / ".og.html"
        tmp.write_text(html)
        pg = b.new_page(viewport={"width": 1200, "height": 630})
        pg.goto(tmp.as_uri()); pg.wait_for_timeout(500)
        pg.screenshot(path=str(pub / "share-card.png"))
        tmp.unlink()
        print("web/public/share-card.png")
        b.close()


if __name__ == "__main__":
    main()
