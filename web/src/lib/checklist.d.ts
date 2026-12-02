import type { Finding } from "./engine";
export type CheckRow = {
  pattern: string; annexure: number; name: string; status: "found" | "check" | "clear" | "not_read";
  evidence: { text: string; confirmed: boolean; rule: string }[]; checked: string; limit: string | null;
};
export type OcrLine = { text: string; h: number; y: number };
declare const C: {
  textFindings(text: string, opts?: { source?: "page" | "screenshot" }): Finding[];
  repeatFindings(screens: { text: string }[]): Finding[];
  promptFindings(text: string): Finding[];
  sizeFindings(screens: { lines?: OcrLine[] }[]): Finding[];
  build(findings: Finding[], ctx?: { source?: "page" | "screenshot"; billSeen?: boolean; billUnreadable?: boolean; productSeen?: boolean; adBlocker?: boolean }): CheckRow[];
  STATUS_TEXT: Record<CheckRow["status"], string>;
};
export default C;
