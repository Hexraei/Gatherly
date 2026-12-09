import { useRef, useState } from "react";
import { Scissors } from "lucide-react";
import { PlanError, type Plan, type PlanInputPayload } from "../lib/api";
import { formatMoney } from "../lib/export";
import { askBudgetRework, CUT_OPTIONS, CUT_PERCENT, lineChanges, worthShowing, type ReworkResponse } from "../lib/rework-api";
import RetryNotice from "./RetryNotice";

/** Budget-only re-run: previews a cut of every non-contingency line, and changes the plan only when the user applies it. */
export default function BudgetCut({ input, plan, onApply }: { input: PlanInputPayload; plan: Plan; onApply: (plan: Plan) => void }) {
  const [percent, setPercent] = useState<number>(CUT_PERCENT);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ReworkResponse | null>(null);
  const [err, setErr] = useState<PlanError | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const money = (n: number) => formatMoney(n, input.currency);

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      setPreview(await askBudgetRework(input, plan, percent));
      setTimeout(() => headingRef.current?.focus(), 0);
    } catch (e) {
      setErr(e instanceof PlanError ? e : new PlanError("The budget cut failed. Try again in a moment."));
    } finally {
      setBusy(false);
    }
  }

  const changes = preview ? lineChanges(plan.budget, preview.plan.budget) : [];
  const saved = changes.reduce((a, c) => a + c.before - c.after, 0);

  return (
    <section className="cut" aria-label="Cut the budget">
      {!preview && (
        <div className="cut-bar">
          <div className="seg" role="group" aria-label="How much to cut">
            {CUT_OPTIONS.map((p) => (
              <button key={p} type="button" aria-pressed={percent === p} onClick={() => setPercent(p)} disabled={busy}>
                {p}%
              </button>
            ))}
          </div>
          <button className="btn" onClick={() => void run()} disabled={busy} aria-label={`Cut budget by ${percent} percent`}>
            <Scissors size={16} strokeWidth={1.5} aria-hidden="true" /> {busy ? "Cutting" : `Cut ${percent}%`}
          </button>
          <p className="muted small">Trims every line except contingency. Nothing changes until you apply it.</p>
        </div>
      )}

      {err && (
        <div className="cut-error" role="alert">
          <p>{err.message}</p>
          <RetryNotice seconds={err.retryAfterSeconds} onRetry={() => void run()} />
        </div>
      )}

      {preview && (
        <div className="cut-preview card">
          <h3 ref={headingRef} tabIndex={-1} className="h3">
            Preview: cut {percent}%
          </h3>
          <p className="muted">
            Saves {money(saved)}, which leaves {money(preview.spare)} of the {money(input.budget)} budget unspent. No line goes below its
            floor, and the contingency line is kept.
          </p>
          <table className="btable cut-table">
            <caption className="sr-only">Budget lines before and after the cut</caption>
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col" className="num-col">
                  Before
                </th>
                <th scope="col" className="num-col">
                  After
                </th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.category}>
                  <th scope="row">{c.category}</th>
                  <td className="num-col mono muted">{money(c.before)}</td>
                  <td className="num-col mono">
                    {money(c.after)}
                    {c.after === c.before && <span className="muted small"> kept</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {worthShowing(preview.issues).length > 0 && (
            <ul className="cut-issues" aria-label="Problems the cut would cause">
              {worthShowing(preview.issues).map((i) => (
                <li key={i.code}>
                  <span className="pill warn">{i.severity}</span> {i.message}
                </li>
              ))}
            </ul>
          )}
          <div className="actions">
            <button
              className="btn primary"
              onClick={() => {
                onApply(preview.plan);
                setPreview(null);
              }}
            >
              Apply the cut
            </button>
            <button className="btn" onClick={() => setPreview(null)}>
              Discard
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
