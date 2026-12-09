import { ShieldAlert, Square } from "lucide-react";
import type { ChecklistItem, Issue } from "../lib/api";
import { needsNow } from "../lib/needs-now";

/** A short, rule-ranked list of what to do next. Ranking is plain code over due dates and open issues. */
export default function NeedsNow({ checklist, risks }: { checklist: ChecklistItem[]; risks: Issue[] }) {
  const items = needsNow(checklist, risks);
  return (
    <section className="card stack" aria-labelledby="needs-heading">
      <h3 id="needs-heading">What needs you now</h3>
      {items.length === 0 ? (
        <p className="muted">Nothing is waiting on you. Every checklist task is ticked and no issue is open.</p>
      ) : (
        <ol className="needs">
          {items.map((n, i) => (
            <li key={i}>
              {n.kind === "risk" ? (
                <ShieldAlert size={16} strokeWidth={1.5} aria-hidden="true" />
              ) : (
                <Square size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
              <div>
                <p>{n.title}</p>
                <p className="muted small">{n.reason}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
