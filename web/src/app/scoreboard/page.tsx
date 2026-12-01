import type { Metadata } from "next";
import { ScoreTable } from "@/components/ScoreTable";
import { generatedAt, scoreboard } from "@/lib/data";

export const metadata: Metadata = {
  title: "Dark-pattern scoreboard",
  description: "Indian quick-commerce, ed-tech and ticketing checkouts graded against the 13 CCPA dark patterns, with drip delta and signed evidence.",
};

export default function Scoreboard() {
  return (
    <>
      <section className="wrap page-head">
        <h1 className="display h1 striped">Dark-pattern scoreboard for Indian apps</h1>
        <p className="lede muted">
          Grades come from full checkout audits with signed evidence. Real apps read on their public pages only are listed
          but not graded: a landing page is not a checkout.
        </p>
      </section>
      <section className="wrap" aria-label="Scoreboard">
        <ScoreTable rows={scoreboard} />
        <p className="small muted" style={{ marginTop: 14 }}>Data from audit runs on {new Date(generatedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}.</p>
      </section>
      <section className="section" aria-labelledby="method-h" style={{ marginTop: 72 }}>
        <div className="wrap" style={{ display: "grid", gap: 28, maxWidth: 900 }}>
          <h2 className="display h2" id="method-h">How a grade is worked out</h2>
          <p className="lede muted">
            Score = 100 minus each pattern&apos;s weight × its strongest confidence, minus the share of the bill in fees that were not
            shown upfront (at most 15). A rule finding at 0.70 or above counts in full; an unconfirmed one counts a quarter.
          </p>
          <dl className="kv" style={{ fontSize: "1rem" }}>
            <dt>A · B</dt><dd>90 and up · 75 and up</dd>
            <dt>C · D · F</dt><dd>60 and up · 40 and up · below 40</dd>
            <dt>Fail</dt><dd>At least one confirmed pattern</dd>
            <dt>Review</dt><dd>Only unconfirmed observations</dd>
            <dt>Not graded</dt><dd>Public landing page only; read-only, robots.txt respected</dd>
          </dl>
        </div>
      </section>
    </>
  );
}
