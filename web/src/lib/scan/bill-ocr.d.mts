import type { Bill, Finding } from "../engine";
import type { CheckRow, OcrLine } from "../checklist";
export type Line = { label: string; token: string; options: number[]; kind: string; amount: number; row: number };
export type SolvedBill = { names: string[]; lines: Line[]; bill: Bill | null; consistent: boolean; checked: boolean; undisclosed: { label: string; amount?: number | null }[]; disclosed: { label: string; amount?: number | null }[] };
export type Analysis = {
  lines: Line[]; bill: Bill | null; consistent: boolean; checked: boolean; findings: Finding[];
  undisclosed: { label: string; amount?: number | null }[]; disclosed: { label: string; amount?: number | null }[];
  bills: SolvedBill[]; checklist: CheckRow[]; productSeen: boolean; screens: { name: string; isBill: boolean }[];
};
export function cleanLine(raw: string): string;
export function readings(token: string): number[];
export function parseLines(text: string): Omit<Line, "amount">[];
export function billBlock<T extends { kind: string; row: number }>(lines: T[]): T[];
export function kindOf(label: string, amount: number): string;
export function solveBill(lines: Omit<Line, "amount">[]): { lines: Line[]; bill: Bill | null; consistent: boolean; checked: boolean };
export function recompute(lines: Line[]): Bill | null;
export function analyse(screens: { name: string; text: string; lines?: OcrLine[] }[]): Analysis;
