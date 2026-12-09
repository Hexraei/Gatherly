import { useState } from "react";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import type { ChecklistItem } from "../lib/api";
import { removeAt } from "../lib/plan-edit";

const PHASES = [
  { key: "before", label: "Before the event" },
  { key: "day_of", label: "On the day" },
  { key: "after", label: "After the event" },
] as const;

export default function Checklist({ items, onChange }: { items: ChecklistItem[]; onChange: (next: ChecklistItem[]) => void }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  if (items.length === 0)
    return (
      <section className="card" aria-labelledby="view-heading">
        <p className="muted">No checklist items came back. Try planning again.</p>
      </section>
    );

  return (
    <section className="stack" aria-labelledby="view-heading">
      {PHASES.map(({ key, label }) => {
        const rows = items
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => c.phase === key)
          .sort((a, b) => a.c.due.localeCompare(b.c.due));
        if (!rows.length) return null;
        const done = rows.filter(({ c }) => c.done).length;
        const open = !closed[key];
        return (
          <div key={key} className="card phase">
            <h3 className="phase-head">
              <button
                type="button"
                className="phase-toggle"
                aria-expanded={open}
                aria-controls={`phase-${key}`}
                onClick={() => setClosed((s) => ({ ...s, [key]: open }))}
              >
                {open ? (
                  <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
                ) : (
                  <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
                )}
                <span>{label}</span>
                <span className="mono muted phase-count" aria-live="polite">
                  {done} of {rows.length}
                </span>
              </button>
            </h3>
            <div
              className="progress"
              role="progressbar"
              aria-label={`${label}: ${done} of ${rows.length} done`}
              aria-valuemin={0}
              aria-valuemax={rows.length}
              aria-valuenow={done}
            >
              <span style={{ width: `${(done / rows.length) * 100}%` }} />
            </div>
            {open && (
              <ul id={`phase-${key}`} className="checklist">
                {rows.map(({ c, i }) => (
                  <li key={i} className="check-row">
                    <label className={c.done ? "is-done" : ""}>
                      <input
                        type="checkbox"
                        className="cbx"
                        checked={!!c.done}
                        onChange={() => onChange(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))}
                      />
                      <span className="check-task">{c.task}</span>
                      <span className="check-meta mono">
                        <span className={`pri-${c.priority}`}>{c.priority}</span> · due {c.due}
                      </span>
                    </label>
                    <button
                      type="button"
                      className="icon-btn row-remove"
                      disabled={items.length <= 1}
                      onClick={() => onChange(removeAt(items, i))}
                      aria-label={`Remove ${c.task}`}
                    >
                      <X size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </section>
  );
}
