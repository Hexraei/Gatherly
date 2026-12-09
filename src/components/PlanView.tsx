import { useState } from "react";
import { CalendarPlus, Check, Clipboard, FileText, Link2, Pencil, TriangleAlert } from "lucide-react";
import type { Plan, PlanInputPayload, PlanResult } from "../lib/api";
import { download, toICS, toText } from "../lib/export";
import { reviewSummary } from "../lib/review";
import { setAmount } from "../lib/plan-edit";
import { encodeShare, HASH_KEY } from "../lib/share";
import BudgetChart from "./BudgetChart";
import Checklist from "./Checklist";
import LoopSummary from "./LoopSummary";
import Recheck from "./Recheck";
import Timeline from "./Timeline";

export default function PlanView({
  result,
  input,
  original,
  onPlanChange,
}: {
  result: PlanResult;
  input: PlanInputPayload;
  /** The plan as the agents produced it; used to know whether the user has edited anything. */
  original: Plan;
  onPlanChange: (plan: Plan) => void;
}) {
  const { plan, risks } = result;
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [linkState, setLinkState] = useState<"idle" | "copied" | "failed">("idle");
  const fallback = result.source === "offline_fallback";
  const dirty = JSON.stringify(plan) !== JSON.stringify(original);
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

  async function copyLink() {
    try {
      const token = await encodeShare({ input, plan, risks, source: result.source, rounds: result.rounds });
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}${HASH_KEY}${token}`);
      setLinkState("copied");
    } catch {
      setLinkState("failed");
    }
    setTimeout(() => setLinkState("idle"), 2500);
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
          {dirty ? " · edited" : ""}
        </p>
        <h2 id="summary-heading" tabIndex={-1}>
          Your {type} plan
        </h2>
        <p className="summary-text">{plan.summary}</p>
        {reviewSummary(result) && <p className="review-line">{reviewSummary(result)}</p>}
        {risks.length > 0 && (
          <p className="summary-risk">
            {risks.length} open risk{risks.length === 1 ? "" : "s"} the agents could not fully resolve. See the Risks tab.
          </p>
        )}
        <LoopSummary events={result.trace} running={false} />
        <div className="actions">
          <button className="btn primary" onClick={() => download("event-plan.ics", toICS(plan, input), "text/calendar")}>
            <CalendarPlus size={16} aria-hidden="true" /> Add to calendar (.ics)
          </button>
          <button className="btn" onClick={copyText}>
            {copied ? <Check size={16} aria-hidden="true" /> : <Clipboard size={16} aria-hidden="true" />}
            {copied ? "Copied" : "Copy as text"}
          </button>
          <button className="btn" onClick={() => download("event-plan.txt", toText(plan, input, risks), "text/plain")}>
            <FileText size={16} aria-hidden="true" /> Download .txt
          </button>
          <button className="btn" onClick={copyLink}>
            {linkState === "copied" ? <Check size={16} aria-hidden="true" /> : <Link2 size={16} aria-hidden="true" />}
            {linkState === "copied" ? "Link copied" : linkState === "failed" ? "Could not copy" : "Copy share link"}
          </button>
          <button className="btn" aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
            <Pencil size={16} aria-hidden="true" /> {editing ? "Done editing" : "Edit plan"}
          </button>
        </div>
      </section>

      {(editing || dirty) && <Recheck input={input} plan={plan} dirty={dirty} />}

      <div className="plan-cols">
        <section className="panel" aria-labelledby="budget-heading">
          <h2 id="budget-heading">Budget</h2>
          <BudgetChart
            lines={plan.budget}
            budget={input.budget}
            guests={input.guests}
            currency={input.currency}
            editing={editing}
            onAmount={(i, n) => onPlanChange({ ...plan, budget: setAmount(plan.budget, i, n) })}
          />
        </section>

        <section className="panel" aria-labelledby="schedule-heading">
          <h2 id="schedule-heading">Schedule</h2>
          <Timeline schedule={plan.schedule} editing={editing} onChange={(schedule) => onPlanChange({ ...plan, schedule })} />
        </section>
      </div>

      <Checklist items={plan.checklist} editing={editing} onChange={(checklist) => onPlanChange({ ...plan, checklist })} />
    </div>
  );
}
