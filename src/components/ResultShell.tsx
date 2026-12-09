import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  CalendarClock,
  CalendarPlus,
  ClipboardList,
  ListChecks,
  LayoutDashboard,
  Pencil,
  Plus,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import type { Plan, PlanInputPayload, PlanResult, TraceEvent } from "../lib/api";
import { download, toICS } from "../lib/export";
import { setAmount } from "../lib/plan-edit";
import { planTitle } from "./SavedPlans";
import BudgetChart from "./BudgetChart";
import BudgetCut from "./BudgetCut";
import Checklist from "./Checklist";
import Overview from "./Overview";
import Recheck from "./Recheck";
import RunSheet from "./RunSheet";
import RiskPanel from "./RiskPanel";
import Timeline from "./Timeline";
import TraceView from "./TraceView";

export const VIEWS = [
  { id: "plan", label: "Plan", Icon: LayoutDashboard },
  { id: "timeline", label: "Timeline", Icon: CalendarClock },
  { id: "budget", label: "Budget", Icon: Wallet },
  { id: "checklist", label: "Checklist", Icon: ListChecks },
  { id: "risks", label: "Risks", Icon: ShieldAlert },
  { id: "trace", label: "Agent trace", Icon: Bot },
] as const;
export type ViewId = (typeof VIEWS)[number]["id"] | "runsheet";

const firstSentence = (s: string) => s.split(/(?<=[.!?])\s/)[0] ?? s;

export default function ResultShell({
  result,
  input,
  original,
  events,
  view,
  onView,
  onPlanChange,
  onNew,
}: {
  result: PlanResult;
  input: PlanInputPayload;
  original: Plan;
  events: TraceEvent[];
  view: ViewId;
  onView: (v: ViewId) => void;
  onPlanChange: (p: Plan) => void;
  onNew: () => void;
}) {
  const { plan, risks } = result;
  const [editing, setEditing] = useState(false);
  const dirty = useMemo(() => plan !== original && JSON.stringify(plan) !== JSON.stringify(original), [plan, original]);
  const open = risks.filter((r) => r.severity !== "minor").length;
  const fallback = result.source === "offline_fallback";
  const doneCount = plan.checklist.filter((c) => c.done).length;

  // Move focus to the view heading after a switch so keyboard and screen-reader users land on the content.
  useEffect(() => {
    document.getElementById("view-heading")?.focus({ preventScroll: true });
  }, [view]);

  const badge = (id: ViewId): ReactNode =>
    id === "checklist" ? (
      <span className="count mono">
        {doneCount}/{plan.checklist.length}
      </span>
    ) : id === "risks" && risks.length ? (
      <span className="count mono">{risks.length}</span>
    ) : null;

  const body: Record<ViewId, ReactNode> = {
    plan: <Overview result={result} input={input} />,
    timeline: (
      <section className="card stack" aria-labelledby="view-heading">
        <div className="actions">
          <button className="btn" onClick={() => onView("runsheet")}>
            <ClipboardList size={16} strokeWidth={1.5} aria-hidden="true" /> Open run sheet
          </button>
          <button className="btn" onClick={() => download("event-schedule.ics", toICS(plan, input), "text/calendar")}>
            <CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" /> Add schedule to calendar (.ics)
          </button>
        </div>
        <Timeline
          schedule={plan.schedule}
          date={input.date}
          venueType={input.venueType}
          editing={editing}
          onChange={(schedule) => onPlanChange({ ...plan, schedule })}
        />
      </section>
    ),
    budget: (
      <section className="card stack" aria-labelledby="view-heading">
        <BudgetCut input={input} plan={plan} onApply={onPlanChange} />
        <BudgetChart
          lines={plan.budget}
          budget={input.budget}
          guests={input.guests}
          currency={input.currency}
          editing={editing}
          onAmount={(i, n) => onPlanChange({ ...plan, budget: setAmount(plan.budget, i, n) })}
        />
      </section>
    ),
    checklist: <Checklist items={plan.checklist} onChange={(checklist) => onPlanChange({ ...plan, checklist })} />,
    runsheet: <RunSheet plan={plan} input={input} />,
    risks: <RiskPanel risks={risks} />,
    trace: <TraceView key={`${events.length}:${events[events.length - 1]?.t ?? 0}`} events={events} input={input} rounds={result.rounds} />,
  };
  const current = VIEWS.find((v) => v.id === view) ?? { label: "Run sheet" };

  return (
    <div className="result">
      <nav className="sidenav" aria-label="Plan sections">
        {VIEWS.map(({ id, label, Icon }, i) => (
          <button
            key={id}
            className="navitem"
            aria-current={view === id || (id === "timeline" && view === "runsheet") ? "page" : undefined}
            onClick={() => onView(id)}
            aria-keyshortcuts={String(i + 1)}
          >
            <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{label}</span>
            {badge(id)}
          </button>
        ))}
      </nav>

      <div className="result-main">
        <div className="result-head">
          <div className="result-title">
            <h1 className="h2">{planTitle(input)}</h1>
            <p className="muted clamp-2">{firstSentence(plan.summary)}</p>
          </div>
          <div className="result-actions">
            {fallback ? (
              <span className="pill warn">Offline plan</span>
            ) : (
              <span className={`pill ${open === 0 ? "pass" : "warn"}`}>{open === 0 ? "Passed review" : "Needs work"}</span>
            )}
            <button className="btn" aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
              <Pencil size={16} strokeWidth={1.5} aria-hidden="true" /> {editing ? "Done editing" : "Edit plan"}
            </button>
            <button className="btn ghost" onClick={onNew}>
              <Plus size={16} strokeWidth={1.5} aria-hidden="true" /> New plan
            </button>
          </div>
        </div>

        {(editing || dirty) && <Recheck input={input} plan={plan} dirty={dirty} />}

        <h2 id="view-heading" className="view-heading" tabIndex={-1}>
          {current.label}
        </h2>
        {body[view]}
      </div>
    </div>
  );
}
