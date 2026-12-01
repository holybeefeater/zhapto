"use client";

import { useState } from "react";
import * as ed from "@noble/ed25519";
import { CheckCircle2, CircleDashed, XCircle } from "lucide-react";
import type { Certificate } from "@/lib/data";

type Check = { label: string; state: "ok" | "bad" | "wait"; detail?: string };

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const sha256 = async (data: BufferSource) => hex(await crypto.subtle.digest("SHA-256", data));

// Python: json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False) for {algorithm, files}
function canonicalManifest(m: { algorithm: string; files: Record<string, string> }) {
  const files = Object.keys(m.files).sort().map((k) => `${JSON.stringify(k)}:${JSON.stringify(m.files[k])}`).join(",");
  return `{"algorithm":${JSON.stringify(m.algorithm)},"files":{${files}}}`;
}

export function VerifyCertificate({ cert, manifest, base, trustedKey }: {
  cert: Certificate; manifest: { algorithm: string; files: Record<string, string> }; base: string; trustedKey: string;
}) {
  const [checks, setChecks] = useState<Check[]>([]);
  const [busy, setBusy] = useState(false);

  async function run(forge: boolean) {
    setBusy(true);
    const out: Check[] = [];
    const push = (c: Check) => { out.push(c); setChecks([...out]); };
    try {
      // 1. every evidence file hashes to its manifest entry
      const names = Object.keys(manifest.files).sort();
      let bad = 0;
      for (const n of names) {
        const buf = await (await fetch(`${base}/${n}`, { cache: "no-store" })).arrayBuffer();
        if ((await sha256(buf)) !== manifest.files[n]) bad++;
      }
      push({ label: bad ? `${bad} of ${names.length} evidence files no longer match their hashes` : `${names.length} evidence files match their SHA-256 hashes`, state: bad ? "bad" : "ok" });
      // 2. the bundle root recomputes
      const root = await sha256(new TextEncoder().encode(canonicalManifest(manifest)));
      push({ label: root === cert.bundle_root ? "Bundle root recomputes to the certified root" : "Bundle root differs from the certified root", state: root === cert.bundle_root ? "ok" : "bad", detail: root.slice(0, 24) + "…" });
      // 3. signed payload says what the page says
      let payload = cert.payload_canonical;
      if (forge) payload = payload.replace(`"verdict":"${cert.verdict}"`, `"verdict":"${cert.verdict === "PASS" ? "FAIL" : "PASS"}"`);
      const parsed = JSON.parse(payload);
      const same = parsed.verdict === cert.verdict && parsed.bundle_root === cert.bundle_root && parsed.grade === cert.grade;
      push({ label: forge ? `Forged copy: verdict changed to ${parsed.verdict} before checking` : "Signed fields match this page", state: same ? "ok" : "bad" });
      // 4. Ed25519 signature by the auditor key
      const keyOk = cert.public_key === trustedKey;
      const sigOk = await ed.verifyAsync(b64(cert.signature), new TextEncoder().encode(payload), b64(trustedKey));
      push({ label: keyOk && sigOk ? "Ed25519 signature is valid for the Zhapto auditor key" : "Ed25519 signature does not match these fields", state: keyOk && sigOk ? "ok" : "bad", detail: keyOk ? undefined : "certificate names a different key" });
    } catch (e) {
      push({ label: "Verification could not run", state: "bad", detail: String(e) });
    }
    setBusy(false);
  }

  const verdict = checks.length === 4 ? (checks.every((c) => c.state === "ok") ? "valid" : "invalid") : null;

  return (
    <div style={{ display: "grid", gap: 14, alignContent: "start" }}>
      <div className="hero__actions">
        <button className="btn btn--primary" onClick={() => run(false)} disabled={busy}>Verify in this browser</button>
        <button className="btn btn--ghost" onClick={() => run(true)} disabled={busy}>Try a forged copy</button>
      </div>
      <p className="small muted">Your browser downloads the evidence files, hashes them, rebuilds the bundle root and checks the signature. Nothing is sent anywhere.</p>
      {checks.length > 0 && (
        <ul className="checks" aria-live="polite">
          {checks.map((c, i) => (
            <li key={i} className={c.state}>
              {c.state === "ok" ? <CheckCircle2 aria-hidden="true" /> : c.state === "bad" ? <XCircle aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}
              <span>{c.label}{c.detail ? <span className="muted"> · {c.detail}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
      {verdict && <p className={verdict === "valid" ? "" : "violation"} style={{ fontWeight: 700 }}>{verdict === "valid" ? "Certificate is genuine and the evidence is untouched." : "Certificate does not verify."}</p>}
    </div>
  );
}
