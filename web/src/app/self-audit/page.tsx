import type { Metadata } from "next";
import { Download, FileText, ScanLine } from "lucide-react";
import { Cite } from "@/components/Cite";

export const metadata: Metadata = {
  title: "Audit a checkout with your own account",
  description: "Step by step: record an audit of Zepto (or any supported app) with your own login and address, and download a report of all 13 CCPA dark-pattern checks.",
};

const STEPS: { title: string; body: React.ReactNode; img?: string; alt?: string }[] = [
  {
    title: "Install the extension and pin it",
    body: <>Get Zhapto for Chrome or Brave from the <a className="link" href="/extension/">extension page</a> and pin the Z icon in the toolbar. It runs on Zepto&rsquo;s website (zeptonow.com) without asking for anything else.</>,
  },
  {
    title: "Sign in to Zepto yourself",
    body: <>On your computer, open <span className="code">zeptonow.com</span>, sign in with your phone number and OTP, and choose your delivery address. You do this on Zepto&rsquo;s own page: Zhapto never sees your OTP and has no account of its own.</>,
  },
  {
    title: "Start an audit walk",
    body: <>Click the Zhapto icon. Under <b>Audit this checkout</b>, press <b>Start an audit walk</b>. From now on you add each screen you want in the report.</>,
    img: "/guide/popup-walk.png", alt: "The Zhapto popup with an audit walk of three screens and the Add this screen and Download report buttons",
  },
  {
    title: "Product page: add the screen",
    body: <>Open an item you would really buy and look at the price on the card. Click the icon, then <b>Add this screen</b>. Then press Add on the product: Zhapto remembers that price to compare with the bill.</>,
    img: "/guide/1-product.jpg", alt: "Product listing with stock counters marked by Zhapto",
  },
  {
    title: "Cart: add the screen",
    body: <>Open the cart. The panel shows items against the amount to pay, every fee and add-on, and any box ticked for you. Add this screen. Leave pre-ticked add-ons as they were until it is recorded; untick them afterwards if you like.</>,
    img: "/guide/2-cart.jpg", alt: "Cart with a pre-ticked pass, a shaming decline link and fees marked by Zhapto",
  },
  {
    title: "Payment page: add it, then stop",
    body: <>Continue to the payment screen and add it. <b>Do not pay.</b> The audit is about what you were shown before paying. If a countdown or &ldquo;only 2 left&rdquo; appears, reload the page a few minutes later and add it again: a clock that restarts is the evidence.</>,
    img: "/guide/3-payment.jpg", alt: "Payment page reached; the order is not placed",
  },
  {
    title: "Download the report",
    body: <>Press <b>Download report</b>. You get an HTML report with all 13 CCPA checks, the price check and every screen with its SHA-256 hash, and a JSON file with the same data. Open the HTML in any browser.</>,
    img: "/guide/report.png", alt: "The downloaded report: price check and the 13 dark patterns",
  },
  {
    title: "Use it",
    body: <>Crop your name, phone number and address out of the screenshots before you share anything. To complain, call the National Consumer Helpline on 1915, message 88000 01915 on WhatsApp, or file online <Cite id="helpline" />, and attach the report.</>,
  },
];

export default function SelfAudit() {
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Audit Zepto with your own account</h1>
        <p className="lede muted">
          Your login, your address, your cart: the checkout you are actually shown. The extension records each screen you add and
          checks it against the 13 dark patterns in the CCPA Guidelines <Cite id="guidelines" />. Nothing leaves your browser, and
          you never pay. The same steps work on Blinkit, Swiggy Instamart, BigBasket, BookMyShow, District and the ed-tech apps.
        </p>
        <div className="hero__actions">
          <a className="btn btn--primary" href="/extension/"><Download aria-hidden="true" />Get the extension</a>
          <a className="btn btn--ghost" href="/samples/self-audit-zipkart.html"><FileText aria-hidden="true" />Open a sample report</a>
        </div>
      </section>

      <section className="wrap" aria-label="Steps">
        <ol className="walkthrough">
          {STEPS.map((s, i) => (
            <li key={s.title} className="walkthrough__step">
              <span className="walkthrough__no">{String(i + 1).padStart(2, "0")}</span>
              <div className="walkthrough__text"><h2 className="h3">{s.title}</h2><p>{s.body}</p></div>
              {s.img && (
                <figure className="walkthrough__fig">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={s.img} alt={s.alt} loading="lazy" />
                  <figcaption>Shown on our ZipKart replica. Zepto&rsquo;s own screens look different; the buttons are the same.</figcaption>
                </figure>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="section" aria-labelledby="limits-h">
        <div className="wrap band__grid" style={{ alignItems: "start" }}>
          <div style={{ display: "grid", gap: 16 }}>
            <h2 className="display h2" id="limits-h">What this report is, and is not</h2>
            <p className="lede muted">It is your record of what one checkout showed you, with hashes so nobody can say the pictures were edited later.</p>
          </div>
          <dl className="kv" style={{ fontSize: "1rem" }}>
            <dt>Is</dt><dd>Evidence from your own session, for a complaint or a post</dd>
            <dt>Is not</dt><dd>A legal finding, or a signed audit certificate</dd>
            <dt>Never</dt><dd>Logs in for you, places an order, or uploads anything</dd>
            <dt>On a phone</dt><dd>Use the <a className="link" href="/scan/">screenshot scanner</a> with the product, cart and bill screens</dd>
            <dt>Companies</dt><dd>Platforms auditing their own checkout get a <a className="link" href="/companies/">signed certificate</a></dd>
          </dl>
        </div>
      </section>

      <section className="section band" aria-labelledby="phone-h">
        <div className="wrap band__grid" style={{ alignItems: "center" }}>
          <div style={{ display: "grid", gap: 16 }}>
            <h2 className="display h2" id="phone-h">Only use the app?</h2>
            <p className="lede muted">Take screenshots of the product, the cart and the bill in the Zepto app and open them in the scanner. Same 13 checks, read on your phone.</p>
          </div>
          <p><a className="btn btn--primary" href="/scan/"><ScanLine aria-hidden="true" />Scan screenshots</a></p>
        </div>
      </section>
    </>
  );
}
