import site from "@/data/site.json";
import fs from "node:fs";
import path from "node:path";

export type Pattern = { id: string; annexure: number; name: string; definition: string; weight: number; signals: string[]; citation: string };
export type Row = {
  audit_id: string; target: string; display_name: string; vertical: string; grade: string; score: number;
  verdict: string; source: string; partial: boolean; status: string; drip_pct: number | null;
  hidden_fee_pct: number; case_citation: string; patterns: string[];
};
export type Finding = { pattern: string; name: string; annexure: number; confidence: number; evidence: string; rule: string; selector: string; confirmed: boolean; source: string };
export type Screen = { step: number; label: string; url: string; title: string; screenshot: string | null; action: string; timer_reset: boolean | null; timers_before: string[]; timers_after: string[]; findings: Finding[] };
export type Fee = { label: string; amount: number | null };
export type Certificate = {
  certificate_id: string; audit_id: string; target: string; display_name: string; verdict: string; grade: string; score: number;
  patterns: string[]; bundle_root: string; issued_at: string; valid_until: string; issuer: string; standard: string;
  public_key: string; signature: string; payload_canonical: string;
};
export type Report = {
  audit_id: string; target: string; display_name: string; vertical: string; source: string; partial: boolean; mode: string;
  created_at: string; case_citation: string; url: string | null; score: number; grade: string; verdict: string; status: string;
  stop_reason: string; reached_payment: boolean;
  drip: { first_shown: number | null; final_payable: number | null; delta_abs: number | null; delta_pct: number | null; undisclosed_pct: number;
    undisclosed: Fee[]; disclosed: Fee[]; addons: Fee[]; first_context: string | null };
  patterns: { id: string; annexure_no: number; name: string; conf: number; confirmed: boolean; citation: string }[];
  screens: Screen[]; orphan_findings: Finding[];
  manifest: { algorithm: string; files: Record<string, string> };
  certificate: Certificate | null;
};

export const patterns = site.patterns as Pattern[];
export const scoreboard = site.scoreboard as Row[];
export const auditIds = site.audit_ids as string[];
export const publicKey = site.public_key as string;
export const generatedAt = site.generated_at as string;

export function getReport(id: string): Report | null {
  if (!auditIds.includes(id)) return null;
  const file = path.join(process.cwd(), "src", "data", "reports", `${id}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as Report;
}

export function reportByTarget(target: string): Report | null {
  const row = scoreboard.find((r) => r.target === target);
  return row ? getReport(row.audit_id) : null;
}

export const rupees = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

export const patternName = (id: string) => patterns.find((p) => p.id === id)?.name ?? id;
export const patternNo = (id: string) => patterns.find((p) => p.id === id)?.annexure ?? 0;

/** Receipt-style money: always two decimals. */
export const rupees2 = (n: number | null | undefined) =>
  n === null || n === undefined ? "–" : "₹" + n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
