import type { Issue } from "../lib/api";

export default function RiskPanel({ risks }: { risks: Issue[] }) {
  return (
    <section className="card risk-card" aria-labelledby="risk-heading">
      <h2 id="risk-heading">Residual risks</h2>
      <p className="risk-intro">
        The Devil&apos;s Advocate could not fully resolve these. Check them yourself before the event.
      </p>
      <ul className="issue-list">
        {risks.map((r, i) => (
          <li key={i} className={`sev-${r.severity}`}>
            <strong>[{r.severity}]</strong> {r.evidence} <em>{r.suggestedFix}</em>
          </li>
        ))}
      </ul>
    </section>
  );
}
