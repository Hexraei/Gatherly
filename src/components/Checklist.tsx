import { X } from "lucide-react";
import type { ChecklistItem } from "../lib/api";
import { removeAt } from "../lib/plan-edit";

const PHASES = [
  { key: "before", label: "Before the event" },
  { key: "day_of", label: "On the day" },
  { key: "after", label: "After the event" },
] as const;

export default function Checklist({
  items,
  editing,
  onChange,
}: {
  items: ChecklistItem[];
  editing?: boolean;
  onChange: (next: ChecklistItem[]) => void;
}) {
  const done = items.filter((c) => c.done).length;
  return (
    <section className="panel" aria-labelledby="checklist-heading">
      <div className="panel-head">
        <h2 id="checklist-heading">Checklist</h2>
        <p className="muted" aria-live="polite">
          {done} of {items.length} done
        </p>
      </div>
      {items.length === 0 && <p className="muted">No checklist items came back. Try planning again.</p>}
      {PHASES.map(({ key, label }) => {
        const rows = items
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => c.phase === key)
          .sort((a, b) => a.c.due.localeCompare(b.c.due));
        if (!rows.length) return null;
        return (
          <div key={key} className="phase">
            <h3>{label}</h3>
            <ul className="checklist">
              {rows.map(({ c, i }) => (
                <li key={i} className="check-row">
                  <label className={c.done ? "is-done" : ""}>
                    <input
                      type="checkbox"
                      checked={!!c.done}
                      onChange={() => onChange(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                    />
                    <span className="check-task">{c.task}</span>
                    <span className={`check-meta pri-${c.priority}`}>
                      {c.priority} priority &middot; due {c.due}
                    </span>
                  </label>
                  {editing && (
                    <button
                      type="button"
                      className="icon-btn"
                      disabled={items.length <= 1}
                      onClick={() => onChange(removeAt(items, i))}
                      aria-label={`Remove ${c.task}`}
                    >
                      <X size={16} aria-hidden="true" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
