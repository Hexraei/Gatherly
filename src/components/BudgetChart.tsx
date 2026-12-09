import type { BudgetLine } from "../lib/api";
import { currencySymbol, formatMoney } from "../lib/export";

// Distinct, non-indigo, readable next to each other and against white.
const COLORS = ["#24523b", "#c28a2c", "#a8453d", "#3f8a8a", "#7f8f3a", "#b9774f", "#4f6d85", "#8a8272"];

const R = 15.915; // circumference of 100 so dash lengths are percentages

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
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const perGuest = guests > 0 ? Math.round(budget / guests) : 0;
  const drift = total - budget;
  const balanced = drift === 0;
  let offset = 0;
  if (lines.length === 0) return <p className="muted">No budget lines came back. Try planning again.</p>;

  return (
    <div className="budget">
      <div className="donut-wrap">
        <svg viewBox="0 0 42 42" className="donut" aria-hidden="true" focusable="false">
          <circle cx="21" cy="21" r={R} fill="none" stroke="var(--line)" strokeWidth="5" />
          {lines.map((l, i) => {
            const pct = total > 0 ? (l.amount / total) * 100 : 0;
            const el = (
              <circle
                key={i}
                cx="21"
                cy="21"
                r={R}
                fill="none"
                stroke={COLORS[i % COLORS.length]}
                strokeWidth="5"
                strokeDasharray={`${Math.max(pct - 0.4, 0)} ${100 - Math.max(pct - 0.4, 0)}`}
                strokeDashoffset={25 - offset}
              />
            );
            offset += pct;
            return el;
          })}
        </svg>
        <div className="donut-center">
          <span className="donut-total">{formatMoney(budget, currency)}</span>
          <span className="donut-sub">
            {currencySymbol(currency)}
            {perGuest.toLocaleString("en-IN")} per guest
          </span>
        </div>
      </div>

      <ul className="budget-list">
        {lines.map((l, i) => {
          const pct = total > 0 ? (l.amount / total) * 100 : 0;
          return (
            <li key={i}>
              <span className="swatch" style={{ background: COLORS[i % COLORS.length] }} aria-hidden="true" />
              <span className="budget-cat">
                {l.category}
                {l.notes && <span className="budget-note">{l.notes}</span>}
              </span>
              {editing && onAmount ? (
                <input
                  className="amt-input"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  aria-label={`${l.category} amount`}
                  value={l.amount}
                  onChange={(e) => onAmount(i, e.target.valueAsNumber)}
                />
              ) : (
                <span className="budget-amt">{formatMoney(l.amount, currency)}</span>
              )}
              <span className="budget-pct">{pct.toFixed(0)}%</span>
              <span className="bar" aria-hidden="true">
                <span className="bar-fill" style={{ width: `${Math.min(100, pct)}%`, background: COLORS[i % COLORS.length] }} />
              </span>
            </li>
          );
        })}
      </ul>

      <p className={`budget-check${balanced ? "" : " is-off"}`} role={balanced ? undefined : "status"}>
        {balanced
          ? `Lines add up to exactly ${formatMoney(budget, currency)}.`
          : `Lines add up to ${formatMoney(total, currency)}: ${formatMoney(Math.abs(drift), currency)} ${drift > 0 ? "over" : "under"} your ${formatMoney(budget, currency)} budget.`}
      </p>
    </div>
  );
}
