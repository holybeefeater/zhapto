import type { Metadata } from "next";
import { Download } from "lucide-react";
import fs from "node:fs";
import path from "node:path";

const ZIP = path.join(process.cwd(), "public", "zhapto-extension.zip");
const SIZE = fs.existsSync(ZIP) ? `${Math.max(1, Math.round(fs.statSync(ZIP).size / 1024))} KB` : "size pending";

export const metadata: Metadata = {
  title: "Chrome and Brave extension",
  description: "Zhapto marks dark patterns inside Indian checkouts, tracks the first price against the final bill and keeps everything in your browser.",
};

/** Set NEXT_PUBLIC_CWS_URL in Vercel once the Chrome Web Store listing is approved. */
const STORE = process.env.NEXT_PUBLIC_CWS_URL || "";

const SITES = ["Zepto", "Blinkit", "Swiggy Instamart", "BigBasket", "BookMyShow", "District", "Physics Wallah", "Unacademy", "upGrad"];

export default function Extension() {
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Zhapto extension for Chrome and Brave</h1>
        <p className="lede muted">
          It marks the 13 CCPA dark patterns on the checkout you are using, keeps the first price next to the bill, and unticks
          sneaked add-ons when you press the button. Version 1.0, {SIZE}, no account.
        </p>
        <div className="hero__actions">
          {STORE
            ? <a className="btn btn--primary" href={STORE}><Download aria-hidden="true" />Get the extension</a>
            : <a className="btn btn--primary" href="/zhapto-extension.zip" download><Download aria-hidden="true" />Get the extension</a>}
          <a className="btn btn--ghost" href="/self-audit/">Audit a checkout with your account</a>
          <a className="btn btn--ghost" href="https://github.com/holybeefeater/zhapto/tree/main/extension">Read the source</a>
        </div>
      </section>

      {STORE ? (
        <section className="section" aria-labelledby="install-h">
          <div className="wrap" style={{ display: "grid", gap: 32 }}>
            <h2 className="display h2" id="install-h">Install from the Chrome Web Store</h2>
            <ol className="seq">
              <li><span className="n">1</span><b>Open the listing</b><span className="muted">Chrome and Brave both install from the Chrome Web Store.</span></li>
              <li><span className="n">2</span><b>Add to Chrome</b><span className="muted">Brave shows the same button; confirm the permissions prompt.</span></li>
              <li><span className="n">3</span><b>Pin the icon</b><span className="muted">From the puzzle-piece menu in the toolbar.</span></li>
              <li><span className="n">4</span><b>Open a checkout</b><span className="muted">The panel appears on the nine supported apps.</span></li>
            </ol>
            <p className="notice">Prefer to read the code first? <a className="link" href="/zhapto-extension.zip" download>Download the same build as a zip</a> and load it unpacked.</p>
          </div>
        </section>
      ) : (
      <section className="section" aria-labelledby="install-h">
        <div className="wrap" style={{ display: "grid", gap: 32 }}>
          <h2 className="display h2" id="install-h">Install in four steps</h2>
          <ol className="seq">
            <li><span className="n">1</span><b>Unzip the file</b><span className="muted">You get a folder called <span className="code">zhapto-extension</span>.</span></li>
            <li><span className="n">2</span><b>Open extensions</b><span className="muted">Chrome: <span className="code">chrome://extensions</span>. Brave: <span className="code">brave://extensions</span>.</span></li>
            <li><span className="n">3</span><b>Turn on Developer mode</b><span className="muted">The switch is at the top right of the page.</span></li>
            <li><span className="n">4</span><b>Load unpacked</b><span className="muted">Choose the folder. Pin the Zhapto icon, then open a checkout.</span></li>
          </ol>
          <p className="notice">Zhapto is not on the Chrome Web Store yet, so it installs from the file. Chrome may remind you that a developer-mode extension is on; that is normal for an unpacked install.</p>
        </div>
      </section>
      )}

      <section className="section" aria-labelledby="perm-h">
        <div className="wrap band__grid" style={{ alignItems: "start" }}>
          <div style={{ display: "grid", gap: 18 }}>
            <h2 className="display h2" id="perm-h">Permissions and privacy</h2>
            <p className="lede muted">Zhapto runs on nine apps by default. On any other shop you can let it in for that one site, from the toolbar button.</p>
            <div className="chips">{SITES.map((s) => <span key={s} className="chip">{s}</span>)}</div>
          </div>
          <dl className="kv" style={{ fontSize: "1rem" }}>
            <dt>Reads</dt><dd>The checkout page you have open on those sites</dd>
            <dt>Stores</dt><dd>The first price you saw, in this browser session only</dd>
            <dt>Sends</dt><dd>Nothing. No server, no analytics, no account</dd>
            <dt>Evidence</dt><dd>A screenshot and a JSON file saved to your Downloads when you ask</dd>
            <dt>Acts</dt><dd>Unticks add-ons only when you press the button; never pays</dd>
          </dl>
        </div>
      </section>
    </>
  );
}
