import type { Metadata } from "next";
import { AuditRequest } from "@/components/AuditRequest";
import { Stamp } from "@/components/Marks";
import { reportByTarget } from "@/lib/data";

export const metadata: Metadata = {
  title: "Rule 4(15) dark-pattern audits",
  description: "Annual dark-pattern audits for Indian e-commerce platforms, with a signed certificate anyone can verify against the evidence.",
};

export default function Companies() {
  const fair = reportByTarget("fairmart")!;
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Dark-pattern audits for Rule 4(15) certificates</h1>
        <p className="lede muted">
          From 1 January 2027 every e-commerce platform in India must self-audit for dark patterns each year and display a
          certificate that its platform is free of them.<a href="#sources" aria-label="Source 2"><sup>2</sup></a> We run that audit
          and sign the result.
        </p>
        <div className="hero__actions"><a className="btn btn--primary" href="#request">Request an audit</a></div>
      </section>

      <section className="section" aria-labelledby="rule-h">
        <div className="wrap band__grid" style={{ alignItems: "start" }}>
          <div style={{ display: "grid", gap: 18 }}>
            <h2 className="display h2" id="rule-h">What the rule leaves open</h2>
            <p className="lede muted">
              The amendment asks for a yearly self-audit and a displayed certificate. It does not say who audits, how, or what
              the certificate must prove. A certificate nobody can check is a sticker.
            </p>
          </div>
          <dl className="kv" style={{ fontSize: "1rem", alignSelf: "center" }}>
            <dt>Applies to</dt><dd>Every e-commerce entity under the 2020 Rules</dd>
            <dt>Deadline</dt><dd>1 January 2027, then yearly</dd>
            <dt>Standard</dt><dd>CCPA Dark Patterns Guidelines 2023, 13 patterns</dd>
            <dt>Recent orders</dt><dd>9 platforms fined about ₹20 lakh, August 2026</dd>
          </dl>
        </div>
      </section>

      <section className="section" aria-labelledby="how-h">
        <div className="wrap" style={{ display: "grid", gap: 36 }}>
          <h2 className="display h2" id="how-h">How the audit runs</h2>
          <ol className="seq">
            <li><span className="n">1</span><b>Scope the flows</b><span className="muted">Search to payment for each app, with your test accounts, pin codes and the add-ons you sell.</span></li>
            <li><span className="n">2</span><b>Walk every screen</b><span className="muted">The agent records each screen and checks all 13 patterns. Payment is never submitted.</span></li>
            <li><span className="n">3</span><b>Fix and re-walk</b><span className="muted">Each finding names the line, box or button behind it. We re-walk the flow after your fix.</span></li>
            <li><span className="n">4</span><b>Sign the certificate</b><span className="muted">An Ed25519 signature over the evidence bundle, with a public page anyone can verify.</span></li>
          </ol>
        </div>
      </section>

      <section className="section" aria-labelledby="plans-h">
        <div className="wrap" style={{ display: "grid", gap: 28 }}>
          <h2 className="display h2" id="plans-h">Audit plans</h2>
          <div className="table-wrap">
            <table className="plans" style={{ minWidth: 720 }}>
              <thead><tr><td /><th scope="col">Annual certificate</th><th scope="col">Pre-launch check</th><th scope="col">Continuous</th></tr></thead>
              <tbody>
                <tr><th scope="row">For</th><td>The Rule 4(15) yearly audit</td><td>A new checkout, plan or add-on before release</td><td>Platforms that ship weekly</td></tr>
                <tr><th scope="row">Flows</th><td>Every purchase flow you run</td><td>The flows that change</td><td>Every flow, re-walked on each release</td></tr>
                <tr><th scope="row">You receive</th><td>Signed certificate, evidence bundle, public verify page</td><td>Findings report and a re-walk after fixes</td><td>Certificate kept current, alerts on new patterns</td></tr>
                <tr><th scope="row">Price</th><td>Price on request</td><td>Price on request</td><td>Price on request</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="section band" id="request" aria-labelledby="req-h">
        <div className="wrap band__grid" style={{ alignItems: "start" }}>
          <div style={{ display: "grid", gap: 18 }}>
            <h2 className="display h2" id="req-h">Request an audit</h2>
            <p className="lede muted">Tell us the apps and flows. We reply with a scope and a date for the first walk.</p>
            <div style={{ display: "flex", gap: 16, alignItems: "center", marginTop: 8 }}>
              <Stamp verdict="PASS" />
              <a className="link" href={`/reports/${fair.audit_id}/#certificate`} style={{ color: "var(--ink)" }}>See a passing certificate</a>
            </div>
          </div>
          <div className="request-form"><AuditRequest /></div>
        </div>
      </section>
    </>
  );
}
