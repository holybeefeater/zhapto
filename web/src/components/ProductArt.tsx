/** Drawn product art in the Interference style: line fills, no photos, no brand marks.
 *  Each one is a real everyday purchase from the audited flows: a chocolate bar, a milk packet, a cinema ticket. */

type P = { size?: number; className?: string };

function Lines({ id, gap = 3 }: { id: string; gap?: number }) {
  return (
    <pattern id={id} width="8" height={gap} patternUnits="userSpaceOnUse">
      <rect width="8" height={gap / 2} fill="var(--ink)" />
    </pattern>
  );
}

export function ChocolateArt({ size = 56, className = "art" }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 56 56" aria-hidden="true">
      <defs><Lines id="art-choc" /></defs>
      {/* wrapper torn back over a bar of squares */}
      <rect x="9" y="6" width="38" height="44" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
      {[0, 1, 2].map((r) => [0, 1].map((c) => (
        <rect key={`${r}${c}`} x={13 + c * 16} y={10 + r * 10} width="14" height="8" fill="url(#art-choc)" stroke="var(--ink)" strokeWidth="1.5" />
      )))}
      <path d="M9 38 L47 32 L47 50 L9 50 Z" fill="var(--ink)" />
      <path d="M9 38 L14 35 L19 38 L24 35 L29 38 L34 35 L39 38 L44 35 L47 36" fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="bevel" />
      <text x="28" y="47" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--paper)" style={{ fontFamily: "var(--f-data)" }}>70%</text>
    </svg>
  );
}

export function MilkArt({ size = 56, className = "art" }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 56 56" aria-hidden="true">
      <defs><Lines id="art-milk" /></defs>
      {/* pillow pouch of toned milk */}
      <path d="M14 8 H42 L46 16 V46 Q28 52 10 46 V16 Z" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
      <path d="M14 8 L10 16 H46 L42 8" fill="url(#art-milk)" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
      <rect x="16" y="24" width="24" height="12" fill="var(--ink)" />
      <text x="28" y="33" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--paper)" style={{ fontFamily: "var(--f-data)" }}>500ml</text>
    </svg>
  );
}

export function TicketArt({ size = 56, className = "art" }: P) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 56 56" aria-hidden="true">
      <defs><Lines id="art-tix" /></defs>
      {/* cinema ticket with a perforated stub */}
      <path d="M6 16 H50 V24 A4 4 0 0 0 50 32 V40 H6 V32 A4 4 0 0 0 6 24 Z" fill="var(--paper)" stroke="var(--ink)" strokeWidth="2" />
      <rect x="10" y="20" width="24" height="16" fill="url(#art-tix)" />
      <line x1="38" y1="18" x2="38" y2="38" stroke="var(--ink)" strokeWidth="2" strokeDasharray="2 2" />
      <text x="44" y="31" textAnchor="middle" fontSize="7" fontWeight="700" fill="var(--ink)" style={{ fontFamily: "var(--f-data)" }}>A1</text>
    </svg>
  );
}

export const ART: Record<string, (p: P) => React.JSX.Element> = { zipkart: ChocolateArt, fairmart: MilkArt, showtix: TicketArt };
