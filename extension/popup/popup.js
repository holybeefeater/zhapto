/* Zhapto popup: status for the current tab, opt-in for other sites, local evidence export. */
"use strict";

const $ = (s) => document.querySelector(s);
const main = $("#main");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => (n == null ? "–" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));

async function activeTab() {
  // ?tab=<id> lets the end-to-end tests point the popup page at a shop tab; the toolbar popup never passes it
  const forced = new URLSearchParams(location.search).get("tab");
  if (forced) return chrome.tabs.get(Number(forced));
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

function download(name, href) {
  const a = document.createElement("a");
  a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove();
}

async function saveEvidence(tab) {
  const status = $("#status");
  status.textContent = "Saving…";
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const host = new URL(tab.url).hostname.replace(/^www\./, "");
  const evidence = await chrome.tabs.sendMessage(tab.id, { type: "zx:evidence" });
  let shot = null;
  try { shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }); } catch { /* page not capturable */ }
  if (shot) {
    const bytes = await (await fetch(shot)).arrayBuffer();
    evidence.screenshot = { file: `zhapto-${host}-${stamp}.png`, sha256: await sha256(bytes) };
    download(`zhapto-${host}-${stamp}.png`, shot);
  }
  const blob = new Blob([JSON.stringify(evidence, null, 2)], { type: "application/json" });
  download(`zhapto-${host}-${stamp}.json`, URL.createObjectURL(blob));
  status.textContent = shot ? "Saved a screenshot and a JSON file to your Downloads." : "Saved the JSON file. This page blocks screenshots.";
}

async function sha256(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const STATUS_TEXT = { found: "Found", check: "Check this", clear: "Not seen", not_read: "Not checked yet" };
function checksHtml(rows) {
  if (!rows || !rows.length) return "";
  const n = (k) => rows.filter((r) => r.status === k).length;
  return `<details class="checks"><summary>All 13 CCPA checks <span>${n("found")} found · ${n("check")} to check · ${13 - n("found") - n("check")} clear</span></summary>
    <p class="checks__key">Found: a rule matched clearly. Check this: it looks like it, you confirm. Not seen: nothing on this page.</p><ol class="checks__list">${rows.map((r) => `<li class="check check--${r.status}"><span class="check__no">${String(r.annexure).padStart(2, "0")}</span>
      <span><b>${esc(r.name)}</b> <span class="check__status">${STATUS_TEXT[r.status]}</span>
      <span class="ev">${esc(r.evidence.length ? r.evidence[0].text : r.limit || "Checked: " + r.checked)}</span></span></li>`).join("")}</ol></details>`;
}

function renderStatus(tab, s) {
  const count = s.findings.length;
  const c = $("#count");
  c.hidden = false;
  const f = s.findings.filter((x) => x.confirmed).length, k = count - f;
  c.classList.toggle("count--zero", !count);
  c.textContent = !count ? "0 found" : k && f ? `${f} found · ${k} to check` : k ? `${k} to check` : `${f} found`;
  const b = s.bill;
  const hidden = b ? (b.undisclosed || []).reduce((t, f) => t + (f.amount || 0), 0) : 0;
  main.innerHTML = `
    <div class="site"><b>${esc(s.title || new URL(tab.url).hostname)}</b><span>${esc(s.url)}</span></div>
    ${b && b.base != null ? `<div class="meter"><span class="muted">Items → to pay</span><span class="big">${money(b.base)} → <span class="${b.extra > 0 ? "hl" : ""}">${money(b.total)}</span></span><span class="muted">${hidden ? `${money(hidden)} in fees was not on the product page` : b.extra > 0 ? `+${money(b.extra)} in fees and add-ons` : "Nothing charged on top of the items"}</span></div>` : ""}
    ${count ? `<ul>${s.findings.map((f) => `<li><span class="no ${f.confirmed ? "" : "no--review"}">${String(f.no).padStart(2, "0")}</span><span><b>${esc(f.name)}</b><span class="ev">${esc(f.evidence)}</span></span></li>`).join("")}</ul>` : `<p class="pad muted">No dark patterns found on this page.</p>`}
    ${s.adBlocker ? `<p class="pad adnote">An ad blocker is on. Sponsored listings it hides cannot be checked, so row 09 may miss them.</p>` : ""}
    ${checksHtml(s.checklist)}
    <section class="walk" id="walk" aria-label="Audit walk"></section>
    <div class="actions">
      ${s.untick ? `<button class="btn btn--primary" id="untick">Untick ${s.untick} add-on${s.untick > 1 ? "s" : ""}</button>` : ""}
      <button class="btn" id="evidence">Save evidence</button>
      <button class="btn" id="marks">${s.marks ? "Hide marks on the page" : "Show marks on the page"}</button>
    </div>
    <p class="status" id="status" role="status"></p>`;
  renderWalk(tab);
  $("#evidence").onclick = () => saveEvidence(tab).catch((e) => ($("#status").textContent = "Could not save: " + e.message));
  $("#marks").onclick = async () => { await chrome.tabs.sendMessage(tab.id, { type: "zx:marks" }); refresh(); };
  const u = $("#untick");
  if (u) u.onclick = async () => {
    u.disabled = true;
    const r = await chrome.tabs.sendMessage(tab.id, { type: "zx:untick" });
    $("#status").textContent = r.done.length ? `Unticked: ${r.done.join(", ")}` : "Nothing left to untick.";
    setTimeout(refresh, 300);
  };
}

// ---------------------------------------------------------------- self-audit walk
// The shopper walks their own checkout (signed in, their address) and adds each screen; nothing leaves the browser.
const WALK_KEY = "zx:walk";
const MAX_STEPS = 15;
async function getWalk() { try { return (await chrome.storage.session.get(WALK_KEY))[WALK_KEY] || null; } catch { return null; } }
async function setWalk(w) { if (w) await chrome.storage.session.set({ [WALK_KEY]: w }); else await chrome.storage.session.remove(WALK_KEY); }

async function renderWalk(tab) {
  const box = $("#walk");
  if (!box) return;
  const w = await getWalk();
  const host = new URL(tab.url).hostname.replace(/^www\./, "");
  if (!w) {
    box.innerHTML = `<p class="walk__title">Audit this checkout</p>
      <p class="walk__help">Walk it as a shopper: product, cart, payment. Add each screen, then download one report.</p>
      <button class="btn" id="walk-start">Start an audit walk</button>`;
    $("#walk-start").onclick = async () => { await setWalk({ site: host, started_at: new Date().toISOString(), steps: [] }); renderWalk(tab); };
    return;
  }
  const n = w.steps.length;
  box.innerHTML = `<p class="walk__title">Audit walk · ${esc(w.site)} <span>${n} screen${n === 1 ? "" : "s"}</span></p>
    ${n ? `<ol class="walk__steps">${w.steps.map((st) => `<li><span>${st.n}</span>${esc((st.title || st.url).slice(0, 48))}${st.bill && st.bill.total != null ? ` · ${money(st.bill.total)}` : ""}</li>`).join("")}</ol>` : `<p class="walk__help">Open the product page first, then add it.</p>`}
    <div class="walk__actions">
      <button class="btn btn--primary" id="walk-add" ${n >= MAX_STEPS ? "disabled" : ""}>Add this screen</button>
      <button class="btn" id="walk-report" ${n ? "" : "disabled"}>Download report</button>
    </div>
    <button class="walk__discard" id="walk-discard">Discard this walk</button>`;
  $("#walk-add").onclick = () => addStep(tab).catch((e) => ($("#status").textContent = "Could not add the screen: " + e.message));
  $("#walk-report").onclick = () => downloadReport(w);
  $("#walk-discard").onclick = async () => { await setWalk(null); renderWalk(tab); $("#status").textContent = "Walk discarded."; };
}

async function addStep(tab) {
  const w = await getWalk();
  if (!w) return;
  $("#status").textContent = "Adding this screen…";
  const step = await chrome.tabs.sendMessage(tab.id, { type: "zx:step" });
  let shot = null;
  try {
    const data = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 70 });
    const bytes = await (await fetch(data)).arrayBuffer();
    shot = { data, sha256: await sha256(bytes), bytes: bytes.byteLength };
  } catch { /* the page blocks capture; the step is still recorded */ }
  w.steps.push({ n: w.steps.length + 1, ...step, shot });
  try { await setWalk(w); } catch { $("#status").textContent = "The walk is full. Download the report now."; return; }
  $("#status").textContent = `Added screen ${w.steps.length}.`;
  renderWalk(tab);
}

function downloadReport(w) {
  const { html, json } = ZhaptoReport.build(w, { version: chrome.runtime.getManifest().version });
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  const base = `zhapto-audit-${w.site}-${stamp}`;
  download(`${base}.html`, URL.createObjectURL(new Blob([html], { type: "text/html" })));
  download(`${base}.json`, URL.createObjectURL(new Blob([JSON.stringify(json, null, 2)], { type: "application/json" })));
  $("#status").textContent = "Saved the report (HTML) and its data (JSON) to your Downloads.";
}

function renderOff(tab) {
  let origin = null;
  try { const u = new URL(tab.url); if (/^https?:$/.test(u.protocol)) origin = u.origin; } catch { /* chrome:// pages */ }
  main.innerHTML = origin
    ? `<p class="pad">Zhapto is not running on <b>${esc(new URL(origin).hostname)}</b>. It runs on nine Indian apps by default.</p>
       <div class="actions"><button class="btn btn--primary" id="enable">Scan this site</button></div>
       <p class="status" id="status" role="status">Grants access to this one site only. You can remove it in the extension's settings.</p>`
    : `<p class="pad muted">Open a shopping page to use Zhapto.</p>`;
  const b = $("#enable");
  if (b) b.onclick = async () => {
    const ok = await chrome.permissions.request({ origins: [origin + "/*"] });
    if (!ok) { $("#status").textContent = "Access was not granted, so Zhapto stays off on this site."; return; }
    const r = await chrome.runtime.sendMessage({ type: "zx:enable-site", origin, tabId: tab.id });
    if (!r.ok) { $("#status").textContent = "Could not start: " + r.error; return; }
    setTimeout(refresh, 1200);
  };
}

async function refresh() {
  const tab = await activeTab();
  if (!tab) return;
  try {
    const s = await chrome.tabs.sendMessage(tab.id, { type: "zx:status" });
    if (s) renderStatus(tab, s); else renderOff(tab);
  } catch {
    renderOff(tab);
  }
}

refresh();
