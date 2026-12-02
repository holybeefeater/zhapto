import { source } from "@/lib/sources";

/** A fact's source, inline: links straight to the official record, with the full list on /sources/. */
export function Cite({ id }: { id: string }) {
  const s = source(id);
  const primary = s.links.find((l) => l.official) || s.links[0];
  return (
    <a className="cite" href={primary.url} target="_blank" rel="noopener noreferrer" title={`${primary.label}. All sources: /sources/#${s.id}`}>
      <span className={primary.official ? "cite__gov" : "cite__press"}>{primary.official ? "Govt" : "Study"}</span>
      {s.cite}
      <span aria-hidden="true">↗</span>
    </a>
  );
}
