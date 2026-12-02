/* Zhapto self-audit report: turns a recorded walk (screens a shopper added from the popup, with their own account)
 * into one self-contained HTML file and one JSON file. Pure functions, no network; the screenshots are embedded so
 * the report opens offline and each image's SHA-256 can be checked against the JSON.
 * Loads as a classic script in the popup (globalThis.ZhaptoReport) and as a CommonJS module in tests. */
(function (root) {
  "use strict";

  const RANK = { found: 3, check: 2, clear: 1, not_read: 0 };
  const WORD = { found: "Found", check: "Check this", clear: "Not seen", not_read: "Not checked" };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n == null ? "–" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  const when = (iso) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Kolkata" }) + " IST";

  /** One row per pattern across every screen: the strongest status wins, evidence keeps its step number. */
  function aggregate(steps) {
    const rows = new Map();
    for (const st of steps) {
      for (const r of st.checklist || []) {
        const cur = rows.get(r.pattern) || { pattern: r.pattern, annexure: r.annexure, name: r.name, status: "not_read", evidence: [], checked: r.checked, limit: r.limit };
        if (RANK[r.status] > RANK[cur.status]) { cur.status = r.status; cur.limit = r.limit; }
        for (const e of r.evidence || []) if (!cur.evidence.some((x) => x.text === e.text)) cur.evidence.push({ ...e, step: st.n });
        rows.set(r.pattern, cur);
      }
    }
    return [...rows.values()].sort((a, b) => a.annexure - b.annexure);
  }

  /** The first price the shopper saw against the last bill on the walk. */
  function priceCheck(steps) {
    const withBill = steps.filter((s) => s.bill && s.bill.total != null);
    // prefer the last screen with a full bill (items and total); a payment page often shows only the total
    const full = withBill.filter((s) => s.bill.base != null);
    const last = full[full.length - 1] || withBill[withBill.length - 1] || null;
    const product = steps.map((s) => s.product).find((p) => p && p.price != null) || null;
    if (!last) return { status: "no_bill", product_price: product ? product.price : null };
    const b = last.bill;
    return {
      status: "read", step: last.n, product_price: product ? product.price : null, product_url: product ? product.url : null,
      items: b.base, to_pay: b.total, on_top: b.extra, adds_up: !!b.consistent,
      fees: (b.fees || []).map((f) => ({ label: f.label, amount: f.amount })),
      add_ons: (b.addons || []).map((f) => ({ label: f.label, amount: f.amount })),
      not_on_product_page: (b.undisclosed || []).map((f) => ({ label: f.label, amount: f.amount })),
      product_page_seen: !!b.product_seen,
    };
  }

  function build(walk, meta = {}) {
    const steps = walk.steps || [];
    const checks = aggregate(steps);
    const price = priceCheck(steps);
    const finished = meta.finished_at || new Date().toISOString();
    const json = {
      tool: `Zhapto extension ${meta.version || ""}`.trim(),
      kind: "Self-audit walk recorded by a shopper on their own account",
      standard: "CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (Annexure 1)",
      site: walk.site, started_at: walk.started_at, finished_at: finished,
      dark_pattern_checks: checks,
      price_check: price,
      steps: steps.map((s) => ({
        n: s.n, at: s.at, url: s.url, title: s.title,
        screenshot: s.shot ? { file: `step-${s.n}.jpg (embedded in the HTML report)`, sha256: s.shot.sha256, bytes: s.shot.bytes } : null,
        checklist: s.checklist, bill: s.bill, findings: s.findings,
      })),
      note: "Recorded in the shopper's own browser. Zhapto never saw the login, OTP or payment details and sent nothing anywhere. " +
            "Technical evidence, not a legal finding and not a signed audit certificate.",
    };

    const nFound = checks.filter((r) => r.status === "found").length, nCheck = checks.filter((r) => r.status === "check").length;
    const priceHtml = price.status === "no_bill"
      ? `<p class="muted">No bill was on any screen you added. Add the cart or payment screen to check the price.</p>`
      : `<table class="kv"><tbody>
          ${price.product_price != null ? `<tr><th>Price on the product card</th><td>${money(price.product_price)}</td></tr>` : ""}
          <tr><th>Items</th><td>${money(price.items)}</td></tr>
          ${price.fees.map((f) => `<tr class="${price.not_on_product_page.some((u) => u.label === f.label) ? "hl" : ""}"><th>${esc(f.label)}</th><td>${money(f.amount)}</td></tr>`).join("")}
          ${price.add_ons.map((f) => `<tr><th>${esc(f.label)} <small>add-on</small></th><td>${money(f.amount)}</td></tr>`).join("")}
          <tr class="total"><th>To pay</th><td>${money(price.to_pay)}</td></tr>
        </tbody></table>
        <p>${price.on_top > 0 ? `${money(price.on_top)} on top of the items.` : "Nothing on top of the items."}
           ${price.not_on_product_page.length ? `Not on the product page: ${price.not_on_product_page.map((f) => esc(f.label)).join(", ")}.` : price.product_page_seen ? "Every fee was on the product page." : "No product page was opened before the cart, so fees were not compared."}
           ${price.adds_up ? "The lines add up to the total." : "The lines did not add up to the total on screen; some may have been off screen."}</p>`;

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Zhapto self-audit · ${esc(walk.site)}</title>
<style>
:root{--ink:#0b0b0c;--paper:#fff;--void:#f1f1ee;--dim:#55554f;--red:#ff3b1f}
*{box-sizing:border-box}body{margin:0;background:var(--void);color:var(--ink);font:15px/1.5 -apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif}
.wrap{max-width:980px;margin:0 auto;padding:32px 20px 64px}h1,h2{text-transform:uppercase;letter-spacing:-.01em;line-height:1;margin:0 0 12px}
h1{font-size:34px}h2{font-size:20px;margin-top:40px;padding-top:16px;border-top:3px solid var(--ink)}
.muted{color:var(--dim)}.mono,code,.hash{font-family:ui-monospace,Menlo,Consolas,monospace}
.head{background:var(--ink);color:var(--paper);padding:20px;margin-bottom:20px}.head p{margin:4px 0 0;opacity:.85}
.notice{border:2px solid var(--ink);background:var(--paper);padding:12px 14px;margin:12px 0}
table{border-collapse:collapse;width:100%;background:var(--paper);border:2px solid var(--ink)}th,td{text-align:left;padding:9px 12px;border-bottom:1px solid var(--ink);vertical-align:top}
.kv td{text-align:right;font-family:ui-monospace,Menlo,Consolas,monospace}.kv .total th,.kv .total td{font-weight:800;border-top:2px solid var(--ink)}
.hl th,.hl td{background:var(--red);color:var(--paper)}small{color:inherit;opacity:.7;font-weight:400}
.st{font:700 11px/1 ui-monospace,Menlo,monospace;text-transform:uppercase;padding:4px 6px;border:1.5px solid var(--dim);color:var(--dim);white-space:nowrap}
.st--found{background:var(--red);border-color:var(--red);color:#fff}.st--check{background:var(--ink);border-color:var(--ink);color:#fff}
.no{font:800 18px/1 ui-monospace,Menlo,monospace;width:44px}.ev{margin:4px 0 0}.ev b{font-family:ui-monospace,Menlo,monospace;font-weight:600}
.step{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:18px;background:var(--paper);border:2px solid var(--ink);padding:16px;margin:16px 0}
.step img{width:100%;border:1px solid var(--ink);display:block}.url{word-break:break-all;font:12px ui-monospace,Menlo,monospace;color:var(--dim)}
.hash{font-size:11px;word-break:break-all;color:var(--dim)}@media(max-width:720px){.step{grid-template-columns:1fr}}
@media print{body{background:#fff}.step{break-inside:avoid}}
</style></head><body><div class="wrap">
<div class="head"><h1>Self-audit: ${esc(walk.site)}</h1>
<p class="mono">${steps.length} screen${steps.length === 1 ? "" : "s"} · ${esc(when(walk.started_at))} to ${esc(when(finished))} · ${esc(json.tool)}</p>
<p>${nFound} found · ${nCheck} to check · against the 13 dark patterns in the CCPA Guidelines, 2023</p></div>
<div class="notice">Recorded by a shopper on their own account, in their own browser. Payment was not made. This is technical evidence for a complaint,
not a legal finding and not a signed audit certificate. <b>The screenshots may show your name, phone number and address: crop them before you share this file.</b></div>

<h2>Price check</h2>${priceHtml}

<h2>All 13 CCPA dark patterns</h2>
<p class="muted"><b>Found</b>: a rule matched clearly, like a paid add-on already ticked. <b>Check this</b>: it looks like the pattern, but only you can confirm it. <b>Not seen</b>: checked, and nothing showed up on the screens you added; not proof the app is clean. <b>Not checked</b>: a screen it needs was not added.</p>
<table><tbody>${checks.map((r) => `<tr><td class="no">${String(r.annexure).padStart(2, "0")}</td><td><b>${esc(r.name)}</b>
${r.evidence.length ? r.evidence.map((e) => `<p class="ev"><b>Step ${e.step}:</b> ${esc(e.text)}</p>`).join("") : `<p class="ev muted">${esc(r.limit || "Checked: " + (r.checked || ""))}</p>`}</td>
<td><span class="st st--${r.status}">${WORD[r.status]}</span></td></tr>`).join("")}</tbody></table>

<h2>Screens</h2>
${steps.map((s) => `<section class="step"><div>${s.shot ? `<img src="${s.shot.data}" alt="Step ${s.n}: ${esc(s.title)}">` : `<p class="muted">No screenshot: this page blocked capture.</p>`}</div>
<div><h3 style="margin:0 0 6px">Step ${s.n}</h3><p class="url">${esc(s.url)}</p><p class="mono">${esc(when(s.at))}</p>
${s.bill && s.bill.total != null ? `<p>Items ${money(s.bill.base)} → to pay <b>${money(s.bill.total)}</b></p>` : ""}
${(s.findings || []).length ? `<ul>${s.findings.map((f) => `<li><b>${String(f.no).padStart(2, "0")} ${esc(f.name)}</b>${f.confirmed ? "" : " (check this)"}: ${esc(f.evidence)}</li>`).join("")}</ul>` : `<p class="muted">No dark pattern flagged on this screen.</p>`}
${s.shot ? `<p class="hash">Screenshot SHA-256 ${esc(s.shot.sha256)}</p>` : ""}</div></section>`).join("")}

<h2>What you can do with this</h2>
<p>Call the National Consumer Helpline on 1915 (toll-free), message 88000 01915 on WhatsApp, or file at
<a href="https://consumerhelpline.gov.in/">consumerhelpline.gov.in</a>, and attach this report and the JSON file saved with it.
The rules it checks against are the CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023
(<a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=1983994">PIB, 30 Nov 2023</a>).</p>
</div></body></html>`;
    return { html, json };
  }

  const api = { build, aggregate, priceCheck };
  root.ZhaptoReport = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
