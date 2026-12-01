// Types for the shared engine (a copy of extension/src/engine.js; web/tests checks they stay identical).
export type LineItem = { label: string; amount_text: string; amount?: number | null; struck?: boolean; selector?: string };
export type Finding = { pattern: string; confidence: number; evidence: string; rule: string; confirmed: boolean; needs_review: boolean; selector?: string };
export type Bill = {
  base: number | null; base_label: string; total: number; total_label: string; fees: LineItem[]; addons: LineItem[];
  discount: number; extra: number | null; consistent: boolean;
};
declare const E: {
  PATTERNS: Record<string, { no: number; name: string; weight: number }>;
  parseInr(t: string | null): number | null;
  isTotal(i: { label: string }): boolean;
  isFee(i: { label: string }): boolean;
  isAddon(i: { label: string }): boolean;
  normaliseLabel(s: string): string;
  feeKey(s: string): string;
  runScreen(s: unknown): Finding[];
  billBreakdown(items: LineItem[]): Bill | null;
  billFinding(snap: unknown, bill: Bill | null, productText: string): { undisclosed: LineItem[]; disclosed: LineItem[]; finding: Finding | null };
};
export default E;
