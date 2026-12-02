import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What the Zhapto extension and website read, store and send. Short answer: nothing leaves your browser.",
};

export default function Privacy() {
  return (
    <section className="wrap page-head" style={{ maxWidth: 820 }}>
      <h1 className="display h1 striped">Privacy policy</h1>
      <p className="lede muted">Effective 2 December 2026. Applies to the Zhapto browser extension and zhapto.vercel.app.</p>

      <div style={{ display: "grid", gap: 28, marginTop: 24 }}>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">What the extension reads</h2>
          <p>On the checkout pages where it runs, the extension reads the page&apos;s visible text, prices, buttons and checkboxes so it can check them against the 13 dark patterns in the CCPA Guidelines, 2023. It runs on Zepto, Blinkit, Swiggy, BigBasket, BookMyShow, District, Physics Wallah, Unacademy and upGrad, and on any other site only after you press &ldquo;Scan this site&rdquo; and grant that one site.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">What it stores</h2>
          <p>The first price you saw for an item, the page text at that moment, countdown values and pop-up counts, kept in your browser&apos;s session storage for that tab and site. It is deleted when you close the browser. Sites you opt in to are remembered by Chrome as extension permissions; you can remove them on the extension&apos;s settings page.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">What it sends</h2>
          <p>Nothing. The extension makes no network requests of its own: no server, no analytics, no account, no advertising. Your data is not sold, shared or transferred to anyone, and it is not used for anything except showing you the findings on the page.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Evidence files</h2>
          <p>When you press &ldquo;Save evidence&rdquo;, the extension saves a screenshot of the visible tab and a JSON file of the findings to your Downloads folder. They stay on your computer unless you choose to share them.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Audit walks</h2>
          <p>If you start an audit walk, each screen you add (a screenshot of the visible tab, the page address and the findings) is kept in your browser&apos;s session storage until you discard the walk or close the browser. &ldquo;Download report&rdquo; saves an HTML report and a JSON file to your Downloads. The screenshots can show your name, phone number and address, so crop them before you share the report. Zhapto never signs in for you and never sees your OTP or payment details.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Actions it takes</h2>
          <p>It unticks add-ons only when you press &ldquo;Untick&rdquo;. It never submits a payment, fills in your details or places an order.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">The Android app</h2>
          <p>The app reads only the screens you capture with the bubble or share to it, and, if you turn on the live reader, the on-screen text of Zepto, Blinkit, Swiggy Instamart, BigBasket and BookMyShow. Text is recognised on the phone by Google Play services. The app has no internet permission, stores nothing on disk and keeps the text in memory until you clear the check. It never reads other apps, OTPs or passwords, and never taps, types or buys for you.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Ad blockers</h2>
          <p>The extension checks whether an ad blocker is hiding page elements, using a hidden test element on the page, so it can tell you when sponsored listings may be missing from its checks. The result stays in the page.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">The website</h2>
          <p>zhapto.vercel.app is a static site with no cookies, accounts or analytics. The audit request form opens your own mail app; nothing is sent until you send that email. Our host, Vercel, keeps standard server logs.</p>
        </div>
        <div style={{ display: "grid", gap: 10 }}>
          <h2 className="h3">Changes and contact</h2>
          <p>Changes are published on this page with a new date. Questions: open an issue on <a className="link" href="https://github.com/holybeefeater/zhapto/issues">GitHub</a>.</p>
        </div>
      </div>
    </section>
  );
}
