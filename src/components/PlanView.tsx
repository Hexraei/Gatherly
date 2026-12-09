import { useMemo, useState } from "react";
import { CalendarPlus, Check, Clipboard, FileText, TriangleAlert } from "lucide-react";
import type { Plan, PlanInputPayload, PlanResult } from "../lib/api";
import { download, toICS, toText } from "../lib/export";
import { reviewSummary } from "../lib/review";
import BudgetChart from "./BudgetChart";
import LoopSummary from "./LoopSummary";

const PHASES = [
  { key: "before", label: "Before the event" },
  { key: "day_of", label: "On the day" },
  { key: "after", label: "After the event" },
] as const;

function minutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function duration(start: string, end: string): string {
  const d = minutes(end) - minutes(start);
  if (d <= 0) return "";
  return d >= 60 ? `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60} min` : ""}` : `${d} min`;
}

function hashPlan(plan: Plan): string {
  const s = JSON.stringify([plan.schedule, plan.checklist]);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function Checklist({ plan }: { plan: Plan }) {
  const key = useMemo(() => "gatherly-checklist-" + hashPlan(plan), [plan]);
  const [ticks, setTicks] = useState<Record<number, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "{}");
    } catch {
      return {};
    }
  });
  const done = plan.checklist.filter((_, i) => ticks[i]).length;

  function toggle(i: number) {
    setTicks((prev) => {
      const next = { ...prev, [i]: !prev[i] };
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // storage blocked or full; ticking still works in memory
      }
      return next;
    });
  }

  return (
    <section className="panel" aria-labelledby="checklist-heading">
      <div className="panel-head">
        <h2 id="checklist-heading">Checklist</h2>
        <p className="muted" aria-live="polite">
          {done} of {plan.checklist.length} done
        </p>
      </div>
      {plan.checklist.length === 0 && <p className="muted">No checklist items came back. Try planning again.</p>}
      {PHASES.map(({ key: phase, label }) => {
        const items = plan.checklist
          .map((c, i) => ({ c, i }))
          .filter(({ c }) => c.phase === phase)
          .sort((a, b) => a.c.due.localeCompare(b.c.due));
        if (!items.length) return null;
        return (
          <div key={phase} className="phase">
            <h3>{label}</h3>
            <ul className="checklist">
              {items.map(({ c, i }) => (
                <li key={i}>
                  <label className={ticks[i] ? "is-done" : ""}>
                    <input type="checkbox" checked={!!ticks[i]} onChange={() => toggle(i)} />
                    <span className="check-task">{c.task}</span>
                    <span className={`check-meta pri-${c.priority}`}>
                      {c.priority} priority &middot; due {c.due}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

export default function PlanView({ result, input }: { result: PlanResult; input: PlanInputPayload }) {
  const { plan, risks } = result;
  const [copied, setCopied] = useState(false);
  const fallback = result.source === "offline_fallback";
  const type =
    input.eventType === "other" && input.eventTypeOther ? input.eventTypeOther : input.eventType.replace("_", " ");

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
    <div className="plan">
      {fallback && (
        <div className="notice" role="status">
          <TriangleAlert size={20} aria-hidden="true" />
          <p>
            <strong>Offline fallback plan.</strong> The AI model was unavailable, so a rule-based planner built this. It
            follows the same budget and timing checks but is more generic. Review details before booking anyone.
          </p>
        </div>
      )}

      <section className="panel summary" aria-labelledby="summary-heading">
        <p className="eyebrow">
          {fallback ? "Offline fallback" : "Agent-checked"} &middot; {input.date} &middot; {input.guests} guests
        </p>
        <h2 id="summary-heading" tabIndex={-1}>
          Your {type} plan
        </h2>
        <p className="summary-text">{plan.summary}</p>
        {reviewSummary(result) && <p className="review-line">{reviewSummary(result)}</p>}
        <LoopSummary events={result.trace} running={false} />
        {risks.length > 0 && (
          <p className="summary-risk">
            {risks.length} open risk{risks.length === 1 ? "" : "s"} the agents could not fully resolve. See the Risks tab.
          </p>
        )}
        <div className="actions">
          <button className="btn primary" onClick={() => download("event-plan.ics", toICS(plan, input), "text/calendar")}>
            <CalendarPlus size={16} aria-hidden="true" /> Add to calendar (.ics)
          </button>
          <button className="btn" onClick={copyText}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Clipboard size={16} aria-hidden="true" />}
            {copied ? "Copied" : "Copy as text"}
          </button>
          <button
            className="btn"
            onClick={() => download("event-plan.txt", toText(plan, input, risks), "text/plain")}
          >
            <FileText size={16} aria-hidden="true" /> Download .txt
          </button>
        </div>
      </section>

      <div className="plan-cols">
        <section className="panel" aria-labelledby="budget-heading">
          <h2 id="budget-heading">Budget</h2>
          <BudgetChart lines={plan.budget} budget={input.budget} guests={input.guests} currency={input.currency} />
        </section>

        <section className="panel" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading">Schedule</h2>
          {plan.schedule.length === 0 && <p className="muted">No schedule came back. Try planning again.</p>}
          <ol className="timeline">
            {plan.schedule.map((s, i) => (
              <li key={i}>
                <p className="tl-time">
                  <time>{s.start}</time>&ndash;<time>{s.end}</time>
                  <span className="tl-dur">{duration(s.start, s.end)}</span>
                </p>
                <p className="tl-title">{s.title}</p>
                <p className="tl-owner">
                  {s.owner}
                  {s.notes ? ` · ${s.notes}` : ""}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <Checklist plan={plan} />
    </div>
  );
}
