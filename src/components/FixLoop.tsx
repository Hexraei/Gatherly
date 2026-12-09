import { useState } from "react";
import { ArrowRight, Bot, Hammer, Scale } from "lucide-react";
import type { TraceEvent } from "../lib/api";
import { reviews } from "../lib/trace";

// The loop in one picture: Mastermind plans, Workhorse drafts, Devil's Advocate reviews and sends work back.
export default function FixLoop({ events }: { events: TraceEvent[] }) {
  const [expanded, setExpanded] = useState(false);
  const rs = reviews(events);
  if (rs.length === 0) return null;
  const sentBack = rs.filter((r) => r.reworked).length;
  const last = rs[rs.length - 1];

  return (
    <section className="loop" aria-label="Review and fix loop">
      <div className="loop-bar">
        <h3 className="loop-title">The fix loop</h3>
        <div className="seg" role="group" aria-label="Loop detail">
          <button type="button" aria-pressed={!expanded} onClick={() => setExpanded(false)}>
            Aggregated
          </button>
          <button type="button" aria-pressed={expanded} onClick={() => setExpanded(true)}>
            Expanded
          </button>
        </div>
      </div>

      <div className={`graph${sentBack > 0 ? " has-back" : ""}`}>
        <div className="graph-nodes">
          <span className="gnode">
            <Bot size={16} strokeWidth={1.5} aria-hidden="true" /> Mastermind
          </span>
          <span className="gedge" aria-hidden="true" />
          <span className="gnode">
            <Hammer size={16} strokeWidth={1.5} aria-hidden="true" /> Workhorse
          </span>
          <span className="gedge" aria-hidden="true" />
          <span className={`gnode ${last.verdict === "pass" ? "is-pass" : "is-fail"}`}>
            <Scale size={16} strokeWidth={1.5} aria-hidden="true" /> Devil&apos;s Advocate
          </span>
        </div>
        {sentBack > 0 && (
          <div className="graph-back" aria-hidden="true">
            <svg viewBox="0 0 100 30" preserveAspectRatio="none">
              <defs>
                <marker id="arrow" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M0 0 L6 3 L0 6 z" fill="currentColor" />
                </marker>
              </defs>
              <path
                d="M83 1 C83 28, 50 28, 50 3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
                markerEnd="url(#arrow)"
              />
            </svg>
            <span className="graph-count mono">×{sentBack}</span>
          </div>
        )}
      </div>
      <p className="loop-sum muted">
        {sentBack === 0
          ? "The Devil's Advocate reviewed the first draft and sent nothing back."
          : `The Devil's Advocate sent the work back ${sentBack} time${sentBack === 1 ? "" : "s"} before it passed.`}
        <span className="sr-only"> {last.verdict === "pass" ? "Final verdict: passed." : "Final verdict: needs work."}</span>
      </p>

      {expanded && (
        <ol className="rounds">
          {rs.map((r, i) => (
            <li key={i} className="round-row">
              <span className="mono muted">Round {i + 1}</span>
              <span>{r.issues === 0 ? "No issues" : `${r.issues} issue${r.issues === 1 ? "" : "s"} found`}</span>
              <span className={`pill ${r.verdict === "pass" ? "pass" : "fail"}`}>{r.verdict === "pass" ? "Pass" : "Needs work"}</span>
              {r.reworked && (
                <span className="round-arrow muted small">
                  <ArrowRight size={14} strokeWidth={1.5} aria-hidden="true" /> Workhorse reworked
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
