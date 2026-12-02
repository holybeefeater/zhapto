/* Zhapto content script: observes the checkout, runs the engine, draws the x-ray overlay.
 * Nothing leaves the browser: state lives in chrome.storage.session (cleared when the browser closes). */
(function () {
  "use strict";
  if (window.__zhaptoLoaded) return;
  window.__zhaptoLoaded = true;
  const E = globalThis.ZhaptoEngine;
  const C = globalThis.ZhaptoChecklist;
  const NS = "zx";

  // ---------------------------------------------------------------- session state (per tab + site)
  let tabId = "t";
  const key = (k) => `${NS}:${tabId}:${location.origin}:${k}`;
  async function sget(k, dflt) {
    try { const o = await chrome.storage.session.get(key(k)); return o[key(k)] ?? dflt; } catch { return dflt; }
  }
  async function sset(k, v) { try { await chrome.storage.session.set({ [key(k)]: v }); } catch { /* storage unavailable */ } }

  const view = { timersStored: false, dialogsCounted: new Set() };
  let state = { findings: [], bill: null, marks: true, collapsed: false, plan: [], checklist: [], checksOpen: false };
  const PRODUCT_TTL_MS = 60 * 60 * 1000; // the product page we remember is the last one, for an hour

  // ---------------------------------------------------------------- price next to a clicked "Add/Buy/Book"
  const AMT = /(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d{1,2})?/i;
  function isStruck(n) {
    for (let i = 0; i < 3 && n && n.nodeType === 1; i++, n = n.parentElement) {
      if (["DEL", "S", "STRIKE"].includes(n.tagName)) return true;
      if ((getComputedStyle(n).textDecorationLine || "").includes("line-through")) return true;
    }
    return false;
  }
  function priceNear(el) {
    const own = (el.innerText || "").match(AMT);
    if (own) return { text: own[0], context: ((el.parentElement || el).innerText || "").replace(/\s+/g, " ").trim().slice(0, 300) };
    let n = el.parentElement;
    for (let i = 0; i < 6 && n; i++, n = n.parentElement) {
      const leaves = Array.from(n.querySelectorAll("*")).filter((x) => x.children.length === 0 && AMT.test(x.innerText || ""));
      const ok = leaves.filter((x) => !isStruck(x) && x !== el && !x.closest("button"));
      if (ok.length) return { text: ok[0].innerText.trim(), context: (n.innerText || "").replace(/\s+/g, " ").trim().slice(0, 300) };
    }
    return null;
  }
  document.addEventListener("click", (ev) => {
    const t = ev.target instanceof Element ? ev.target.closest("button, a, [role=button], input[type=submit]") : null;
    if (!t || t.closest("zhapto-xray")) return;
    const label = (t.innerText || t.getAttribute("aria-label") || t.value || "").trim();
    if (!E.regex.ADD_INTENT_RE.test(label)) return;
    // Remember what the product page said, so fees that first appear in the bill can be told apart.
    const near = priceNear(t);
    sset("product", { text: (document.body.innerText || "").slice(0, 30000), price: near ? E.parseInr(near.text) : null, url: location.href, at: Date.now() });
  }, true);

  // ---------------------------------------------------------------- ad blocker
  // An ad blocker hides sponsored listings before Zhapto can read them, so the "disguised advertisement" check
  // would be incomplete. Detect cosmetic filtering with a bait element the common filter lists hide.
  async function detectAdBlocker() {
    const bait = document.createElement("div");
    bait.className = "ad ads adsbox ad-banner ad-placement sponsored-ad textAd banner_ad";
    bait.setAttribute("data-zx-bait", "");
    bait.setAttribute("aria-hidden", "true");
    bait.style.cssText = "position:absolute!important;left:-10000px!important;top:-10000px!important;width:10px;height:10px;pointer-events:none;";
    bait.innerHTML = "&nbsp;";
    (document.body || document.documentElement).appendChild(bait);
    await new Promise((r) => setTimeout(r, 350));
    const cs = getComputedStyle(bait);
    const hidden = !bait.isConnected || bait.offsetHeight === 0 || cs.display === "none" || cs.visibility === "hidden";
    bait.remove();
    return hidden;
  }

  // ---------------------------------------------------------------- scanning
  async function scan() {
    let snap;
    try { snap = globalThis.zhaptoSnapshot(); } catch { return; }
    snap.step = 0;
    const now = Date.now();

    // timers: compare with the last page view of the same countdown
    const timers = await sget("timers", {});
    const resets = [];
    for (const t of snap.timers || []) {
      t.seconds = timerSeconds(t.text);
      const prev = timers[t.key];
      if (E.timerVerdict(prev, t, now)) resets.push({ prev, cur: t });
    }
    if (!view.timersStored) {
      for (const t of snap.timers || []) if (t.seconds != null && !timers[t.key]) timers[t.key] = { seconds: t.seconds, t: now, text: t.text };
      if ((snap.timers || []).length) { view.timersStored = true; await sset("timers", timers); }
    }
    if (resets.length) {
      snap.timer_reset = true;
      snap.timers_before = resets.map((r) => ({ text: r.prev.text }));
      snap.timers = resets.map((r) => r.cur);
    }

    // dialogs: count each one once per page view
    const counts = await sget("dialogs", {});
    let changed = false;
    for (const d of snap.dialogs || []) {
      const k = E.dialogKey(d.text);
      if (k && !view.dialogsCounted.has(k)) { view.dialogsCounted.add(k); counts[k] = (counts[k] || 0) + 1; changed = true; }
    }
    if (changed) await sset("dialogs", counts);

    const findings = E.runScreen(snap);
    // text rules for real app pages (stock counters, unlabelled card/loan promos, "install the app to continue")
    const have = new Set(findings.map((f) => f.pattern + "|" + f.evidence));
    for (const f of C.textFindings(snap.text)) {
      if (f.pattern === "false_urgency" && findings.some((x) => x.pattern === "false_urgency" && x.rule === "urgency.scarcity_claim") && f.rule === "checklist.stock_counter") continue;
      if (!have.has(f.pattern + "|" + f.evidence)) findings.push(f);
    }
    const nag = E.naggingFinding(snap, counts);
    if (nag) findings.push(nag);
    const product = await sget("product", null);
    const fresh = product && Date.now() - product.at < PRODUCT_TTL_MS ? product : null;
    const bill = E.billBreakdown(snap.line_items);
    const { undisclosed, disclosed, finding } = E.billFinding(snap, bill, fresh ? fresh.text : "");
    if (finding) findings.push(finding);

    state.findings = findings;
    state.bill = bill ? { ...bill, undisclosed, disclosed, product_seen: !!fresh } : null;
    state.snap = snap;
    state.plan = planUntick(snap, findings);
    state.checklist = C.build(findings, { source: "page", billSeen: !!bill, productSeen: !!fresh, adBlocker: state.adBlocker });
    state.product = fresh ? { price: fresh.price, url: fresh.url } : null;
    render();
    try { chrome.runtime.sendMessage({ type: "zx:badge", count: new Set(findings.map((f) => f.pattern)).size }); } catch { /* reloaded extension */ }
  }

  function timerSeconds(text) {
    const m = /(?:(\d{1,2})d\s*)?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})/.exec(text || "");
    if (!m) return null;
    const [d, h, mi, s] = m.slice(1).map((g) => (g ? parseInt(g, 10) : 0));
    return ((d * 24 + h) * 60 + mi) * 60 + s;
  }

  // ---------------------------------------------------------------- untick sneaked add-ons
  const DECLINE = /^(no\b|no thanks|skip|not now|remove|decline|i'll take|i will take)/i;
  function resolve(f) {
    if (f.idx != null) { const el = document.querySelector(`[data-zx-idx="${f.idx}"]`); if (el) return el; }
    if (f.selector) { try { return document.querySelector(f.selector); } catch { return null; } }
    return null;
  }
  function planUntick(snap, findings) {
    const plan = [];
    const used = new Set();
    for (const f of findings.filter((x) => x.pattern === "basket_sneaking")) {
      const el = resolve(f);
      if (!el) continue;
      if ((el.type === "checkbox" || el.getAttribute("role") === "switch" || el.getAttribute("role") === "checkbox")) {
        plan.push({ el, label: f.evidence.replace(/^.*?'(.*)'.*$/, "$1") }); used.add(el);
      } else if (el.type === "radio" && el.name) {
        const alt = Array.from(document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)).find((r) => r !== el && E.parseInr(labelOf(r)) == null);
        if (alt) { plan.push({ el: alt, label: labelOf(el) }); used.add(alt); }
      }
    }
    // add-ons that sit in the bill with only a decline button to remove them (e.g. "No, I'll take the risk")
    const covered = new Set(plan.flatMap((p) => (p.label.toLowerCase().match(/[a-z]{4,}/g) || [])));
    const addons = E.withAmounts(snap.line_items).filter((it) => it.amount > 0 && E.isAddon(it));
    for (const it of addons) {
      const words = (it.label.toLowerCase().match(/[a-z]{4,}/g) || []);
      if (words.some((w) => covered.has(w))) continue; // already removed by unticking its checkbox
      const btn = Array.from(document.querySelectorAll("button, a, [role=button]")).find((b) => {
        if (used.has(b) || b.closest("zhapto-xray") || !DECLINE.test((b.innerText || "").trim())) return false;
        const ctx = (b.closest("section, article, form, div")?.innerText || "").toLowerCase();
        return words.some((w) => ctx.includes(w));
      });
      if (btn && !plan.some((p) => p.el === btn)) { plan.push({ el: btn, label: it.label }); used.add(btn); }
    }
    return plan;
  }
  function labelOf(input) {
    if (input.labels && input.labels.length) return input.labels[0].innerText.trim();
    return (input.closest("label")?.innerText || input.getAttribute("aria-label") || "").trim();
  }
  async function untick() {
    const done = [];
    for (const step of state.plan) {
      if (!document.contains(step.el)) continue;
      if (step.el.type === "checkbox" && !step.el.checked) continue;
      step.el.click();
      done.push(step.label);
    }
    await new Promise((r) => setTimeout(r, 400));
    await scan();
    return done;
  }

  // ---------------------------------------------------------------- overlay (shadow DOM)
  const host = document.createElement("zhapto-xray");
  host.style.cssText = "all: initial; position: absolute; top: 0; left: 0; width: 0; height: 0; z-index: 2147483646;";
  const shadow = host.attachShadow({ mode: "open" });
  const fontCss = document.createElement("style");
  fontCss.textContent = `
    @font-face { font-family: "Zhapto Display"; font-weight: 100 900; font-stretch: 50% 150%; font-display: swap; src: url("${chrome.runtime.getURL("fonts/display-900.woff2")}") format("woff2"); }
    @font-face { font-family: "Zhapto Text"; font-weight: 100 900; font-display: swap; src: url("${chrome.runtime.getURL("fonts/text.woff2")}") format("woff2"); }
    @font-face { font-family: "Zhapto Mono"; font-weight: 100 900; font-display: swap; src: url("${chrome.runtime.getURL("fonts/mono.woff2")}") format("woff2"); }
    @font-face { font-family: "Zhapto Display"; font-weight: 100 900; font-stretch: 50% 150%; font-display: swap; src: url("${chrome.runtime.getURL("fonts/display-900-ext.woff2")}") format("woff2"); unicode-range: U+0100-02BA, U+1E00-1EFF, U+20A0-20C0, U+2113, U+A720-A7FF; }
    @font-face { font-family: "Zhapto Text"; font-weight: 100 900; font-display: swap; src: url("${chrome.runtime.getURL("fonts/text-ext.woff2")}") format("woff2"); unicode-range: U+0100-02BA, U+1E00-1EFF, U+20A0-20C0, U+2113, U+A720-A7FF; }
    @font-face { font-family: "Zhapto Mono"; font-weight: 100 900; font-display: swap; src: url("${chrome.runtime.getURL("fonts/mono-ext.woff2")}") format("woff2"); unicode-range: U+0100-02BA, U+1E00-1EFF, U+20A0-20C0, U+2113, U+A720-A7FF; }`;
  shadow.innerHTML = `<link rel="stylesheet" href="${chrome.runtime.getURL("src/overlay.css")}"><div class="marks" part="marks"></div><aside class="panel" aria-label="Zhapto x-ray"></aside>`;
  const marksEl = shadow.querySelector(".marks");
  const panelEl = shadow.querySelector(".panel");

  function mount() {
    if (!document.documentElement.contains(host)) document.documentElement.appendChild(host);
    if (!fontCss.isConnected) (document.head || document.documentElement).appendChild(fontCss);
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => (n == null ? "–" : "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 }));
  const MARK_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><defs><pattern id="zx-l" width="32" height="3" patternUnits="userSpaceOnUse"><rect width="32" height="1.9" fill="#FFFFFF"/></pattern><clipPath id="zx-z"><path d="M6 6h20v5L13.6 21H26v5H6v-5L18.4 11H6z"/></clipPath></defs><rect width="32" height="32" fill="#0B0B0C"/><rect width="32" height="32" fill="url(#zx-l)" clip-path="url(#zx-z)"/><rect x="26" width="6" height="32" fill="#FF3B1F"/></svg>`;

  function byPattern(findings) {
    const m = new Map();
    for (const f of findings) { const cur = m.get(f.pattern); if (!cur || f.confidence > cur.confidence) m.set(f.pattern, f); }
    return [...m.values()].sort((a, b) => E.PATTERNS[a.pattern].no - E.PATTERNS[b.pattern].no);
  }

  // same words as the checklist: proven findings are "found", the rest are "to check"
  function headCount(list) {
    const f = list.filter((x) => x.confirmed).length, c = list.length - f;
    return !list.length ? "0 found" : c && f ? `${f} found · ${c} to check` : c ? `${c} to check` : `${f} found`;
  }

  function render() {
    mount();
    const list = byPattern(state.findings);
    const b = state.bill;
    const sum = (xs) => xs.reduce((t, f) => t + (f.amount || 0), 0);
    let meter;
    if (!b) meter = `<p class="meter meter--empty small">No bill on this page yet. The price meter appears at the cart.</p>`;
    else if (b.base == null) meter = `<div class="meter"><div class="meter__row"><span class="muted">${esc(b.total_label)}</span><span class="big">${money(b.total)}</span></div></div>`;
    else {
      const extras = [...b.fees, ...b.addons];
      const hidden = sum(b.undisclosed);
      const note = !extras.length ? "Nothing charged on top of the items."
        : `+${money(b.extra)}: ${extras.map((f) => `${esc(f.label)} ${money(f.amount)}`).join(", ")}`;
      const where = !b.fees.length ? "" : !b.product_seen ? "Open the product page first to check which fees it showed."
        : hidden ? `${money(hidden)} of fees was not on the product page.` : "Every fee was on the product page.";
      meter = `<div class="meter">
           <div class="meter__row"><span class="muted">Items → to pay</span><span class="big">${money(b.base)} → <b class="${b.extra > 0 ? "hl" : ""}">${money(b.total)}</b></span></div>
           <div class="bar" aria-hidden="true"><i style="width:${Math.min(100, (b.base / Math.max(b.total, b.base, 1)) * 100)}%"></i><i class="bar__hidden" style="width:${Math.min(100, (Math.max(b.extra, 0) / Math.max(b.total, 1)) * 100)}%"></i></div>
           <p class="small mono">${note}</p>
           ${where ? `<p class="small">${where}</p>` : ""}
           ${b.consistent ? "" : `<p class="small muted">These lines do not add up to the total; some may be off screen.</p>`}
         </div>`;
    }
    const items = list.length
      ? `<ul class="list">${list.map((f) => `<li><button class="item" data-key="${esc(f.pattern)}"><span class="no ${f.confirmed ? "" : "no--review"}">${String(E.PATTERNS[f.pattern].no).padStart(2, "0")}</span><span><b>${esc(E.PATTERNS[f.pattern].name)}</b><span class="ev">${esc(f.confirmed ? f.evidence : "Needs review: " + f.evidence)}</span></span></button></li>`).join("")}</ul>`
      : `<p class="clean">No dark patterns found on this page.</p>`;
    const rows = state.checklist || [];
    const nFound = rows.filter((r) => r.status === "found").length, nCheck = rows.filter((r) => r.status === "check").length;
    const checks = rows.length ? `<details class="checks"${state.checksOpen ? " open" : ""}>
        <summary>All 13 CCPA checks <span class="mono">${nFound} found · ${nCheck} to check · ${13 - nFound - nCheck} clear</span></summary>
        <p class="checks__key">Found: a rule matched clearly. Check this: it looks like it, you confirm. Not seen: nothing on this page.</p>
        <ol class="checks__list">${rows.map((r) => `<li class="check check--${r.status}">
          <span class="check__no">${String(r.annexure).padStart(2, "0")}</span>
          <span class="check__body"><b>${esc(r.name)}</b><span class="check__status">${esc(C.STATUS_TEXT[r.status])}</span>
          <span class="ev">${esc(r.evidence.length ? r.evidence[0].text : r.limit || "Checked: " + r.checked)}</span></span></li>`).join("")}</ol>
      </details>` : "";
    const adNote = state.adBlocker ? `<p class="adnote small">An ad blocker is on. Sponsored listings it hides cannot be checked, so row 09 may miss them.</p>` : "";
    panelEl.dataset.collapsed = String(state.collapsed);
    panelEl.innerHTML = `
      <header class="head">
        <span class="brand">${MARK_SVG}<span>Zhapto</span></span>
        <span class="count ${list.length ? "" : "count--zero"}">${headCount(list)}</span>
        <button class="icon" data-act="collapse" aria-expanded="${!state.collapsed}" aria-label="${state.collapsed ? "Open" : "Minimise"} Zhapto panel">${state.collapsed ? "+" : "–"}</button>
      </header>
      <div class="body">
        ${meter}
        ${adNote}
        ${items}
        ${checks}
        <footer class="foot">
          ${state.plan.length ? `<button class="btn btn--primary" data-act="untick">Untick ${state.plan.length} add-on${state.plan.length > 1 ? "s" : ""}</button>` : ""}
          <button class="btn" data-act="marks">${state.marks ? "Hide marks" : "Show marks"}</button>
        </footer>
      </div>`;
    drawMarks();
  }

  function drawMarks() {
    marksEl.innerHTML = "";
    if (!state.marks) return;
    const byEl = new Map(); // one mark per element, every pattern it carries in one tag
    for (const f of state.findings) {
      const el = resolve(f);
      if (!el || !el.getBoundingClientRect) continue;
      if (!byEl.has(el)) byEl.set(el, []);
      if (!byEl.get(el).some((x) => x.pattern === f.pattern)) byEl.get(el).push(f);
    }
    for (const [el, fs] of byEl) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      fs.sort((a, b) => E.PATTERNS[a.pattern].no - E.PATTERNS[b.pattern].no);
      const confirmed = fs.some((f) => f.confirmed);
      const m = document.createElement("div");
      m.className = `mark ${confirmed ? "" : "mark--review"} ${fs.map((f) => `mark--${f.pattern}`).join(" ")}`;
      m.style.cssText = `top:${r.top + scrollY - 3}px;left:${r.left + scrollX - 3}px;width:${r.width + 6}px;height:${r.height + 6}px`;
      m.innerHTML = `<span class="tag">${fs.map((f) => `${String(E.PATTERNS[f.pattern].no).padStart(2, "0")} ${esc(E.PATTERNS[f.pattern].name)}`).join(" · ")}</span>`;
      marksEl.appendChild(m);
    }
  }

  panelEl.addEventListener("toggle", (ev) => { if (ev.target instanceof Element && ev.target.matches(".checks")) state.checksOpen = ev.target.open; }, true);
  panelEl.addEventListener("click", async (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest("button") : null;
    if (!b) return;
    if (b.dataset.act === "collapse") { state.collapsed = !state.collapsed; render(); }
    else if (b.dataset.act === "marks") { state.marks = !state.marks; render(); }
    else if (b.dataset.act === "untick") { await untick(); }
    else if (b.dataset.key) {
      const f = state.findings.find((x) => x.pattern === b.dataset.key && resolve(x));
      const el = f && resolve(f);
      if (el) { el.scrollIntoView({ behavior: "smooth", block: "center" }); const m = marksEl.querySelector(`.mark--${f.pattern}`); if (m) { m.classList.remove("flash"); void m.offsetWidth; m.classList.add("flash"); } }
    }
  });

  // ---------------------------------------------------------------- popup messages
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg?.type === "zx:status") {
      reply({
        url: location.href, title: document.title,
        findings: byPattern(state.findings).map((f) => ({ pattern: f.pattern, no: E.PATTERNS[f.pattern].no, name: E.PATTERNS[f.pattern].name, evidence: f.evidence, confirmed: f.confirmed })),
        bill: state.bill, untick: state.plan.length, marks: state.marks, checklist: state.checklist, adBlocker: !!state.adBlocker,
      });
    } else if (msg?.type === "zx:step") {
      // one screen of a self-audit walk: what the shopper sees right now, nothing more
      reply({
        url: location.href, title: document.title, at: new Date().toISOString(),
        checklist: state.checklist, bill: state.bill, product: state.product || null,
        findings: byPattern(state.findings).map((f) => ({ pattern: f.pattern, no: E.PATTERNS[f.pattern].no, name: E.PATTERNS[f.pattern].name, evidence: f.evidence, confirmed: f.confirmed })),
      });
    } else if (msg?.type === "zx:untick") { untick().then((done) => reply({ done })); return true; }
    else if (msg?.type === "zx:marks") { state.marks = !state.marks; render(); reply({ marks: state.marks }); }
    else if (msg?.type === "zx:evidence") {
      const s = state.snap || {};
      reply({
        tool: `Zhapto extension ${chrome.runtime.getManifest().version}`, standard: "CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (Annexure 1)",
        captured_at: new Date().toISOString(), url: location.href, title: document.title,
        // 1. the 13 patterns, one row each: found, to check, clear or not checked yet, with what was checked
        dark_pattern_checks: state.checklist,
        // 2. the money: items against the amount to pay, separately from the pattern checks
        price_check: state.bill,
        browser: { ad_blocker_active: !!state.adBlocker },
        findings: state.findings.map(({ idx, ...f }) => ({ ...f, name: E.PATTERNS[f.pattern].name, annexure: E.PATTERNS[f.pattern].no })),
        page_data: { line_items: s.line_items || [], dialogs: s.dialogs || [], timers: s.timers || [] },
        note: "Captured locally by the Zhapto extension. Technical evidence, not a legal finding.",
      });
    }
    return false;
  });

  // ---------------------------------------------------------------- lifecycle
  let raf = 0;
  const reposition = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(drawMarks); };
  addEventListener("scroll", reposition, { passive: true });
  addEventListener("resize", reposition);
  let timer = 0;
  const mo = new MutationObserver((muts) => {
    if (muts.every((m) => host.contains(m.target) || m.target === host || (m.target instanceof Element && m.target.closest && m.target.closest("zhapto-xray")))) return;
    if (muts.every((m) => m.type === "attributes" && /^data-zx-/.test(m.attributeName || ""))) return;
    clearTimeout(timer);
    timer = setTimeout(scan, 600);
  });

  (async () => {
    try { const r = await chrome.runtime.sendMessage({ type: "zx:whoami" }); if (r && r.tabId != null) tabId = String(r.tabId); } catch { /* keep default */ }
    state.adBlocker = await detectAdBlocker();
    await scan();
    mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true, attributeFilter: ["checked", "class", "style", "hidden", "aria-checked", "disabled"] });
    // late-loading modals and SPA content
    setTimeout(scan, 1500);
  })();
})();
