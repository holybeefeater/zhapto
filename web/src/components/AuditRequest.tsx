"use client";

import { useState } from "react";
import { ArrowRight } from "lucide-react";

const TO = process.env.NEXT_PUBLIC_AUDIT_EMAIL || "audits@zhapto.example";

const FLOWS = [
  "Search to payment",
  "Add-ons and memberships",
  "Subscriptions and free trials",
  "Cancellation and refunds",
  "Sign-up and consent",
  "Ads and sponsored listings",
];
const PLANS = ["Annual certificate", "Pre-launch check", "Continuous"];

/** No backend by design: the brief opens the visitor's mail app with every answer filled in. */
export function AuditRequest() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState(false);
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const company = String(f.get("company") || "").trim();
    const email = String(f.get("email") || "").trim();
    const apps = String(f.get("apps") || "").trim();
    const flows = f.getAll("flows").map(String);
    const plan = String(f.get("plan") || "");
    const notes = String(f.get("notes") || "").trim();
    const errs: Record<string, string> = {};
    if (!company) errs.company = "Write your company's name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.email = "Write a work email we can reply to, like name@company.in.";
    if (!apps) errs.apps = "Name at least one app or website to audit.";
    setErrors(errs);
    if (Object.keys(errs).length) {
      document.getElementById(Object.keys(errs)[0])?.focus();
      return;
    }
    const body = [
      `Company: ${company}`, `Reply to: ${email}`, `Apps and websites: ${apps}`,
      `Flows to walk: ${flows.length ? flows.join(", ") : "to be scoped together"}`, `Plan: ${plan || "not sure yet"}`,
      notes ? `Notes: ${notes}` : "",
    ].filter(Boolean).join("\n");
    window.location.href = `mailto:${TO}?subject=${encodeURIComponent(`Dark-pattern audit brief: ${company}`)}&body=${encodeURIComponent(body + "\n")}`;
    setOpened(true);
  }

  const err = (k: string) => errors[k] && <span className="brief__err" id={`${k}-err`}>{errors[k]}</span>;
  const aria = (k: string) => ({ "aria-invalid": !!errors[k], "aria-describedby": errors[k] ? `${k}-err` : undefined });

  return (
    <form className="brief" onSubmit={submit} noValidate aria-labelledby="brief-title">
      <header className="brief__head">
        <span id="brief-title">Audit brief</span>
        <span className="brief__meta">ZX-1 · {today}</span>
      </header>

      <div className={`brief__row ${errors.company ? "is-bad" : ""}`}>
        <label htmlFor="company"><i>01</i>Company</label>
        <input id="company" name="company" autoComplete="organization" placeholder="Legal or trading name" {...aria("company")} />
        {err("company")}
      </div>
      <div className={`brief__row ${errors.email ? "is-bad" : ""}`}>
        <label htmlFor="email"><i>02</i>Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="name@company.in" {...aria("email")} />
        {err("email")}
      </div>
      <div className={`brief__row ${errors.apps ? "is-bad" : ""}`}>
        <label htmlFor="apps"><i>03</i>Apps and websites</label>
        <input id="apps" name="apps" placeholder="Website, Android app, iOS app" {...aria("apps")} />
        {err("apps")}
      </div>

      <fieldset className="brief__row brief__row--choices">
        <legend><i>04</i>Flows to walk</legend>
        <div className="brief__chips">
          {FLOWS.map((f) => (
            <label key={f} className="chipbox"><input type="checkbox" name="flows" value={f} /><span>{f}</span></label>
          ))}
        </div>
      </fieldset>

      <fieldset className="brief__row brief__row--choices">
        <legend><i>05</i>Plan</legend>
        <div className="brief__chips">
          {PLANS.map((p) => (
            <label key={p} className="chipbox chipbox--radio"><input type="radio" name="plan" value={p} /><span>{p}</span></label>
          ))}
        </div>
      </fieldset>

      <div className="brief__row">
        <label htmlFor="notes"><i>06</i>Notes <small>optional</small></label>
        <textarea id="notes" name="notes" rows={2} placeholder="Release dates, test accounts, pin codes, add-ons you sell" />
      </div>

      <footer className="brief__foot">
        <p className="small muted">Opens your mail app with this brief filled in. Nothing is sent from this page.</p>
        <button className="btn btn--primary" type="submit">Send the brief<ArrowRight aria-hidden="true" /></button>
      </footer>
      {opened && <p className="brief__done" role="status">Your mail app opened with the brief. Send it from there; we reply with a scope and a date for the first walk.</p>}
    </form>
  );
}
