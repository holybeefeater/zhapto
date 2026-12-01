/** Zhapto mark: a black tile holding a Z drawn in horizontal lines. The brand is itself an interference pattern. */
export function Mark({ title }: { title?: string }) {
  return (
    <svg viewBox="0 0 32 32" role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}>
      <defs>
        <pattern id="zx-lines" width="32" height="3" patternUnits="userSpaceOnUse">
          <rect width="32" height="1.9" fill="#FFFFFF" />
        </pattern>
        <clipPath id="zx-z"><path d="M6 6h20v5L13.6 21H26v5H6v-5L18.4 11H6z" /></clipPath>
      </defs>
      <rect width="32" height="32" fill="#0B0B0C" />
      <rect width="32" height="32" fill="url(#zx-lines)" clipPath="url(#zx-z)" />
      <rect x="26" y="0" width="6" height="32" fill="#FF3B1F" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <a href="/" className="wordmark" aria-label="Zhapto home">
      <Mark />
      <span>ZHAPTO</span>
    </a>
  );
}
