"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Download, ImagePlus, RotateCcw, Share2, TriangleAlert } from "lucide-react";
import E from "@/lib/engine.js";
import { analyse, recompute, type Analysis, type Line } from "@/lib/scan/bill-ocr.mjs";
import C, { type OcrLine } from "@/lib/checklist.js";

type Shot = { id: string; name: string; url: string; file: Blob; status: "waiting" | "reading" | "done" | "error"; text?: string; lines?: OcrLine[] };

const money = (n: number | null | undefined) =>
  n == null ? "–" : (n < 0 ? "−₹" : "₹") + Math.abs(n).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const KINDS = [["item", "Item"], ["fee", "Fee"], ["addon", "Add-on"], ["discount", "Discount"], ["total", "Total"], ["ignore", "Not part of the bill"]] as const;

async function sha256(b: Blob) {
  const h = await crypto.subtle.digest("SHA-256", await b.arrayBuffer());
  return Array.from(new Uint8Array(h)).map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** OCR reads dark text on a light background best. Phone apps in dark mode are the opposite, and their small
 *  labels ("3 left") are only a few pixels tall, so: greyscale, flip dark screens to light, and upscale small shots.
 *  Runs on this device in a canvas; the picture never leaves the phone. */
async function prepare(blob: Blob): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(blob);
    const scale = bmp.width < 1400 ? 2 : 1;
    const c = document.createElement("canvas");
    c.width = bmp.width * scale; c.height = bmp.height * scale;
    const g = c.getContext("2d", { willReadFrequently: true });
    if (!g) return blob;
    g.imageSmoothingQuality = "high";
    g.drawImage(bmp, 0, 0, c.width, c.height);
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) { const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; d[i] = y; sum += y; }
    const dark = sum / (d.length / 4) < 110;
    for (let i = 0; i < d.length; i += 4) {
      let y = dark ? 255 - d[i] : d[i];
      y = Math.max(0, Math.min(255, (y - 128) * 1.35 + 128)); // a little more contrast for faint grey text
      d[i] = d[i + 1] = d[i + 2] = y;
    }
    g.putImageData(img, 0, 0);
    return await new Promise<Blob>((res) => c.toBlob((b) => res(b || blob), "image/png"));
  } catch {
    return blob;
  }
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
  const { data } = await worker.recognize(await prepare(blob), {}, { text: true, blocks: true });
  // line boxes let us compare the size of a "Not now" with the "Allow" next to it
  const lines: OcrLine[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const b of (data.blocks || []) as any[]) for (const p of b.paragraphs || []) for (const l of p.lines || []) {
    if (l.bbox && l.text) lines.push({ text: String(l.text).trim(), h: l.bbox.y1 - l.bbox.y0, y: l.bbox.y0 });
  }
  return { text: data.text as string, lines };
}

/** What each status means, shown wherever the 13 rows are. */
export function StatusKey() {
  return (
    <dl className="statuskey" aria-label="What the statuses mean">
      <div><dt><span className="checklist__status checklist__status--found">Found</span></dt><dd>A rule matched clearly, like a paid add-on that was already ticked or a fee missing from the product page.</dd></div>
      <div><dt><span className="checklist__status checklist__status--check">Check this</span></dt><dd>It looks like the pattern, but only you can confirm it: whether &ldquo;3 left&rdquo; is true, or whether you chose an add-on.</dd></div>
      <div><dt><span className="checklist__status">Not seen</span></dt><dd>Checked, and nothing showed up on these screens. Not proof the app is clean: add more screens to check more.</dd></div>
    </dl>
  );
}

export function Scanner() {
  const [shots, setShots] = useState<Shot[]>([]);
  const [result, setResult] = useState<Analysis | null>(null);
  const [billLines, setBillLines] = useState<Line[][]>([]);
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
        const { text, lines: boxes } = await ocr(s.file, setProgress);
        done.push({ ...s, status: "done", text, lines: boxes });
        setShots((cur) => cur.map((x) => (x.id === s.id ? { ...x, status: "done", text } : x)));
      } catch {
        setShots((cur) => cur.map((x) => (x.id === s.id ? { ...x, status: "error" } : x)));
      }
    }
    const a = analyse(done.map((s) => ({ name: s.name, text: s.text || "", lines: s.lines })));
    setResult(a); setBillLines(a.bills.map((b) => b.lines)); setBusy(false); setProgress(0);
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

  // one slip per order: each screenshot with its own total is its own bill
  const slips = result ? result.bills.map((b, k) => {
    const lines = billLines[k] || b.lines;
    const edited = lines !== b.lines;
    return { ...b, lines, edited, bill: edited ? recompute(lines) : b.bill };
  }) : [];
  const edited = slips.some((x) => x.edited);

  function edit(k: number, i: number, patch: Partial<Line>) {
    setBillLines((cur) => cur.map((ls, kk) => (kk !== k ? ls : ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))));
  }

  async function saveEvidence() {
    if (!result) return;
    const images = await Promise.all(shots.map(async (s) => ({ file: s.name, sha256: await sha256(s.file), ocr_text: s.text || "" })));
    const evidence = {
      tool: "Zhapto screenshot scanner 1.1", standard: "CCPA Guidelines for Prevention and Regulation of Dark Patterns, 2023 (Annexure 1)",
      captured_at: new Date().toISOString(), read_on_device: true, edited_by_user: !!edited,
      // 1. the 13 patterns, one row each: found, to check, clear or not checked yet, with what was checked
      dark_pattern_checks: result.checklist,
      // 2. the money, separately: items against the amount to pay
      price_check: slips.map(({ names, bill, lines }) => bill && { screenshots: names, items: bill.base, to_pay: bill.total, on_top_of_items: bill.extra, adds_up: bill.consistent,
          lines: lines.map(({ label, amount, kind }) => ({ label, amount, kind })),
          fees: bill.fees.map((f) => ({ label: f.label, amount: f.amount })), add_ons: bill.addons.map((f) => ({ label: f.label, amount: f.amount })), discount: bill.discount }),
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
    const flags = result ? result.checklist.filter((r) => r.status === "found" || r.status === "check").map((r) => `${String(r.annexure).padStart(2, "0")} ${r.name}`) : [];
    const read = slips.filter((x) => x.bill);
    if (!read.length) {
      const text = `Zhapto checked these screenshots against the 13 CCPA dark patterns: ${flags.length ? flags.join(", ") : "nothing flagged"}.`;
      try { if (navigator.share) await navigator.share({ title: "Checked by Zhapto", text }); else { await navigator.clipboard.writeText(text); setNote("Summary copied."); } } catch { /* closed */ }
      return;
    }
    const one = (b: NonNullable<(typeof read)[number]["bill"]>) => {
      const fees = [...b.fees, ...b.addons].map((f) => `${f.label} ${money(f.amount ?? null)}`).join(", ");
      return `items ${money(b.base)}, to pay ${money(b.total)}` + (b.extra ? ` (${money(b.extra)} on top: ${fees})` : "");
    };
    const text = (read.length === 1 ? `Zhapto read this bill: ${one(read[0].bill!)}` : `Zhapto read ${read.length} bills: ${read.map((x, k) => `order ${k + 1}, ${one(x.bill!)}`).join("; ")}`) +
      `. CCPA dark patterns: ${flags.length ? flags.join(", ") : "nothing flagged"}.`;
    try {
      if (navigator.share) await navigator.share({ title: "Bill read by Zhapto", text });
      else { await navigator.clipboard.writeText(text); setNote("Summary copied."); }
    } catch { /* the person closed the share sheet */ }
  }

  function reset() {
    shots.forEach((s) => URL.revokeObjectURL(s.url));
    setShots([]); setResult(null); setBillLines([]); setNote("");
    // back to the top, where the next screenshots are chosen
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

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
          {slips.length ? (
            <div className="scan-slips">
              {slips.length > 1 && <p className="small muted scan-slips__note">{slips.length} separate orders in these screenshots. Each is read on its own and never added to another.</p>}
              {slips.map((x, k) => {
                const bill = x.bill;
                const adds = bill ? bill.consistent : false;
                return (
                  <div className="receipt scan-slip" key={k}>
                    <div className="receipt__head"><b>{slips.length > 1 ? `Order ${k + 1} as read` : "Bill as read"}</b><span>{x.names.join(", ")} · read on this phone</span></div>
                    <div className={`scan-check ${adds ? "scan-check--ok" : "scan-check--bad"}`}>
                      {adds ? <CheckCircle2 aria-hidden="true" /> : <TriangleAlert aria-hidden="true" />}
                      <span>{adds ? (x.edited ? "Adds up after your edits." : "Adds up: every line was checked against the total.") : "These lines do not add up to the total. Check the highlighted amounts, or add the screenshot that shows the rest of the bill."}</span>
                    </div>
                    <ol className="scan-lines">
                      {x.lines.map((l, i) => (
                        <li key={i} className={`scan-line scan-line--${l.kind}`}>
                          <label className="sr-only" htmlFor={`amt-${k}-${i}`}>Amount for {l.label}</label>
                          <span className="scan-line__label">{l.label}</span>
                          <select aria-label={`What ${l.label} is`} value={l.kind} onChange={(e) => edit(k, i, { kind: e.target.value })}>
                            {KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                          </select>
                          <input id={`amt-${k}-${i}`} inputMode="decimal" value={l.amount} onChange={(e) => edit(k, i, { amount: Number(e.target.value.replace(/[^\d.-]/g, "")) || 0 })} />
                        </li>
                      ))}
                    </ol>
                    {bill && (<>
                      <hr />
                      <div className="receipt__row"><span>Items</span><span>{money(bill.base)}</span></div>
                      {bill.extra != null && <div className={`receipt__row ${bill.extra > 0 ? "receipt__row--hl" : ""}`}><span>On top of the items</span><span>{bill.extra > 0 ? "+" : ""}{money(bill.extra)}</span></div>}
                      <div className="receipt__row receipt__row--total"><span>To pay</span><span>{money(bill.total)}</span></div>
                      {x.undisclosed.length > 0 && <div className="receipt__note receipt__note--hl">Not on the product page: {x.undisclosed.map((f) => f.label).join(", ")}</div>}
                      {bill.fees.length > 0 && !result.productSeen && <div className="receipt__note">Add a product-page screenshot to check which fees it showed.</div>}
                    </>)}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="notice">No bill in these screenshots, so there is no price check. The 13 dark-pattern checks below still ran. For the price check, add the screen that shows &ldquo;To pay&rdquo; or &ldquo;Grand total&rdquo;.</p>
          )}

          <div className="scan-findings">
            <h2 className="h3" id="checks-h">All 13 CCPA dark patterns</h2>
            <p className="small muted">
              {(() => { const n = (k: string) => result.checklist.filter((r) => r.status === k).length; return `${n("found")} found · ${n("check")} to check · ${n("clear")} not seen${n("not_read") ? ` · ${n("not_read")} not checked yet` : ""}`; })()}
            </p>
            <StatusKey />
            <ol className="checklist" aria-labelledby="checks-h">
              {result.checklist.map((r) => (
                <li key={r.pattern} className={`checklist__row checklist__row--${r.status}`}>
                  <span className="checklist__no">{String(r.annexure).padStart(2, "0")}</span>
                  <div>
                    <b>{r.name}</b> <span className="checklist__status">{C.STATUS_TEXT[r.status]}</span>
                    {r.evidence.map((e, i) => <span key={i} className="checklist__ev">{e.text}</span>)}
                    {!r.evidence.length && <span className="checklist__ev muted">{r.limit || `Checked: ${r.checked}`}</span>}
                    {r.evidence.length > 0 && r.limit && <span className="checklist__ev muted">{r.limit}</span>}
                  </div>
                </li>
              ))}
            </ol>
            <p className="small muted">A screenshot shows words, prices and text sizes, not which boxes were ticked for you or what is in the page code. Use the extension on a computer for those.</p>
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
