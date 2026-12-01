"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Download, ImagePlus, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import E from "@/lib/engine.js";
import { analyse, recompute, type Analysis, type Line } from "@/lib/scan/bill-ocr.mjs";

type Shot = { id: string; name: string; url: string; file: Blob; status: "waiting" | "reading" | "done" | "error"; text?: string };

const money = (n: number | null | undefined) =>
  n == null ? "–" : (n < 0 ? "−₹" : "₹") + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const KINDS = [["item", "Item"], ["fee", "Fee"], ["addon", "Add-on"], ["discount", "Discount"], ["total", "Total"], ["ignore", "Not part of the bill"]] as const;

async function sha256(b: Blob) {
  const h = await crypto.subtle.digest("SHA-256", await b.arrayBuffer());
  return Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let workerPromise: Promise<any> | null = null;
async function ocr(blob: Blob, onProgress: (p: number) => void) {
  if (!workerPromise) {
    workerPromise = import("tesseract.js").then(({ createWorker }) =>
      createWorker("eng", 1, {
        workerPath: "/ocr/worker.min.js", corePath: "/ocr/core", langPath: "/ocr/lang", gzip: true, workerBlobURL: false,
        logger: (m: { status: string; progress: number }) => m.status === "recognizing text" && onProgress(m.progress),
      }));
  }
  const worker = await workerPromise;
  const { data } = await worker.recognize(blob);
  return data.text as string;
}

export function Scanner() {
  const [shots, setShots] = useState<Shot[]>([]);
  const [result, setResult] = useState<Analysis | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [note, setNote] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  const run = useCallback(async (files: Blob[], names: string[]) => {
    if (!files.length) return;
    setBusy(true); setResult(null); setNote("");
    const next: Shot[] = files.map((f, i) => ({ id: `${Date.now()}-${i}`, name: names[i] || `screenshot-${i + 1}`, url: URL.createObjectURL(f), file: f, status: "waiting" }));
    setShots(next);
    const done: Shot[] = [];
    for (const s of next) {
      setShots((cur) => cur.map((x) => (x.id === s.id ? { ...x, status: "reading" } : x)));
      try {
        const text = await ocr(s.file, setProgress);
        done.push({ ...s, status: "done", text });
        setShots((cur) => cur.map((x) => (x.id === s.id ? { ...x, status: "done", text } : x)));
      } catch {
        setShots((cur) => cur.map((x) => (x.id === s.id ? { ...x, status: "error" } : x)));
      }
    }
    const a = analyse(done.map((s) => ({ name: s.name, text: s.text || "" })));
    setResult(a); setLines(a.lines); setBusy(false); setProgress(0);
    requestAnimationFrame(() => document.getElementById("scan-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  // screenshots shared from another app land here through the service worker (Android "Share to Zhapto")
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (!params.has("shared") || !("caches" in window)) return;
    (async () => {
      const cache = await caches.open("zx-share");
      const keys = await cache.keys();
      const blobs: Blob[] = [], names: string[] = [];
      for (const k of keys) { const r = await cache.match(k); if (r) { blobs.push(await r.blob()); names.push(decodeURIComponent(k.url.split("/").pop() || "shared")); } await cache.delete(k); }
      history.replaceState(null, "", "/scan/");
      run(blobs, names);
    })();
  }, [run]);

  const bill = result ? (lines === result.lines ? result.bill : recompute(lines)) : null;
  const edited = result && lines !== result.lines;
  const adds = bill ? bill.consistent : false;

  function edit(i: number, patch: Partial<Line>) {
    setLines((cur) => cur.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  async function saveEvidence() {
    if (!result) return;
    const images = await Promise.all(shots.map(async (s) => ({ file: s.name, sha256: await sha256(s.file), ocr_text: s.text || "" })));
    const evidence = {
      tool: "Zhapto screenshot scanner 1.0", standard: "CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (Annexure 1)",
      captured_at: new Date().toISOString(), read_on_device: true, edited_by_user: !!edited,
      bill: bill && { items: bill.base, to_pay: bill.total, on_top_of_items: bill.extra, adds_up: bill.consistent,
        fees: bill.fees.map((f) => ({ label: f.label, amount: f.amount })), add_ons: bill.addons.map((f) => ({ label: f.label, amount: f.amount })), discount: bill.discount },
      lines: lines.map(({ label, amount, kind }) => ({ label, amount, kind })),
      findings: result.findings.map((f) => ({ pattern: f.pattern, annexure: E.PATTERNS[f.pattern].no, name: E.PATTERNS[f.pattern].name, evidence: f.evidence, needs_review: !f.confirmed })),
      images, note: "Read from screenshots on the user's phone. Technical evidence, not a legal finding.",
    };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(evidence, null, 2)], { type: "application/json" }));
    a.download = `zhapto-bill-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    setNote("Saved a findings file to your downloads. Keep the screenshots with it.");
  }

  async function share() {
    if (!bill) return;
    const fees = [...bill.fees, ...bill.addons].map((f) => `${f.label} ${money(f.amount ?? null)}`).join(", ");
    const text = `Zhapto read this bill: items ${money(bill.base)}, to pay ${money(bill.total)}` +
      (bill.extra ? ` (${money(bill.extra)} on top: ${fees})` : "") + `. ${result?.findings.length || 0} CCPA dark-pattern flags.`;
    try {
      if (navigator.share) await navigator.share({ title: "Bill read by Zhapto", text });
      else { await navigator.clipboard.writeText(text); setNote("Summary copied."); }
    } catch { /* the person closed the share sheet */ }
  }

  function reset() { shots.forEach((s) => URL.revokeObjectURL(s.url)); setShots([]); setResult(null); setLines([]); setNote(""); }

  const pick = (list: FileList | null) => list && run(Array.from(list), Array.from(list).map((f) => f.name));

  return (
    <div className="scanner">
      {!result && (
        <div className="scan-drop">
          <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => pick(e.target.files)} />
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target.files)} />
          <button className="btn btn--primary scan-drop__main" onClick={() => input.current?.click()} disabled={busy}>
            <ImagePlus aria-hidden="true" />Choose screenshots
          </button>
          <button className="btn btn--ghost" onClick={() => camera.current?.click()} disabled={busy}><Camera aria-hidden="true" />Photograph a screen</button>
          <p className="small muted">Add the cart or payment screen. Add the product page too and Zhapto can tell which fees it never showed.</p>
        </div>
      )}

      {shots.length > 0 && (
        <ul className="thumbs" aria-live="polite">
          {shots.map((s) => (
            <li key={s.id} className={`thumb thumb--${s.status}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.url} alt={`Screenshot ${s.name}`} />
              <span className="thumb__status">
                {s.status === "reading" ? `Reading ${Math.round(progress * 100)}%` : s.status === "done" ? (result?.screens.find((x) => x.name === s.name)?.isBill ? "Bill" : "Page") : s.status === "error" ? "Could not read" : "Waiting"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {busy && <p className="small muted">Reading on your phone. The first scan also loads the reader (about 6 MB, once).</p>}

      {result && (
        <section id="scan-result" className="scan-result" aria-label="What Zhapto read">
          {bill ? (
            <div className="receipt scan-slip">
              <div className="receipt__head"><b>Bill as read</b><span>{shots.length} screenshot{shots.length > 1 ? "s" : ""} · read on this phone</span></div>
              <div className={`scan-check ${adds ? "scan-check--ok" : "scan-check--bad"}`}>
                {adds ? <CheckCircle2 aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
                <span>{adds ? (edited ? "Adds up after your edits." : "Adds up: every line was checked against the total.") : "These lines do not add up to the total. Check the highlighted amounts, or add the screenshot that shows the rest of the bill."}</span>
              </div>
              <ol className="scan-lines">
                {lines.map((l, i) => (
                  <li key={i} className={`scan-line scan-line--${l.kind}`}>
                    <label className="sr-only" htmlFor={`amt-${i}`}>Amount for {l.label}</label>
                    <span className="scan-line__label">{l.label}</span>
                    <select aria-label={`What ${l.label} is`} value={l.kind} onChange={(e) => edit(i, { kind: e.target.value })}>
                      {KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                    <input id={`amt-${i}`} inputMode="decimal" value={l.amount} onChange={(e) => edit(i, { amount: Number(e.target.value.replace(/[^\d.-]/g, "")) || 0 })} />
                  </li>
                ))}
              </ol>
              <hr />
              <div className="receipt__row"><span>Items</span><span>{money(bill.base)}</span></div>
              {bill.extra != null && <div className={`receipt__row ${bill.extra > 0 ? "receipt__row--hl" : ""}`}><span>On top of the items</span><span>{bill.extra > 0 ? "+" : ""}{money(bill.extra)}</span></div>}
              <div className="receipt__row receipt__row--total"><span>To pay</span><span>{money(bill.total)}</span></div>
              {result.undisclosed.length > 0 && <div className="receipt__note receipt__note--hl">Not on the product page: {result.undisclosed.map((f) => f.label).join(", ")}</div>}
              {bill.fees.length > 0 && !result.productSeen && <div className="receipt__note">Add a product-page screenshot to check which fees it showed.</div>}
            </div>
          ) : (
            <p className="notice">No total was found in these screenshots. Add the screen that shows &ldquo;To pay&rdquo; or &ldquo;Total&rdquo;.</p>
          )}

          <div className="scan-findings">
            <h2 className="h3">{result.findings.length ? `${result.findings.length} CCPA flag${result.findings.length > 1 ? "s" : ""}` : "No CCPA flags in the text"}</h2>
            <ul className="steps">
              {result.findings.map((f, i) => (
                <li key={i} style={{ gridTemplateColumns: "44px 1fr" }}>
                  <span className="ledger__no" style={{ fontSize: "1.8rem", color: f.confirmed ? "var(--riso)" : "var(--bone-dim)" }}>{String(E.PATTERNS[f.pattern].no).padStart(2, "0")}</span>
                  <div><b>{E.PATTERNS[f.pattern].name}{f.confirmed ? "" : " · check this"}</b><span>{f.evidence}</span></div>
                </li>
              ))}
            </ul>
            <p className="small muted">A screenshot shows words and prices, not which boxes are ticked or how big a button is. Use the extension on a computer for those.</p>
            <div className="hero__actions">
              <button className="btn btn--primary" onClick={saveEvidence}><Download aria-hidden="true" />Save evidence</button>
              <button className="btn btn--ghost" onClick={share}><Share2 aria-hidden="true" />Share summary</button>
              <button className="btn btn--ghost" onClick={reset}><RotateCcw aria-hidden="true" />Scan another bill</button>
            </div>
            {note && <p className="small" role="status">{note}</p>}
            <p className="small muted">To complain, call the National Consumer Helpline on 1915 (toll-free), message 88000 01915 on WhatsApp, or file at <a className="link" href="https://consumerhelpline.gov.in/">consumerhelpline.gov.in</a>, and attach the screenshots and this file.</p>
          </div>
        </section>
      )}
    </div>
  );
}
