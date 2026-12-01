export function Grade({ grade }: { grade: string }) {
  const g = grade.replace("/", "");
  return <span className={`grade grade--${g}`} aria-label={grade === "N/A" ? "Not graded" : `Grade ${grade}`}>{grade === "N/A" ? "N/A" : grade}</span>;
}

const STAMP: Record<string, string> = { PASS: "Pass", FAIL: "Fail", CONDITIONAL: "Review", INCONCLUSIVE: "Not graded" };

export function Stamp({ verdict, large }: { verdict: string; large?: boolean }) {
  return <span className={`stamp stamp--${verdict}${large ? " stamp--lg" : ""}`}>{STAMP[verdict] ?? verdict}</span>;
}
