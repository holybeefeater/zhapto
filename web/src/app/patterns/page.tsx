import type { Metadata } from "next";
import { Cite } from "@/components/Cite";
import { StatusKey } from "@/components/Scanner";
import { REAL, REPLICA, replicaSrc } from "@/lib/examples";
import { patterns } from "@/lib/data";

export const metadata: Metadata = {
  title: "The 13 dark patterns, with examples",
  description: "Each of the 13 dark patterns in the CCPA Guidelines, 2023, with a real app screenshot where we have one and a reproducible example caught by Zhapto.",
};

const WORD = { found: "Found", check: "Check this" } as const;

export default function Patterns() {
  const realCount = Object.keys(REAL).length;
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Thirteen tricks, shown</h1>
        <p className="lede muted">
          Annexure 1 of the CCPA Guidelines, 2023 <Cite id="guidelines" /> names 13 dark patterns. For each one: what the rule
          says, a real app screenshot where a user has sent one ({realCount} of 13 so far), and the same trick caught by Zhapto
          on our replica checkouts, captured by a test you can run yourself.
        </p>
        <StatusKey />
      </section>

      <section className="wrap" aria-label="Patterns">
        <ol className="examples">
          {patterns.map((p) => {
            const real = REAL[p.id] || [];
            const rep = REPLICA[p.id];
            return (
              <li key={p.id} id={p.id} className="example">
                <header className="example__head">
                  <span className="example__no">{String(p.annexure).padStart(2, "0")}</span>
                  <div>
                    <h2 className="display h3">{p.name}</h2>
                    <p className="example__def">{p.definition}</p>
                    <p className="example__sig small muted">Zhapto looks for: {p.signals.join(" · ")}</p>
                  </div>
                </header>
                <div className="example__figs">
                  {real.length ? real.map((r) => (
                    <figure key={r.src} className="example__fig">
                      <span className="example__tag example__tag--real">Real app · {r.app}</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <a href={r.src} target="_blank" rel="noopener"><img src={r.src} alt={`${r.app}: ${r.what}`} loading="lazy" /></a>
                      <figcaption>
                        <p>{r.what}</p>
                        <p><span className={`checklist__status checklist__status--${r.status}`}>{WORD[r.status]}</span> {r.zhapto}</p>
                        <p className="small muted">{r.date}. Sent by a Zhapto user; personal details blurred.</p>
                      </figcaption>
                    </figure>
                  )) : (
                    <figure className="example__fig example__fig--empty">
                      <span className="example__tag example__tag--real">Real app</span>
                      <div className="example__slot"><p>No real screenshot yet.</p>
                        <p className="small">Seen this in an app? Scan it on the <a className="link" href="/scan/">scanner</a>, blur your details, and <a className="link" href={`https://github.com/holybeefeater/zhapto/issues/new?title=${encodeURIComponent(`Example: ${p.name}`)}`}>send it</a>.</p></div>
                    </figure>
                  )}
                  {rep && (
                    <figure className="example__fig">
                      <span className="example__tag">Replica · caught by the extension</span>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <a href={replicaSrc(p.id)} target="_blank" rel="noopener"><img src={replicaSrc(p.id)} alt={`Zhapto marking ${p.name} on a replica checkout`} loading="lazy" /></a>
                      <figcaption>
                        <p><span className={`checklist__status checklist__status--${rep.confirmed ? "found" : "check"}`}>{rep.confirmed ? "Found" : "Check this"}</span> {rep.evidence}</p>
                        <p className="small muted">Fictional replica page <span className="code">{rep.page}</span>. {rep.marked ? "The red box is the extension's mark." : "Listed in the extension panel, bottom right."}</p>
                      </figcaption>
                    </figure>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
