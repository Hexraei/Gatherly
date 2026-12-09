import { useState } from "react";
import { CalendarPlus, Check, Clipboard, FileText, TriangleAlert } from "lucide-react";
import { useTimeout } from "../hooks/useTimeout";
import type { PlanInputPayload, PlanResult } from "../lib/api";
import { hoursText, keyDecisions, spanMinutes } from "../lib/decisions";
import { download, formatMoney, toICS, toText } from "../lib/export";
import { budgetDrift } from "../lib/plan-edit";
import { reviewSummary } from "../lib/review";
import BudgetFloor from "./BudgetFloor";
import FixLoop from "./FixLoop";
import HowChecked from "./HowChecked";
import NeedsNow from "./NeedsNow";
import Objections from "./Objections";

function Stat({ label, value, delta, tone }: { label: string; value: string; delta: string; tone?: "pass" | "fail" }) {
  return (
    <div className="card stat">
      <p className="stat-label">{label}</p>
      <p className="stat-value">{value}</p>
      <p className={`mono stat-delta${tone ? ` is-${tone}` : ""}`}>{delta}</p>
    </div>
  );
}

export default function Overview({ result, input }: { result: PlanResult; input: PlanInputPayload }) {
  const { plan, risks } = result;
  const [copied, setCopied] = useState(false);
  const fallback = result.source === "offline_fallback";
  const drift = budgetDrift(plan.budget, input.budget);
  const span = spanMinutes(plan);
  const open = risks.filter((r) => r.severity !== "minor").length;
  const decisions = keyDecisions(plan, input);
  const review = reviewSummary(result);

  const later = useTimeout();

  async function copyText() {
    try {
      await navigator.clipboard.writeText(toText(plan, input, risks));
      setCopied(true);
      later(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be denied (permissions, insecure context); the button simply shows no confirmation.
      setCopied(false);
    }
  }

  return (
    <div className="stack">
      <BudgetFloor budget={input.budget} guests={input.guests} currency={input.currency} />
      {fallback && (
        <div className="banner warn" role="status">
          <TriangleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
          <p>
            <strong>Offline fallback plan.</strong> The AI model was unavailable, so the offline engine built this plan. It runs the same
            budget and timing checks but is more generic. Review details before booking anyone.
          </p>
        </div>
      )}

      <div className="stats">
        <Stat
          label="Total budget"
          value={formatMoney(input.budget, input.currency)}
          delta={drift === 0 ? "lines add up exactly" : `${formatMoney(Math.abs(drift), input.currency)} ${drift > 0 ? "over" : "under"}`}
          tone={drift === 0 ? "pass" : "fail"}
        />
        <Stat
          label="Per guest"
          value={formatMoney(Math.round(input.budget / input.guests), input.currency)}
          delta={`${input.guests.toLocaleString("en-IN")} guests`}
        />
        <Stat label="Timeline span" value={hoursText(span.minutes)} delta={`${span.start} to ${span.end}`} />
        <Stat
          label="Risks open"
          value={String(open)}
          delta={risks.length === 0 ? "none raised" : `${risks.length} raised in review`}
          tone={open === 0 ? "pass" : "fail"}
        />
      </div>

      <NeedsNow checklist={plan.checklist} risks={risks} />

      <FixLoop events={result.trace} />
      <Objections events={result.trace} />

      <section className="card stack" aria-labelledby="view-heading">
        <p className="prose">{plan.summary}</p>
        {review && <p className="prose review-line">{review}</p>}
        <div className="actions">
          <button className="btn primary" onClick={() => download("event-plan.ics", toICS(plan, input), "text/calendar")}>
            <CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" /> Add to calendar (.ics)
          </button>
          <button className="btn" onClick={copyText}>
            {copied ? (
              <Check size={16} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Clipboard size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy as text"}
          </button>
          <button className="btn" onClick={() => download("event-plan.txt", toText(plan, input, risks), "text/plain")}>
            <FileText size={16} strokeWidth={1.5} aria-hidden="true" /> Download .txt
          </button>
        </div>
      </section>

      <section className="card stack" aria-labelledby="decisions-heading">
        <h3 id="decisions-heading">Key decisions</h3>
        <ol className="decisions">
          {decisions.map((d, i) => (
            <li key={i}>
              <span className="idx mono" aria-hidden="true">
                {i + 1}
              </span>
              <p>{d}</p>
            </li>
          ))}
        </ol>
      </section>

      <HowChecked />
    </div>
  );
}
