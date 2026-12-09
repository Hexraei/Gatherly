import { ArrowRight, CheckCircle2, FileText, Hammer, ShieldAlert } from "lucide-react";
import type { TraceEvent } from "../lib/api";

// The headline of the product: draft, review, send back, fix, review again.
// Built only from events that actually streamed.
export default function LoopSummary({ events, running }: { events: TraceEvent[]; running: boolean }) {
  const reviews = events.filter((e) => e.kind === "issues");
  if (reviews.length === 0) return null;
  const reworked = (round: number) => events.some((e) => e.kind === "rework" && e.round === round + 1);

  return (
    <ol className="loop" aria-label="Review and fix loop">
      <li className="loop-step">
        <FileText size={16} aria-hidden="true" />
        <span>First draft</span>
      </li>
      {reviews.map((r, i) => {
        const issues = r.issues ?? [];
        const blocking = issues.filter((x) => x.severity !== "minor").length;
        const round = r.round ?? i;
        const sentBack = blocking > 0 && reworked(round);
        const pending = blocking > 0 && !sentBack && running;
        const last = i === reviews.length - 1;
        const count = (s: string) => issues.filter((x) => x.severity === s).length;
        return (
          <li key={i} className="loop-pair">
            <ArrowRight size={14} aria-hidden="true" className="loop-arrow" />
            <span className={`loop-step ${blocking > 0 ? "is-bad" : "is-good"}`}>
              {blocking > 0 ? <ShieldAlert size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
              <span>
                <strong>Review {i + 1}:</strong>{" "}
                {issues.length === 0
                  ? "no issues, passed"
                  : `${issues.length} issue${issues.length === 1 ? "" : "s"} (${[
                      count("critical") && `${count("critical")} critical`,
                      count("major") && `${count("major")} major`,
                      count("minor") && `${count("minor")} minor`,
                    ]
                      .filter(Boolean)
                      .join(", ")})${blocking === 0 ? ", passed" : ""}`}
              </span>
            </span>
            {sentBack && (
              <>
                <ArrowRight size={14} aria-hidden="true" className="loop-arrow" />
                <span className="loop-step is-fix">
                  <Hammer size={16} aria-hidden="true" />
                  <span>Workhorse fixes</span>
                </span>
              </>
            )}
            {!sentBack && blocking > 0 && !pending && last && (
              <span className="loop-note">left open, see Risks</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
