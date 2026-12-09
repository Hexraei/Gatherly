import { useState } from "react";
import type { TraceEvent } from "../lib/api";
import { objections, type ObjectionStatus } from "../lib/objections";

const STATUS: Record<ObjectionStatus, { label: string; cls: string }> = {
  revised: { label: "Revised", cls: "pass" },
  open: { label: "Still open", cls: "fail" },
  accepted: { label: "Accepted as is", cls: "neutral" },
};

const SHOWN = 4;
// The API fills in this placeholder when an automatic check, not the model, raised the issue.
const GENERIC_FIX = "Correct the flagged item.";

/** What the Devil's Advocate objected to, and what the next review made of it. Blocking objections come first. */
export default function Objections({ events }: { events: TraceEvent[] }) {
  const [all, setAll] = useState(false);
  const list = objections(events).sort(
    (a, b) => Number(b.issue.severity !== "minor") - Number(a.issue.severity !== "minor") || a.review - b.review,
  );
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, SHOWN);

  return (
    <section className="card stack" aria-labelledby="objections-heading">
      <h3 id="objections-heading">What the Devil&apos;s Advocate challenged</h3>
      <ul className="objections">
        {shown.map((o, i) => (
          <li key={i} className="objection">
            <div className="objection-head">
              <span className={`pill ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span>
              <span className="mono muted">Review {o.review}</span>
              <span className="mono muted">{o.issue.area}</span>
              <span className="mono faint objection-sev">{o.issue.severity}</span>
            </div>
            <div className="before-after">
              <div>
                <p className="ba-label">Found</p>
                <p>{o.issue.evidence}</p>
              </div>
              <div>
                <p className="ba-label">Then</p>
                <p>{o.outcome}</p>
                {o.issue.suggestedFix !== GENERIC_FIX && <p className="muted small">Asked for: {o.issue.suggestedFix}</p>}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {list.length > SHOWN && (
        <button className="btn" aria-expanded={all} onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}
