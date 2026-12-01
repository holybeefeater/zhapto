/** Zhapto mark: a film frame with a scan beam crossing a receipt's zig-zag edge. Authored SVG. */
export function Mark({ title }: { title?: string }) {
  return (
    <svg viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <rect x="3" y="3" width="26" height="26" rx="1.5" fill="none" stroke="#E3ECEE" strokeWidth="2" />
      <path d="M8 22l3-3 3 3 3-3 3 3 3-3 1 1" fill="none" stroke="#FFD60A" strokeWidth="2" strokeLinejoin="round" />
      <path d="M8 10h11M8 14h7" stroke="#9CB0B7" strokeWidth="2" />
      <path d="M22 6v20" stroke="#FF3EA5" strokeWidth="2" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <a href="/" className="wordmark" aria-label="Zhapto home">
      <Mark />
      <span>Zhapto</span>
    </a>
  );
}
