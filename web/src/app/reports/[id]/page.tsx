import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Grade, Stamp } from "@/components/Marks";
import { VerifyCertificate } from "@/components/VerifyCertificate";
import { auditIds, getReport, publicKey, rupees, rupees2 } from "@/lib/data";

export const dynamicParams = false;
export function generateStaticParams() {
  return auditIds.map((id) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const r = getReport((await params).id);
  return r ? { title: `${r.display_name} audit`, description: `Dark-pattern audit of ${r.display_name}: ${r.verdict}, ${r.patterns.length} of 13 CCPA patterns found.` } : {};
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const r = getReport((await params).id);
  if (!r) notFound();
  const created = new Date(r.created_at).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const hidden = r.drip.undisclosed.reduce((s, f) => s + (f.amount ?? 0), 0);

  return (
    <>
      <section className="wrap page-head">
        <div className="report-head">
          <div style={{ display: "grid", gap: 16 }}>
            <h1 className="display h1 striped">{r.display_name} audit</h1>
            <p className="lede muted">
              {r.partial
                ? `Public landing page read on ${created} IST. Status: ${r.status}. A landing page is not a checkout, so this app is not graded.`
                : `${r.vertical} checkout walked by the Zhapto agent on ${created} IST, from the product card to the payment screen. Payment was never submitted.`}
            </p>
            {r.case_citation && !r.partial && <p className="small muted" style={{ maxWidth: "70ch" }}>{r.case_citation}</p>}
          </div>
          <div style={{ display: "flex", gap: 22, alignItems: "center" }}>
            <Grade grade={r.grade} />
            <Stamp verdict={r.verdict} />
          </div>
        </div>
      </section>

      {/* audit slip */}
      <section className="wrap" aria-labelledby="slip-h" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 40, alignItems: "start" }}>
        <div className="receipt" style={{ justifySelf: "start" }}>
          <div className="receipt__head"><b id="slip-h">Audit slip</b><span>{r.audit_id}</span></div>
          <div className="receipt__row"><span>Score</span><span>{r.partial ? "not graded" : r.score}</span></div>
          <div className="receipt__row"><span>Patterns found</span><span>{r.patterns.length} / 13</span></div>
          <div className="receipt__row"><span>Screens recorded</span><span>{r.screens.length}</span></div>
          {r.drip.first_shown !== null && (
            <>
              <hr />
              <div className="receipt__row"><span>First price shown</span><span>{rupees2(r.drip.first_shown)}</span></div>
              {r.drip.undisclosed.map((f) => <div key={f.label} className="receipt__row receipt__row--hl"><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>)}
              {r.drip.disclosed.map((f) => <div key={f.label} className="receipt__row"><span>{f.label} (shown upfront)</span><span>{rupees2(f.amount)}</span></div>)}
              {r.drip.addons.map((f) => <div key={f.label} className="receipt__row"><span>{f.label}</span><span>{rupees2(f.amount)}</span></div>)}
              <hr />
              <div className="receipt__row receipt__row--total"><span>Final payable</span><span>{rupees2(r.drip.final_payable)}</span></div>
              <div className="receipt__row"><span>Drip delta</span><span>+{rupees(r.drip.delta_abs)} ({r.drip.delta_pct}%)</span></div>
              <div className="receipt__note">{hidden ? `${rupees(hidden)} of it was never on the product card` : "every fee was shown upfront"}</div>
            </>
          )}
          <hr />
          <div className="receipt__note">{r.stop_reason}</div>
        </div>
        <div style={{ display: "grid", gap: 14 }}>
          <h2 className="h3">Patterns found</h2>
          {r.patterns.length === 0 && <p className="muted">{r.partial ? "None on the public page." : "None. This checkout passed every check."}</p>}
          <ul className="steps">
            {r.patterns.map((p) => (
              <li key={p.id} style={{ gridTemplateColumns: "44px 1fr" }}>
                <span className="ledger__no" style={{ fontSize: "1.8rem", color: p.confirmed ? "var(--riso)" : "var(--bone-dim)" }}>{String(p.annexure_no).padStart(2, "0")}</span>
                <div><b>{p.name}</b><span>{p.confirmed ? "Confirmed" : "Needs review"} · confidence {p.conf.toFixed(2)} · {p.citation}</span></div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* screens */}
      <section className="section" aria-labelledby="screens-h" style={{ marginTop: 72 }}>
        <div className="wrap">
          <h2 className="display h2" id="screens-h" style={{ marginBottom: 12 }}>Screen-by-screen evidence</h2>
          {r.screens.map((s) => (
            <article className="screen" key={s.step} aria-label={`Step ${s.step}: ${s.label}`}>
              <div className="screen__shot">
                {s.screenshot && <img src={s.screenshot} alt={`Step ${s.step} screen of ${r.display_name}: ${s.title || s.label}`} loading="lazy" />}
              </div>
              <div className="screen__meta">
                <h3 className="h3">Step {s.step} · {s.label}</h3>
                <p className="screen__url">{s.url}</p>
                {s.action && <p className="small"><b>Agent action:</b> <span className="muted">{s.action}</span></p>}
                {s.timer_reset !== null && (
                  <p className="small"><b>Timer check:</b> <span className="muted">{s.timers_before.join(", ")} before reload, {s.timers_after.join(", ")} after, {s.timer_reset ? "so it restarted" : "so it kept counting"}</span></p>
                )}
                {s.findings.length === 0 && <p className="small muted">No findings on this screen.</p>}
                {s.findings.map((f, i) => (
                  <div key={i} className={`finding ${f.confirmed ? "finding--confirmed" : ""}`}>
                    <div className="finding__top">
                      <span className="finding__name">{f.name}</span>
                      <span className={`finding__conf ${f.confirmed ? "violation" : "muted"}`}>#{f.annexure} · {f.confidence.toFixed(2)}</span>
                    </div>
                    <p className="finding__ev">{f.evidence}</p>
                    <p className="finding__rule">{f.rule}{f.selector ? ` · ${f.selector}` : ""}</p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* certificate */}
      <section className="section" id="certificate" aria-labelledby="cert-h">
        <div className="wrap" style={{ display: "grid", gap: 28 }}>
          <h2 className="display h2" id="cert-h">{r.certificate ? "Signed certificate" : "Evidence manifest"}</h2>
          {r.certificate ? (
            <div className="cert">
              <dl className="kv">
                <dt>Certificate</dt><dd>{r.certificate.certificate_id}</dd>
                <dt>Verdict</dt><dd>{r.certificate.verdict} · grade {r.certificate.grade} · score {r.certificate.score}</dd>
                <dt>Issued</dt><dd>{r.certificate.issued_at}</dd>
                <dt>Valid until</dt><dd>{r.certificate.valid_until}</dd>
                <dt>Standard</dt><dd>{r.certificate.standard}</dd>
                <dt>Bundle root</dt><dd>{r.certificate.bundle_root}</dd>
                <dt>Auditor key</dt><dd>{r.certificate.public_key}</dd>
                <dt>Signature</dt><dd>{r.certificate.signature}</dd>
              </dl>
              <VerifyCertificate cert={r.certificate} manifest={r.manifest} base={`/evidence/${r.audit_id}`} trustedKey={publicKey} />
            </div>
          ) : (
            <p className="lede muted">Landing-page checks are not certified. Their {Object.keys(r.manifest.files).length} evidence files are still hashed in a manifest so the capture can be checked later.</p>
          )}
        </div>
      </section>
    </>
  );
}
