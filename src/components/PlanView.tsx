import { useMemo, useState } from "react";
import type { Issue, Plan, PlanInputPayload } from "../lib/api";
import { currencySymbol, download, formatMoney, toICS, toText } from "../lib/export";

function hashPlan(plan: Plan): string {
  const s = JSON.stringify([plan.schedule, plan.checklist]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export default function PlanView({
  plan,
  input,
  risks,
  rounds,
}: {
  plan: Plan;
  input: PlanInputPayload;
  risks: Issue[];
  rounds: number;
}) {
  const planKey = useMemo(() => "gatherly-checklist-" + hashPlan(plan), [plan]);
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(planKey) ?? "{}");
    } catch {
      return {};
    }
  });
  const [copied, setCopied] = useState(false);

  const total = plan.budget.reduce((a, l) => a + l.amount, 0);
  const perGuest = input.guests > 0 ? Math.round(total / input.guests) : 0;
  const type = input.eventType === "other" && input.eventTypeOther ? input.eventTypeOther : input.eventType.replace("_", " ");

  function toggle(idx: number) {
    setTicks((prev) => {
      const next = { ...prev, [idx]: !prev[idx] };
      try {
        localStorage.setItem(planKey, JSON.stringify(next));
      } catch {
        // storage full or blocked; ticking still works in memory
      }
      return next;
    });
  }

  async function copyText() {
    try {
      await navigator.clipboard.writeText(toText(plan, input, risks));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <section className="card" aria-labelledby="summary-heading">
        <h2 id="summary-heading">Your {type} plan</h2>
        <p className="summary-text">{plan.summary}</p>
        <p className="rounds-note">
          Checked by the Devil&apos;s Advocate{rounds > 0 ? ` in ${rounds} fix round${rounds > 1 ? "s" : ""}` : ""}.
        </p>
        <div className="export-row">
          <button className="btn" onClick={copyText}>{copied ? "Copied" : "Copy as text"}</button>
          <button className="btn" onClick={() => download("event-plan.ics", toICS(plan, input), "text/calendar")}>
            Download calendar (.ics)
          </button>
          <button className="btn" onClick={() => download("event-plan.json", JSON.stringify({ plan, risks, input }, null, 2), "application/json")}>
            Download JSON
          </button>
          <button className="btn" onClick={() => window.print()}>Print</button>
        </div>
      </section>

      <div className="plan-grid">
        <section className="card" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading">Schedule</h2>
          <ol className="timeline">
            {plan.schedule.map((s, i) => (
              <li key={i} className="timeline-item">
                <div className="timeline-time">{s.start} - {s.end}</div>
                <div className="timeline-body">
                  <strong>{s.title}</strong>
                  <span className="timeline-owner">{s.owner}</span>
                  {s.notes && <span className="timeline-notes">{s.notes}</span>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card" aria-labelledby="budget-heading">
          <h2 id="budget-heading">Budget split</h2>
          <p className="budget-total">
            Total {formatMoney(total, input.currency)} &middot; {currencySymbol(input.currency)}{perGuest.toLocaleString("en-IN")} per guest
          </p>
          <ul className="budget-list">
            {plan.budget.map((l, i) => {
              const pct = total > 0 ? (l.amount / total) * 100 : 0;
              return (
                <li key={i} className="budget-item">
                  <div className="budget-head">
                    <span>{l.category}</span>
                    <span>{formatMoney(l.amount, input.currency)} ({pct.toFixed(0)}%)</span>
                  </div>
                  <div className="bar" role="img" aria-label={`${l.category}: ${pct.toFixed(0)} percent`}>
                    <div className="bar-fill" style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="card" aria-labelledby="checklist-heading">
        <h2 id="checklist-heading">Checklist</h2>
        {(["before", "day_of", "after"] as const).map((phase) => {
          const items = plan.checklist.map((c, idx) => ({ c, idx })).filter(({ c }) => c.phase === phase);
          if (!items.length) return null;
          return (
            <div key={phase} className="checklist-phase">
              <h3>{phase === "before" ? "Before the event" : phase === "day_of" ? "On the day" : "After the event"}</h3>
              <ul className="checklist">
                {items.map(({ c, idx }) => (
                  <li key={idx}>
                    <label className={`check-item pri-${c.priority}`}>
                      <input type="checkbox" checked={!!ticks[idx]} onChange={() => toggle(idx)} />
                      <span className="check-task">{c.task}</span>
                      <span className="check-meta">due {c.due} &middot; {c.priority}</span>
                    </label>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </section>
    </>
  );
}
