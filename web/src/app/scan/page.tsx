import type { Metadata } from "next";
import { Scanner } from "@/components/Scanner";

export const metadata: Metadata = {
  title: "Scan a checkout screenshot",
  description: "Share or upload a screenshot of any shopping app's cart. Zhapto reads the bill on your phone and shows every fee on top of the items. Nothing is uploaded.",
};

export default function ScanPage() {
  return (
    <>
      <section className="wrap page-head scan-head">
        <h1 className="display h1 striped">Scan a checkout screenshot</h1>
        <p className="lede muted">
          Screenshot any screen of a shopping app: deals, product, cart or payment. Zhapto checks it on your phone against all
          13 CCPA dark patterns and, when a bill is in view, reads every fee on top of the items. The screenshot never leaves your device.
        </p>
      </section>
      <section className="wrap" aria-label="Scanner"><Scanner /></section>
      <section className="section" aria-labelledby="how-h" style={{ marginTop: 64 }}>
        <div className="wrap" style={{ display: "grid", gap: 28 }}>
          <h2 className="display h2" id="how-h">Use it from any app</h2>
          <ol className="seq">
            <li><span className="n">1</span><b>Add Zhapto to your home screen</b><span className="muted">Android: browser menu, Install app. iPhone: Share, Add to Home Screen.</span></li>
            <li><span className="n">2</span><b>Screenshot the screens</b><span className="muted">In Zepto, Blinkit, BookMyShow or any app: the deals, the product and the bill. More screens, more checks.</span></li>
            <li><span className="n">3</span><b>Send it to Zhapto</b><span className="muted">Android: share the screenshot to Zhapto. iPhone: open Zhapto and choose it.</span></li>
            <li><span className="n">4</span><b>Read the result</b><span className="muted">All 13 patterns, each found, to check or not seen, then the bill checked against the total, with a file to keep.</span></li>
          </ol>
          <div className="band__grid" style={{ alignItems: "start", marginTop: 24 }}>
            <div style={{ display: "grid", gap: 12 }}>
              <h3 className="h3">iPhone: two taps on the back of the phone</h3>
              <p className="muted">Set it up once, then in any app double-tap the back of your iPhone: it takes the screenshot and opens Zhapto.</p>
              <ol className="steps-plain">
                <li>Open <b>Shortcuts</b>, tap <b>+</b>, add <b>Take Screenshot</b>, then <b>Save to Photo Album</b>, then <b>Open URLs</b> with <span className="code">https://zhapto.vercel.app/scan/</span>. Name it “Check with Zhapto”.</li>
                <li>Go to <b>Settings › Accessibility › Touch › Back Tap › Double Tap</b> and choose “Check with Zhapto”.</li>
                <li>In Zepto or Blinkit, double-tap the back of the phone, then tap <b>Choose screenshots</b>: the newest one is first.</li>
              </ol>
            </div>
            <div style={{ display: "grid", gap: 12 }}>
              <h3 className="h3">Android: the Zhapto app</h3>
              <p className="muted">A floating Z checks the screen you are on, and an optional live reader shows a count while you shop. Same 13 checks, read on the phone.</p>
              <p><a className="btn btn--primary" href="/android/">Get the Android app</a></p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
