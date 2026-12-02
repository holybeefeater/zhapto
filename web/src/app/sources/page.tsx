import type { Metadata } from "next";
import { SOURCES } from "@/lib/sources";

export const metadata: Metadata = {
  title: "Sources",
  description: "Every figure on Zhapto with the Government of India notice, press release or parliamentary reply it comes from.",
};

export default function Sources() {
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Where every number comes from</h1>
        <p className="lede muted">
          Each fact on this site links to the record behind it. Government of India sources are marked; where the official text has
          no single web page, we say how to find it yourself and list the reports we read.
        </p>
      </section>
      <section className="wrap" aria-label="Sources">
        <ol className="sources">
          {SOURCES.map((s, i) => (
            <li key={s.id} id={s.id} className="sources__item">
              <span className="sources__no">{String(i + 1).padStart(2, "0")}</span>
              <div className="sources__body">
                <p className="sources__claim">{s.claim}</p>
                <p className="sources__date">{s.date === "current" ? "Checked December 2026" : s.date}</p>
                <ul className="sources__links">
                  {s.links.map((l) => (
                    <li key={l.url}>
                      <span className={l.official ? "cite__gov" : "cite__press"}>{l.official ? "Govt of India" : "Report"}</span>
                      <a className="link" href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a>
                      <span className="sources__host">{new URL(l.url).hostname.replace(/^www\./, "")}</span>
                    </li>
                  ))}
                </ul>
                {s.verify && <p className="sources__note"><b>Check it yourself.</b> {s.verify}</p>}
                {s.caveat && <p className="sources__note muted">{s.caveat}</p>}
              </div>
            </li>
          ))}
        </ol>
        <p className="small muted" style={{ marginTop: 24 }}>
          The four checkouts on the scoreboard (ZipKart, LearnPro, ShowTix, FairMart) are replicas we built under fictional names,
          modelled on these cases. Their prices and fees are ours, not the real apps&rsquo;. Spotted an error? <a className="link" href="https://github.com/holybeefeater/zhapto/issues">Open an issue</a>.
        </p>
      </section>
    </>
  );
}
