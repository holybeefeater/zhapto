/* Zhapto popup: status for the current tab, opt-in for other sites, local evidence export. */
"use strict";

const $ = (s) => document.querySelector(s);
const main = $("#main");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = (n) => (n == null ? "–" : "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 }));

async function activeTab() {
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
    <ol class="checks__list">${rows.map((r) => `<li class="check check--${r.status}"><span class="check__no">${String(r.annexure).padStart(2, "0")}</span>
      <span><b>${esc(r.name)}</b> <span class="check__status">${STATUS_TEXT[r.status]}</span>
      <span class="ev">${esc(r.evidence.length ? r.evidence[0].text : r.limit || "Checked: " + r.checked)}</span></span></li>`).join("")}</ol></details>`;
}

function renderStatus(tab, s) {
  const count = s.findings.length;
  const c = $("#count");
  c.hidden = false;
  const f = s.findings.filter((x) => x.confirmed).length, k = count - f;
  c.textContent = !count ? "0 found" : k && f ? `${f} found · ${k} to check` : k ? `${k} to check` : `${f} found`;
  const b = s.bill;
  const hidden = b ? (b.undisclosed || []).reduce((t, f) => t + (f.amount || 0), 0) : 0;
  main.innerHTML = `
    <div class="site"><b>${esc(s.title || new URL(tab.url).hostname)}</b><span>${esc(s.url)}</span></div>
    ${b && b.base != null ? `<div class="meter"><span class="muted">Items → to pay</span><span class="big">${money(b.base)} → <span class="${b.extra > 0 ? "hl" : ""}">${money(b.total)}</span></span><span class="muted">${hidden ? `${money(hidden)} in fees was not on the product page` : b.extra > 0 ? `+${money(b.extra)} in fees and add-ons` : "Nothing charged on top of the items"}</span></div>` : ""}
    ${count ? `<ul>${s.findings.map((f) => `<li><span class="no ${f.confirmed ? "" : "no--review"}">${String(f.no).padStart(2, "0")}</span><span><b>${esc(f.name)}</b><span class="ev">${esc(f.evidence)}</span></span></li>`).join("")}</ul>` : `<p class="pad muted">No dark patterns found on this page.</p>`}
    ${checksHtml(s.checklist)}
    <div class="actions">
      ${s.untick ? `<button class="btn btn--primary" id="untick">Untick ${s.untick} add-on${s.untick > 1 ? "s" : ""}</button>` : ""}
      <button class="btn" id="evidence">Save evidence</button>
      <button class="btn" id="marks">${s.marks ? "Hide marks on the page" : "Show marks on the page"}</button>
    </div>
    <p class="status" id="status" role="status"></p>`;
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
