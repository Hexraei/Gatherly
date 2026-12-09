import { Printer } from "lucide-react";
import type { Plan, PlanInputPayload } from "../lib/api";
import { planTitle } from "./SavedPlans";

// A day-of page: one table, plain black on white when printed.
export default function RunSheet({ plan, input }: { plan: Plan; input: PlanInputPayload }) {
  const longDate = new Date(`${input.date}T00:00:00`).toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const dayOf = plan.checklist.filter((c) => c.phase === "day_of");
  return (
    <div className="stack">
      <div className="actions no-print">
        <button className="btn primary" onClick={() => window.print()}>
          <Printer size={16} strokeWidth={1.5} aria-hidden="true" /> Print run sheet
        </button>
        <p className="muted small">Prints on A4. Everything else on the page is hidden.</p>
      </div>
      <article className="card runsheet" aria-label="Run sheet">
        <header className="rs-head">
          <p className="rs-kicker">Run sheet</p>
          <h3 className="rs-title">{planTitle(input)}</h3>
          <p className="rs-meta">
            {longDate} · {input.guests.toLocaleString("en-IN")} guests{input.startTime ? ` · starts ${input.startTime}` : ""}
          </p>
        </header>
        <table className="rs-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">What happens</th>
              <th scope="col">Owner</th>
            </tr>
          </thead>
          <tbody>
            {plan.schedule.map((s, i) => (
              <tr key={i}>
                <td className="mono">
                  {s.start}&ndash;{s.end}
                </td>
                <td>
                  <strong>{s.title}</strong>
                  {s.notes ? <span className="rs-note">{s.notes}</span> : null}
                </td>
                <td>{s.owner}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {dayOf.length > 0 && (
          <section className="rs-check">
            <h4>On the day</h4>
            <ul>
              {dayOf.map((c, i) => (
                <li key={i}>
                  <span className="rs-box" aria-hidden="true" /> {c.task}
                </li>
              ))}
            </ul>
          </section>
        )}
        <footer className="rs-foot">Made with Gatherly</footer>
      </article>
    </div>
  );
}
