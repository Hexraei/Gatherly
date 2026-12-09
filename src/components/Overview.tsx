import { useState } from "react";
import { CalendarPlus, Check, Clipboard, FileText, TriangleAlert } from "lucide-react";
import type { PlanInputPayload, PlanResult } from "../lib/api";
import { download, toICS, toText } from "../lib/export";
import { reviewSummary } from "../lib/review";
import LoopSummary from "./LoopSummary";

export default function Overview({ result, input }: { result: PlanResult; input: PlanInputPayload }) {
  const { plan, risks } = result;
  const [copied, setCopied] = useState(false);
  const fallback = result.source === "offline_fallback";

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
    <div className="stack">
      {fallback && (
        <div className="banner warn" role="status">
          <TriangleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
          <p>
            <strong>Offline fallback plan.</strong> The AI model was unavailable, so the offline engine built this plan. It
            runs the same budget and timing checks but is more generic. Review details before booking anyone.
          </p>
        </div>
      )}
      <section className="card stack" aria-labelledby="view-heading">
        <p className="prose">{plan.summary}</p>
        {reviewSummary(result) && <p className="prose review-line">{reviewSummary(result)}</p>}
        <LoopSummary events={result.trace} running={false} />
        <div className="actions">
          <button className="btn primary" onClick={() => download("event-plan.ics", toICS(plan, input), "text/calendar")}>
            <CalendarPlus size={16} strokeWidth={1.5} aria-hidden="true" /> Add to calendar (.ics)
          </button>
          <button className="btn" onClick={copyText}>
            {copied ? <Check size={16} strokeWidth={1.5} aria-hidden="true" /> : <Clipboard size={16} strokeWidth={1.5} aria-hidden="true" />}
            {copied ? "Copied" : "Copy as text"}
          </button>
          <button className="btn" onClick={() => download("event-plan.txt", toText(plan, input, risks), "text/plain")}>
            <FileText size={16} strokeWidth={1.5} aria-hidden="true" /> Download .txt
          </button>
        </div>
      </section>
    </div>
  );
}
