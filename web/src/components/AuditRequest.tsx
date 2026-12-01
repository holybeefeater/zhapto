"use client";

import { useState } from "react";

const TO = process.env.NEXT_PUBLIC_AUDIT_EMAIL || "audits@zhapto.example";

/** No backend by design: the request opens the visitor's mail app with the details filled in. */
export function AuditRequest() {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [opened, setOpened] = useState(false);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const company = String(f.get("company") || "").trim();
    const email = String(f.get("email") || "").trim();
    const apps = String(f.get("apps") || "").trim();
    const errs: Record<string, string> = {};
    if (!company) errs.company = "Write your company's name.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.email = "Write a work email we can reply to, like name@company.in.";
    if (!apps) errs.apps = "Name at least one app or website to audit.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const body = `Company: ${company}\nReply to: ${email}\nApps and flows to audit:\n${apps}\n`;
    window.location.href = `mailto:${TO}?subject=${encodeURIComponent(`Rule 4(15) audit request: ${company}`)}&body=${encodeURIComponent(body)}`;
    setOpened(true);
  }

  return (
    <form className="form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="company">Company</label>
        <input id="company" name="company" autoComplete="organization" aria-invalid={!!errors.company} aria-describedby={errors.company ? "company-err" : undefined} />
        {errors.company && <span className="field__err" id="company-err">{errors.company}</span>}
      </div>
      <div className="field">
        <label htmlFor="email">Work email</label>
        <input id="email" name="email" type="email" autoComplete="email" aria-invalid={!!errors.email} aria-describedby={errors.email ? "email-err" : undefined} />
        {errors.email && <span className="field__err" id="email-err">{errors.email}</span>}
      </div>
      <div className="field">
        <label htmlFor="apps">Apps and flows to audit</label>
        <textarea id="apps" name="apps" aria-invalid={!!errors.apps} aria-describedby={errors.apps ? "apps-err" : undefined} />
        {errors.apps && <span className="field__err" id="apps-err">{errors.apps}</span>}
      </div>
      <div><button className="btn btn--primary" type="submit">Request an audit</button></div>
      {opened && <p className="small muted" role="status">Your mail app opened with the request filled in. Send it from there.</p>}
    </form>
  );
}
