"use client";

import { useState } from "react";
import type { Row } from "@/lib/data";
import { Grade, Stamp } from "./Marks";

const VERTICALS = ["All", "Quick-commerce", "Ed-tech", "Ticketing"];

export function ScoreTable({ rows }: { rows: Row[] }) {
  const [v, setV] = useState("All");
  const shown = rows.filter((r) => v === "All" || r.vertical === v);
  return (
    <>
      <div className="filters" role="group" aria-label="Filter by app type">
        {VERTICALS.map((x) => (
          <button key={x} className="filter" aria-pressed={v === x} onClick={() => setV(x)}>{x}</button>
        ))}
      </div>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Apps ranked by score; landing-page checks are not graded</caption>
          <thead>
            <tr>
              <th scope="col">#</th><th scope="col">App</th><th scope="col">Grade</th><th scope="col">Score</th>
              <th scope="col">Verdict</th><th scope="col">Drip</th><th scope="col">Patterns found</th><th scope="col">Checked</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={r.target}>
                <td className="num muted">{String(i + 1).padStart(2, "0")}</td>
                <td>
                  <a className="app" href={`/reports/${r.audit_id}/`}>{r.display_name}</a>
                  <span className="sub">{r.vertical}{r.partial ? ` · ${r.status}` : ""}</span>
                </td>
                <td>{r.partial ? <span className="muted">–</span> : <Grade grade={r.grade} />}</td>
                <td className="num">{r.partial ? "–" : r.score}</td>
                <td>{r.partial ? <span className="small muted">Not graded</span> : <Stamp verdict={r.verdict} />}</td>
                <td className="num">
                  {r.drip_pct === null ? "–" : `+${r.drip_pct}%`}
                  {r.drip_pct !== null && <span className="sub">{r.hidden_fee_pct ? `${r.hidden_fee_pct}% hidden` : "disclosed"}</span>}
                </td>
                <td>
                  <div className="chips">
                    {r.patterns.length ? r.patterns.map((p) => <span className="chip chip--riso" key={p}>{p.replace(/_/g, " ")}</span>)
                      : <span className="muted small">{r.partial ? "none on the public page" : "none"}</span>}
                  </div>
                </td>
                <td className="small muted">{r.partial ? "Landing page, read-only" : "Full checkout, replica"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
