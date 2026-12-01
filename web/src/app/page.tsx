import { Download, EyeOff, Highlighter, ReceiptIndianRupee, ShieldCheck, SquareCheckBig } from "lucide-react";
import { XrayViewer } from "@/components/XrayViewer";
import { PrintOnView } from "@/components/PrintOnView";
import { Grade, Stamp } from "@/components/Marks";
import { Mark } from "@/components/Logo";
import { patterns, reportByTarget, rupees, rupees2, scoreboard } from "@/lib/data";

export default function Home() {
  const zip = reportByTarget("zipkart")!;
  const drips = ["zipkart", "showtix", "fairmart"].map((t) => reportByTarget(t)!).filter(Boolean);
  const graded = scoreboard.filter((r) => !r.partial);
  const live = scoreboard.filter((r) => r.partial);

  return (
    <>
      {/* ------------------------------------------------------------------ hero */}
      <section className="hero">
        <div className="wrap hero__grid">
          <div className="hero__copy">
            <h1 className="display h1" data-enter="1">Dark-pattern scanner for Indian checkouts</h1>
            <p className="lede" data-enter="2">
              Zhapto reads Zepto, Blinkit, BookMyShow and PW checkouts for the 13 dark patterns the CCPA banned in 2023,
              then shows what the bill added after the first price.
            </p>
            <p className="hero__fact" data-enter="2">
              August 2026: the CCPA fined Zepto <strong>₹7 lakh</strong> for a ₹170 item billed at <strong>₹177.44</strong> and a pass ticked by default.<a href="#sources" aria-label="Source 1"><sup>1</sup></a>
            </p>
            <div className="hero__actions" data-enter="3">
              <a className="btn btn--primary" href="/extension/"><Download aria-hidden="true" />Get the extension</a>
              <a className="btn btn--ghost" href="/scan/">Scan a bill screenshot</a>
            </div>
          </div>
          <XrayViewer />
        </div>
      </section>

      {/* ------------------------------------------------------------------ drip delta */}
      <section className="section" id="drip" aria-labelledby="drip-h">
        <div className="wrap drip__grid">
          <div>
            <div className="slot" aria-hidden="true" />
            <PrintOnView>
              <div className="receipt" aria-label="ZipKart bill as audited">
                <div className="receipt__head">
                  <b>ZipKart · audited bill</b>
                  <span>{zip.audit_id}</span>
                </div>
                <div className="receipt__row"><span>Dark Chocolate 70% 100g</span><span>{rupees2(zip.drip.first_shown)}</span></div>
                <div className="receipt__note">price on the product card</div>
                <hr />
                <div className="receipt__row"><span>Delivery fee</span><span>FREE</span></div>
                {zip.drip.undisclosed.map((f) => (
                  <div className="receipt__row receipt__row--hl" key={f.label}><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>
                ))}
                <div className="receipt__note receipt__note--hl">not on the product card</div>
                {zip.drip.addons.map((f) => (
                  <div className="receipt__row" key={f.label}><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>
                ))}
                <div className="receipt__note receipt__note--hl">ticked before you arrived</div>
                <hr />
                <div className="receipt__row receipt__row--total"><span>To pay</span><span>{rupees2(zip.drip.final_payable)}</span></div>
                <div className="receipt__row"><span>Drip delta</span><span>+{rupees(zip.drip.delta_abs)} ({zip.drip.delta_pct}%)</span></div>
                <hr />
                <div className="receipt__note">Read by Zhapto agent · payment never submitted</div>
              </div>
            </PrintOnView>
          </div>
          <div style={{ display: "grid", gap: 28 }}>
            <div className="section__head" style={{ marginBottom: 0 }}>
              <h2 className="display h2" id="drip-h">Every bill has a skeleton.</h2>
              <p className="lede muted">
                Zhapto records the price on the product card, then reads every line that joins on the way to Pay.
                A fee shown upfront is fair. A fee that first appears at checkout is drip pricing.
              </p>
            </div>
            <div className="compare" role="table" aria-label="First price against final bill">
              <div className="compare__row compare__head" role="row">
                <span role="columnheader">Checkout</span><span role="columnheader">First price</span>
                <span role="columnheader">Final bill</span><span role="columnheader">Hidden fees</span>
              </div>
              {drips.map((r) => (
                <a className="compare__row" role="row" key={r.target} href={`/reports/${r.audit_id}/`}>
                  <span className="compare__name" role="cell">{r.display_name.replace(/ \(.*\)/, "")}</span>
                  <span className="compare__val" role="cell">{rupees(r.drip.first_shown)}</span>
                  <span className="compare__val" role="cell">{rupees(r.drip.final_payable)}</span>
                  <span className={`compare__delta ${r.drip.undisclosed.length ? "violation" : "muted"}`} role="cell">
                    {r.drip.undisclosed.length ? `+${rupees(r.drip.undisclosed.reduce((s, f) => s + (f.amount ?? 0), 0))}` : "none"}
                  </span>
                </a>
              ))}
            </div>
            <p className="small muted">FairMart is our control checkout: its ₹25 delivery fee is printed on the product card, so the gap is disclosed and nothing is flagged.</p>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ 13 patterns */}
      <section className="section" id="patterns" aria-labelledby="patterns-h">
        <div className="wrap">
          <div className="section__head">
            <h2 className="display h2" id="patterns-h">The 13 patterns the CCPA banned</h2>
            <p className="lede muted">Annexure 1 of the 2023 Guidelines, in its own order. Zhapto checks each with a rule you can read, so every flag points at the line, box or button that earned it.</p>
          </div>
          <ol className="ledger">
            {patterns.map((p) => (
              <li className="ledger__row" key={p.id}>
                <span className="ledger__no" aria-hidden="true">{String(p.annexure).padStart(2, "0")}</span>
                <span className="ledger__name">{p.name}</span>
                <span className="ledger__def">{p.definition}</span>
                <span className="ledger__sig">{p.signals.join(" · ")}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------------ scoreboard preview */}
      <section className="section" aria-labelledby="board-h">
        <div className="wrap">
          <div className="section__head">
            <h2 className="display h2" id="board-h">Scoreboard of audited checkouts</h2>
            <p className="lede muted">
              Four replica checkouts rebuild documented CCPA cases under fictional names. {live.length} real apps were read on
              their public pages only and stay ungraded until their checkout can be audited.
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

      {/* ------------------------------------------------------------------ extension */}
      <section className="section" id="extension" aria-labelledby="ext-h">
        <div className="wrap ext__grid">
          <div style={{ display: "grid", gap: 26 }}>
            <div className="section__head" style={{ marginBottom: 0 }}>
              <h2 className="display h2" id="ext-h">The extension works inside your checkout</h2>
              <p className="lede muted">On Chrome and Brave. It reads the page you are on, the same way the audit agent does.</p>
            </div>
            <ul className="steps">
              <li><Highlighter aria-hidden="true" /><div><b>Marks the trick on the page</b><span>Pre-ticked add-ons, resetting timers and shaming buttons get a tag with their CCPA number.</span></div></li>
              <li><ReceiptIndianRupee aria-hidden="true" /><div><b>Tracks the price to Pay</b><span>The first price you saw against the total now, with every fee that joined.</span></div></li>
              <li><SquareCheckBig aria-hidden="true" /><div><b>Unticks sneaked add-ons</b><span>One button, only when you press it.</span></div></li>
              <li><EyeOff aria-hidden="true" /><div><b>Keeps it in your browser</b><span>No account, no server, no analytics. Evidence saves as a file on your machine.</span></div></li>
            </ul>
            <p><a className="btn btn--primary" href="/extension/"><Download aria-hidden="true" />Get the extension</a></p>
          </div>
          <div className="panel" aria-label="The Zhapto extension panel on a ZipKart cart">
            <div className="panel__head"><span className="wordmark" aria-hidden="true"><Mark />Zhapto</span><span className="panel__count">4 found</span></div>
            <div className="panel__meter">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span className="muted small">First price → now</span>
                <span className="num big">₹170 → <span style={{ color: "var(--marker)" }}>₹255</span></span>
              </div>
              <div className="panel__bar" aria-hidden="true"><i style={{ width: "66.7%" }} /><i style={{ left: "66.7%", width: "33.3%" }} /></div>
              <span className="small muted num">+₹85 · ₹56 in fees not shown upfront</span>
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

      {/* ------------------------------------------------------------------ phone scanner */}
      <section className="section" aria-labelledby="phone-h">
        <div className="wrap band__grid" style={{ alignItems: "center" }}>
          <div style={{ display: "grid", gap: 20 }}>
            <h2 className="display h2" id="phone-h">On your phone, from any shopping app</h2>
            <p className="lede muted">
              Most orders happen inside apps, where no extension can look. Screenshot the bill and share it to Zhapto: it reads the
              item total and every fee on top, checks they add up, and keeps the screenshot on your phone.
            </p>
            <p><a className="btn btn--primary" href="/scan/">Scan a bill screenshot</a></p>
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

      {/* ------------------------------------------------------------------ companies band */}
      <section className="section band" aria-labelledby="co-h">
        <div className="wrap band__grid">
          <div style={{ display: "grid", gap: 20 }}>
            <h2 className="display h2" id="co-h">Rule 4(15) audits for e‑commerce platforms</h2>
            <p className="lede muted">
              From 1 January 2027 every platform must self-audit for dark patterns each year and display a certificate.<a href="#sources" aria-label="Source 2"><sup>2</sup></a>{" "}
              Ours is signed with Ed25519, and anyone can check it against the evidence in their own browser.
            </p>
            <div className="hero__actions">
              <a className="btn btn--primary" href="/companies/"><ShieldCheck aria-hidden="true" />Request an audit</a>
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
