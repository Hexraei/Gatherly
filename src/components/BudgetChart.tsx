import BudgetFloor from "./BudgetFloor";
import type { BudgetLine } from "../lib/api";
import { formatMoney } from "../lib/export";

// Six warm, distinct steps. More than six lines repeat the sequence; the table below always carries the exact numbers.
const STEPS = ["#c2410c", "#d97706", "#65a30d", "#0d9488", "#0369a1", "#78716c"];
const tone = (ratio: number) => (ratio > 1 ? "fail" : ratio > 0.9 ? "warn" : "ok");

export default function BudgetChart({
  lines,
  budget,
  guests,
  currency,
  editing,
  onAmount,
}: {
  lines: BudgetLine[];
  budget: number;
  guests: number;
  currency: string;
  editing?: boolean;
  onAmount?: (index: number, amount: number) => void;
}) {
  if (lines.length === 0) return <p className="muted">No budget lines came back. Try planning again.</p>;
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const drift = total - budget;
  const perGuest = guests > 0 ? Math.round(budget / guests) : 0;
  const money = (n: number) => formatMoney(n, currency);
  const status =
    drift === 0
      ? { cls: "pass", text: "On budget" }
      : drift > 0
        ? { cls: "fail", text: `${money(drift)} over` }
        : { cls: "warn", text: `${money(-drift)} under` };

  return (
    <div className="budget">
      <BudgetFloor budget={budget} guests={guests} currency={currency} />
      <div className="stackbar" aria-hidden="true">
        {lines.map((l, i) =>
          l.amount > 0 ? (
            <span key={i} style={{ width: `${(l.amount / (total || 1)) * 100}%`, background: STEPS[i % STEPS.length] }} />
          ) : null,
        )}
      </div>

      <table className="btable">
        <caption className="sr-only">Budget by category</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            <th scope="col" className="bcol-bar">
              <span className="sr-only">Share of budget</span>
            </th>
            <th scope="col" className="num-col">
              Planned
            </th>
            <th scope="col" className="num-col bcol-pct">
              Share
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const ratio = budget > 0 ? l.amount / budget : 0;
            return (
              <tr key={i}>
                <th scope="row">
                  <span className="swatch" style={{ background: STEPS[i % STEPS.length] }} aria-hidden="true" />
                  <span className="bname">
                    {l.category}
                    {l.notes && <span className="bnote">{l.notes}</span>}
                  </span>
                </th>
                <td className="bcol-bar">
                  <span className={`track`} aria-hidden="true">
                    <span className={`fill is-${tone(ratio)}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                  </span>
                </td>
                <td className="num-col">
                  {editing && onAmount ? (
                    <input
                      className="amt-input mono"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      aria-label={`${l.category} amount`}
                      value={l.amount}
                      onChange={(e) => onAmount(i, e.target.valueAsNumber)}
                    />
                  ) : (
                    <span className="mono">{money(l.amount)}</span>
                  )}
                </td>
                <td className="num-col bcol-pct mono muted">{total > 0 ? Math.round((l.amount / total) * 100) : 0}%</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className="bcol-bar">
              <span className="track" aria-hidden="true">
                <span
                  className={`fill is-${tone(budget > 0 ? total / budget : 0)}`}
                  style={{ width: `${Math.min(100, budget > 0 ? (total / budget) * 100 : 0)}%` }}
                />
              </span>
            </td>
            <td className="num-col mono">{money(total)}</td>
            <td className="num-col bcol-pct mono muted">100%</td>
          </tr>
        </tfoot>
      </table>

      <div className="sumline" role="status">
        <p className="mono">
          Total <strong>{money(total)}</strong> of {money(budget)}
        </p>
        <span className={`pill ${status.cls}`}>{status.text}</span>
        <p className="muted small sum-pg">{money(perGuest)} per guest</p>
      </div>
    </div>
  );
}
