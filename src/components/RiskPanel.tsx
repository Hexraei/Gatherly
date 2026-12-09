import { ShieldCheck } from "lucide-react";
import type { Issue } from "../lib/api";
import RiskCard from "./RiskCard";

export default function RiskPanel({ risks }: { risks: Issue[] }) {
  if (risks.length === 0) {
    return (
      <section className="card stack" aria-labelledby="view-heading">
        <p className="empty-line">
          <ShieldCheck size={16} strokeWidth={1.5} aria-hidden="true" /> Nothing left open. The Devil&apos;s Advocate had no unresolved
          issues when the plan was finalised.
        </p>
      </section>
    );
  }
  return (
    <section className="stack" aria-labelledby="view-heading">
      <p className="muted prose">The Devil&apos;s Advocate could not fully resolve these. Check them yourself before the day.</p>
      <ul className="risk-list">
        {risks.map((r, i) => (
          <RiskCard key={i} risk={r} />
        ))}
      </ul>
    </section>
  );
}
