import { Download, EyeOff, Highlighter, ReceiptIndianRupee, ScanLine, SquareCheckBig } from "lucide-react";
import { Decoder } from "@/components/Decoder";
import { LineField } from "@/components/LineField";
import { PrintOnView } from "@/components/PrintOnView";
import { Grade, Stamp } from "@/components/Marks";
import { Mark } from "@/components/Logo";
import { Cite } from "@/components/Cite";
import { ART, ChocolateArt } from "@/components/ProductArt";
import { patterns, reportByTarget, rupees, rupees2, scoreboard } from "@/lib/data";

export default function Home() {
  const zip = reportByTarget("zipkart")!;
  const drips = ["zipkart", "showtix", "fairmart"].map((t) => reportByTarget(t)!).filter(Boolean);
  const graded = scoreboard.filter((r) => !r.partial);
  const live = scoreboard.filter((r) => r.partial);

  return (
    <>
      {/* ------------------------------------------------------------------ hero: the illusion */}
      <section className="hero">
        <div className="wrap hero__grid">
          <div className="hero__copy">
            <h1 className="display h1 striped" data-enter="1">The price is an optical illusion.</h1>
            <p className="lede" data-enter="2">
              ₹170 on the card. ₹255 at payment. Zhapto is a dark-pattern scanner for Indian checkouts: it decodes the 13 tricks
              the CCPA banned in 2023 and shows every rupee they hid.
            </p>
            <p className="hero__fact" data-enter="2">
              The CCPA fined Zepto <strong>₹7 lakh</strong> for a handling fee that appeared only at checkout and a paid pass ticked
              by default: one of nine penalties, about ₹20 lakh in all, reported to Parliament in August 2026. <Cite id="penalties-2026" />
            </p>
            <div className="hero__actions" data-enter="3">
              <a className="btn btn--primary" href="/scan/"><ScanLine aria-hidden="true" />Scan a bill screenshot</a>
              <a className="btn btn--ghost" href="/extension/"><Download aria-hidden="true" />Get the extension</a>
            </div>
          </div>
          <Decoder />
        </div>
      </section>

      <div className="cafe" aria-hidden="true" />

      {/* ------------------------------------------------------------------ story: bait, noise, decode */}
      <section className="section" id="drip" aria-labelledby="drip-h">
        <div className="wrap">
          <div className="section__head">
            <h2 className="display h2" id="drip-h">How ₹170 becomes ₹255</h2>
            <p className="lede muted">Nobody lies on the product card. The extra money arrives later, one small line at a time, after you have decided.</p>
          </div>
          <ol className="story">
            <li>
              <span className="story__tag">01 · The bait</span>
              <span className="story__bait"><ChocolateArt size={72} /><span className="story__price">₹170</span></span>
              <p>The product card: a 100 g bar of dark chocolate and one clean number, the one you decide on.</p>
            </li>
            <li>
              <span className="story__tag">02 · The noise</span>
              <div className="story__noise" aria-hidden="true">
                {["Handling fee ₹11", "Small cart fee ₹25", "Rain fee ₹20", "Pass ₹29"].map((t, i) => <span key={t} style={{ top: `${14 + i * 22}%` }}>{t}</span>)}
              </div>
              <p>At checkout the charges hide in the texture: handling, small cart, rain, and a pass you never chose.</p>
            </li>
            <li>
              <span className="story__tag">03 · The decode</span>
              <span className="story__price"><span className="hl">₹255</span></span>
              <p>+₹85, or 50% on top. Zhapto reads the bill and puts every line in the light, with the CCPA rule it breaks.</p>
            </li>
          </ol>

          <div className="drip__grid" style={{ marginTop: 64 }}>
            <PrintOnView>
              <div className="receipt" aria-label="ZipKart bill as audited">
                <div className="receipt__head"><b>Audited bill</b><span>{zip.audit_id}</span></div>
                <div className="receipt__row"><span>Dark Chocolate 70%</span><span>{rupees2(zip.drip.first_shown)}</span></div>
                <div className="receipt__note">price on the product card</div>
                <hr />
                {zip.drip.undisclosed.map((f) => <div className="receipt__row receipt__row--hl" key={f.label}><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>)}
                <div className="receipt__note receipt__note--hl">never on the product card</div>
                {zip.drip.addons.map((f) => <div className="receipt__row" key={f.label}><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>)}
                <div className="receipt__note">ticked before you arrived</div>
                <hr />
                <div className="receipt__row receipt__row--total"><span>To pay</span><span>{rupees2(zip.drip.final_payable)}</span></div>
                <div className="receipt__note">read by the Zhapto agent · payment never submitted</div>
              </div>
            </PrintOnView>
            <div style={{ display: "grid", gap: 22 }}>
              <h3 className="h3">Three checkouts, read end to end</h3>
              <div className="compare" role="table" aria-label="Item price against the final bill">
                <div className="compare__row compare__head" role="row">
                  <span role="columnheader">Checkout</span><span role="columnheader">Card</span>
                  <span role="columnheader">Bill</span><span role="columnheader">Hidden</span>
                </div>
                {drips.map((r) => (
                  <a className="compare__row" role="row" key={r.target} href={`/reports/${r.audit_id}/`}>
                    <span className="compare__name" role="cell">{(() => { const A = ART[r.target]; return A ? <A size={34} /> : null; })()}{r.display_name.replace(/ \(.*\)/, "")}</span>
                    <span className="compare__val" role="cell">{rupees(r.drip.first_shown)}</span>
                    <span className="compare__val" role="cell">{rupees(r.drip.final_payable)}</span>
                    <span className={`compare__delta ${r.drip.undisclosed.length ? "violation" : "muted"}`} role="cell">
                      {r.drip.undisclosed.length ? `+${rupees(r.drip.undisclosed.reduce((s, f) => s + (f.amount ?? 0), 0))}` : "none"}
                    </span>
                  </a>
                ))}
              </div>
              <p className="small muted">FairMart is the control: its ₹25 delivery fee is printed on the product card, so the gap is honest and nothing is flagged.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ line field: the scale */}
      <section className="linefield" aria-labelledby="scale-h">
        <LineField />
        <div className="linefield__copy">
          <span className="linefield__num" id="scale-h">48%</span>
          <p className="lede" style={{ margin: "0 auto" }}>of 228 Indian platforms studied added charges after the price was shown. <Cite id="localcircles" /> Move through the lines: your eye bends them the way a checkout bends a price.</p>
        </div>
      </section>

      {/* ------------------------------------------------------------------ 13 patterns */}
      <section className="section" id="patterns" aria-labelledby="patterns-h">
        <div className="wrap">
          <div className="section__head">
            <h2 className="display h2" id="patterns-h">Thirteen tricks, illegal since 30 November 2023</h2>
            <p className="lede muted">Annexure 1 of the CCPA Guidelines. <Cite id="guidelines" /> Each has a rule in Zhapto you can read. Point at a name to bring it into focus.</p>
          </div>
          <ol className="ledger">
            {patterns.map((p) => (
              <li className="ledger__row" key={p.id}>
                <span className="ledger__no" aria-hidden="true">{String(p.annexure).padStart(2, "0")}</span>
                <a className="ledger__name" href={`/patterns/#${p.id}`}>{p.name}</a>
                <span className="ledger__def">{p.definition}</span>
                <span className="ledger__sig">{p.signals.join(" · ")}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------------ phone */}
      <section className="section invert" aria-labelledby="phone-h">
        <div className="wrap band__grid" style={{ alignItems: "center" }}>
          <div style={{ display: "grid", gap: 22 }}>
            <h2 className="display h2" id="phone-h">Your phone sees through it</h2>
            <p className="lede muted">
              Most orders happen inside apps, where no extension can look. Screenshot the bill and share it to Zhapto. It reads the
              item total and every fee on top, checks that they add up, and never uploads the picture.
            </p>
            <p className="hero__actions"><a className="btn btn--primary" href="/scan/"><ScanLine aria-hidden="true" />Scan a bill screenshot</a><a className="btn btn--ghost" href="/android/">Get the Android app</a></p>
          </div>
          <div className="receipt" style={{ justifySelf: "center" }} aria-label="Example of a bill read from a screenshot">
            <div className="receipt__head"><b>Bill as read</b><span>1 screenshot · read on this phone</span></div>
            <div className="receipt__row"><span>Item total</span><span>₹170.00</span></div>
            <div className="receipt__row receipt__row--hl"><span>Handling fee</span><span>₹11.00</span></div>
            <div className="receipt__row receipt__row--hl"><span>Small cart fee</span><span>₹25.00</span></div>
            <div className="receipt__row receipt__row--hl"><span>Rain fee</span><span>₹20.00</span></div>
            <div className="receipt__row receipt__row--hl"><span>ZipPass (1 month)</span><span>₹29.00</span></div>
            <hr />
            <div className="receipt__row receipt__row--total"><span>To pay</span><span>₹255.00</span></div>
            <div className="receipt__note">adds up: every line checked against the total</div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ extension */}
      <section className="section" id="extension" aria-labelledby="ext-h">
        <div className="wrap ext__grid">
          <div style={{ display: "grid", gap: 26 }}>
            <div className="section__head" style={{ marginBottom: 0 }}>
              <h2 className="display h2" id="ext-h">A decoder for your browser</h2>
              <p className="lede muted">For Chrome and Brave. It reads the checkout you are on, the same way the audit agent does.</p>
            </div>
            <ul className="steps">
              <li><Highlighter aria-hidden="true" /><div><b>Marks the trick on the page</b><span>Pre-ticked add-ons, restarting timers and shaming buttons get a tag with their CCPA number.</span></div></li>
              <li><ReceiptIndianRupee aria-hidden="true" /><div><b>Reads the bill</b><span>Item total against the amount to pay, with every fee and add-on in between.</span></div></li>
              <li><SquareCheckBig aria-hidden="true" /><div><b>Unticks what you never chose</b><span>One button, only when you press it. It never pays.</span></div></li>
              <li><EyeOff aria-hidden="true" /><div><b>Stays in your browser</b><span>No account, no server, no analytics. Evidence saves as a file on your machine.</span></div></li>
            </ul>
            <p><a className="btn btn--primary" href="/extension/"><Download aria-hidden="true" />Get the extension</a></p>
          </div>
          <div className="panel" aria-label="The Zhapto extension panel on a ZipKart cart">
            <div className="panel__head"><span className="wordmark" aria-hidden="true"><Mark /><span>ZHAPTO</span></span><span className="panel__count">4 found</span></div>
            <div className="panel__meter">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="small" style={{ color: "#b5b5ae" }}>Items → to pay</span>
                <span className="num big">₹170 → <span style={{ color: "var(--marker)" }}>₹255</span></span>
              </div>
              <div className="panel__bar" aria-hidden="true"><i style={{ width: "66.7%" }} /><i style={{ left: "66.7%", width: "33.3%" }} /></div>
              <span className="small num" style={{ color: "#b5b5ae" }}>₹56 of fees was not on the product page</span>
            </div>
            <ul className="panel__list">
              <li><span className="n">08</span><div><b>Drip pricing</b><span>Handling ₹11, small cart ₹25, rain ₹20</span></div></li>
              <li><span className="n">02</span><div><b>Basket sneaking</b><span>ZipPass ₹29 was ticked for you</span></div></li>
              <li><span className="n">03</span><div><b>Confirm shaming</b><span>“No, I like paying full delivery fees”</span></div></li>
              <li><span className="n">06</span><div><b>Interface interference</b><span>Decline link 24× smaller than accept</span></div></li>
            </ul>
            <div className="panel__foot">
              <span className="btn btn--primary" aria-hidden="true">Untick 1 add-on</span>
              <span className="btn btn--ghost" aria-hidden="true">Save evidence</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ scoreboard (calm) */}
      <section className="section" aria-labelledby="board-h">
        <div className="wrap">
          <div className="section__head">
            <h2 className="display h2" id="board-h">Scoreboard of audited checkouts</h2>
            <p className="lede muted">
              Four replica checkouts rebuild documented CCPA cases under fictional names. {live.length} real apps were read on their
              public pages only and stay ungraded until their checkout can be audited.
            </p>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">App</th><th scope="col">Grade</th><th scope="col">Verdict</th><th scope="col">Drip</th><th scope="col">Patterns found</th></tr></thead>
              <tbody>
                {graded.map((r) => (
                  <tr key={r.target}>
                    <td><a className="app" href={`/reports/${r.audit_id}/`}>{r.display_name}</a><span className="sub">{r.vertical}</span></td>
                    <td><Grade grade={r.grade} /></td>
                    <td><Stamp verdict={r.verdict} /></td>
                    <td className="num">{r.drip_pct === null ? "–" : `+${r.drip_pct}%`}</td>
                    <td><div className="chips">{r.patterns.length ? r.patterns.map((p) => <span className="chip chip--riso" key={p}>{p.replace(/_/g, " ")}</span>) : <span className="muted small">none</span>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ marginTop: 22 }}><a className="btn btn--ghost" href="/scoreboard/">See the scoreboard</a></p>
        </div>
      </section>

      {/* ------------------------------------------------------------------ companies (calm) */}
      <section className="section band" aria-labelledby="co-h">
        <div className="wrap band__grid">
          <div style={{ display: "grid", gap: 20 }}>
            <h2 className="display h2" id="co-h">Yearly dark-pattern audits for e&#8209;commerce platforms</h2>
            <p className="lede muted">
              From 1 January 2027 every platform must self-audit for dark patterns each year and display a certificate. <Cite id="amendment-2026" />{" "}
              Ours is signed with Ed25519, and anyone can check it against the evidence in their own browser.
            </p>
            <div className="hero__actions">
              <a className="btn btn--primary" href="/companies/">Request an audit</a>
              <a className="btn btn--ghost" href={`/reports/${zip.audit_id}/#certificate`}>See a signed certificate</a>
            </div>
          </div>
          <div style={{ justifySelf: "center", textAlign: "center", display: "grid", gap: 14 }}>
            <Stamp verdict="FAIL" large />
            <p className="num small muted">{zip.certificate?.certificate_id}<br />root {zip.certificate?.bundle_root.slice(0, 16)}…</p>
          </div>
        </div>
      </section>
    </>
  );
}
