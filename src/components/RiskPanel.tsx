import { ShieldAlert } from "lucide-react";
import type { Issue } from "../lib/api";

export default function RiskPanel({ risks }: { risks: Issue[] }) {
  if (risks.length === 0) {
    return (
      <section className="panel" aria-labelledby="risk-heading">
        <h2 id="risk-heading">
          <ShieldAlert size={20} aria-hidden="true" /> Still open
        </h2>
        <p>Nothing left open. The Devil&apos;s Advocate had no unresolved issues when the plan was finalised.</p>
      </section>
    );
  }
  return (
    <section className="panel risk-panel" aria-labelledby="risk-heading">
      <h2 id="risk-heading">
        <ShieldAlert size={20} aria-hidden="true" /> Still open
      </h2>
      <p className="muted">
        The Devil&apos;s Advocate could not fully resolve these. Check them yourself before the day.
      </p>
      <ul className="flag-list">
        {risks.map((r, i) => (
          <li key={i} className={`flag flag-${r.severity}`}>
            <p className="flag-head">
              <strong>{r.severity[0].toUpperCase() + r.severity.slice(1)}</strong>
              <span className="flag-area">{r.area}</span>
            </p>
            <p className="flag-evidence">{r.evidence}</p>
            <p className="flag-fix">
              <span>Suggested fix</span> {r.suggestedFix}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
