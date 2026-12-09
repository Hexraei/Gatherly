import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Scale, ShieldAlert } from "lucide-react";
import { PlanError, type Plan, type PlanInputPayload } from "../lib/api";
import { askReview, type ReviewResponse } from "../lib/review-api";
import RetryNotice from "./RetryNotice";

const label = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function Recheck({ input, plan, dirty }: { input: PlanInputPayload; plan: Plan; dirty: boolean }) {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ for: Plan; data: ReviewResponse } | null>(null);
  const [err, setErr] = useState<PlanError | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      setRes({ for: plan, data: await askReview(input, plan) });
    } catch (e) {
      setErr(e instanceof PlanError ? e : new PlanError("The re-check failed. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (res) headingRef.current?.focus();
  }, [res]);

  const stale = res && res.for !== plan;
  const pass = res?.data.verdict === "pass";

  return (
    <section className="panel recheck" aria-labelledby="recheck-heading">
      <h2 id="recheck-heading">
        <Scale size={20} aria-hidden="true" /> Re-check your edits
      </h2>
      <p className="muted">
        {dirty
          ? "You have changed the plan. Ask the Devil's Advocate to look at it again."
          : "Edit amounts, slots or checklist items, then ask the Devil's Advocate to check the result."}
      </p>
      <div>
        <button type="button" className="btn" onClick={run} disabled={busy}>
          <Scale size={16} aria-hidden="true" /> {busy ? "Devil's Advocate is checking" : "Ask the Devil's Advocate to re-check"}
        </button>
      </div>

      <div aria-live="polite">
        {err && (
          <div role="alert" className="recheck-err">
            <p>{err.message}</p>
            {err.retryAfterSeconds ? <RetryNotice seconds={err.retryAfterSeconds} onRetry={run} /> : null}
          </div>
        )}
        {res && (
          <div className={`verdict ${pass ? "is-pass" : "is-fail"}`}>
            <h3 tabIndex={-1} ref={headingRef}>
              {pass ? <CheckCircle2 size={18} aria-hidden="true" /> : <ShieldAlert size={18} aria-hidden="true" />}{" "}
              {pass ? "Passed the re-check" : "Needs more work"}
              {res.data.source === "offline_fallback" && <span className="tag">Automatic checks only</span>}
            </h3>
            {stale && <p className="muted">You edited the plan after this check. Run it again to cover the latest changes.</p>}
            {res.data.issues.length === 0 ? (
              <p>No issues found.</p>
            ) : (
              <ul className="flag-list">
                {res.data.issues.map((x, i) => (
                  <li key={i} className={`flag flag-${x.severity}`}>
                    <p className="flag-head">
                      <strong>{label(x.severity)}</strong>
                      <span className="flag-area">{x.area}</span>
                    </p>
                    <p className="flag-evidence">{x.evidence}</p>
                    <p className="flag-fix">
                      <span>Suggested fix</span> {x.suggestedFix}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
