import type { Metadata } from "next";
import { Download } from "lucide-react";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const metadata: Metadata = {
  title: "Zhapto for Android",
  description: "Check Zepto, Blinkit and other shopping apps from inside the app: a floating check-this-screen bubble and an optional live reader, read on your phone.",
};

const APK = path.join(process.cwd(), "public", "zhapto-android.apk");
const info = fs.existsSync(APK)
  ? { size: `${(fs.statSync(APK).size / 1048576).toFixed(1)} MB`, sha: crypto.createHash("sha256").update(fs.readFileSync(APK)).digest("hex") }
  : null;

export default function Android() {
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Zhapto inside the apps</h1>
        <p className="lede muted">
          The tricks live inside the apps, where no browser extension can look. The Android app checks the screen you are
          on, in Zepto, Blinkit, Swiggy Instamart, BigBasket or BookMyShow, against the same 13 CCPA patterns as the website.
          It has no internet permission: nothing it reads can leave the phone.
        </p>
        <div className="hero__actions">
          {info && <a className="btn btn--primary" href="/zhapto-android.apk" download><Download aria-hidden="true" />Download Zhapto Lite</a>}
          <a className="btn btn--ghost" href="https://github.com/holybeefeater/zhapto/tree/main/android">Read the source</a>
        </div>
        {info && <p className="small muted">Zhapto Lite 0.2.0 · {info.size} · Android 8 or newer · SHA-256 <span className="code" style={{ wordBreak: "break-all" }}>{info.sha}</span></p>}
      </section>

      <section className="section" aria-labelledby="modes-h">
        <div className="wrap" style={{ display: "grid", gap: 32 }}>
          <h2 className="display h2" id="modes-h">Three ways in</h2>
          <ol className="seq">
            <li><span className="n">1</span><b>Check this screen</b><span className="muted">A small Z floats over any app. Tap it on the product, the cart and the bill; each tap reads that screen. Android asks your permission to capture the screen each time you start it.</span></li>
            <li><span className="n">2</span><b>Live reader</b><span className="muted">Coming with the Google Play version. It needs Android&rsquo;s accessibility permission, and Android blocks downloaded apps that ask for it, so the download leaves it out.</span></li>
            <li><span className="n">3</span><b>Share screenshots</b><span className="muted">Share screenshots from the gallery and pick &ldquo;Check with Zhapto&rdquo;.</span></li>
            <li><span className="n">4</span><b>Read the result</b><span className="muted">All 13 patterns as Found, Check this or Not seen, each order&rsquo;s bill, and evidence to share with a complaint.</span></li>
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="install-h">
        <div className="wrap band__grid" style={{ alignItems: "start" }}>
          <div style={{ display: "grid", gap: 16 }}>
            <h2 className="display h2" id="install-h">Install it</h2>
            <p className="lede muted">Zhapto is not on Google Play yet. Zhapto Lite is the download: the bubble and screenshot sharing, without the accessibility permission that Play Protect blocks on downloaded apps in India.</p>
            <ol className="steps-plain">
              <li>Download the APK on your phone and open it.</li>
              <li>Allow your browser to install apps when Android asks (Settings › Apps › Special access › Install unknown apps).</li>
              <li>Open Zhapto and choose a way in. Check the SHA-256 above against the file if you want to be sure it is this build.</li>
            </ol>
          </div>
          <dl className="kv" style={{ fontSize: "1rem" }}>
            <dt>Reads</dt><dd>Only the screens you capture with the bubble or share to it</dd>
            <dt>Never</dt><dd>Reads other apps, OTPs or passwords; taps, types or buys for you</dd>
            <dt>Sends</dt><dd>Nothing. No internet permission</dd>
            <dt>Stores</dt><dd>Nothing on disk. Text stays in memory until you clear the check</dd>
            <dt>Text reading</dt><dd>On-device, by Google Play services&rsquo; text recognition</dd>
          </dl>
        </div>
      </section>

      <section className="section band" aria-labelledby="play-h">
        <div className="wrap" style={{ display: "grid", gap: 14, maxWidth: 820 }}>
          <h2 className="display h2" id="play-h">Why the download is Lite</h2>
          <p className="lede muted">
            In India, Google Play Protect blocks installing any downloaded app that asks for the accessibility permission, which
            the live reader needs, and there is no &ldquo;install anyway&rdquo;. Zhapto Lite leaves the live reader out, so it
            installs normally. The full app, with the live reader, will come through Google Play after Google reviews its
            accessibility declaration. Until then, the bubble does the same checks one tap at a time.
          </p>
        </div>
      </section>
    </>
  );
}
