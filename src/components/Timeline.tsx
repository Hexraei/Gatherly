import { AlertTriangle, ChevronDown, ChevronUp, User } from "lucide-react";
import type { ScheduleItem } from "../lib/api";
import { hoursText } from "../lib/decisions";
import { overlapping, shiftSlot, toMinutes } from "../lib/plan-edit";

const localToday = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export function DayBlock({ date }: { date: string }) {
  const d = new Date(`${date}T00:00:00`);
  return (
    <div className="dayblock" aria-hidden="true">
      <span className="dayblock-m">{d.toLocaleString("en", { month: "short" }).toUpperCase()}</span>
      <span className="dayblock-d">{d.getDate()}</span>
    </div>
  );
}

export default function Timeline({
  schedule,
  date,
  venueType,
  editing,
  onChange,
}: {
  schedule: ScheduleItem[];
  date: string;
  venueType?: string;
  editing?: boolean;
  onChange?: (next: ScheduleItem[]) => void;
}) {
  const clashes = overlapping(schedule);
  if (schedule.length === 0) return <p className="muted">No schedule came back. Try planning again.</p>;
  const longDate = new Date(`${date}T00:00:00`).toLocaleDateString("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  // Only mark a block as current when the event is today; otherwise nothing is "now".
  const now = date === localToday() ? new Date().getHours() * 60 + new Date().getMinutes() : -1;

  return (
    <div className="tl">
      <div className="tl-day">
        <DayBlock date={date} />
        <div>
          <h3 className="tl-date">{longDate}</h3>
          <p className="muted small">
            {schedule.length} blocks{venueType ? ` · ${venueType} venue` : ""}
          </p>
        </div>
      </div>
      <ol className="tl-list">
        {schedule.map((s, i) => {
          const current = now >= toMinutes(s.start) && now < toMinutes(s.end);
          const dur = hoursText(Math.max(0, toMinutes(s.end) - toMinutes(s.start)));
          return (
            <li key={i} className={`tl-row${clashes.has(i) ? " is-clash" : ""}`}>
              <div className="tl-time mono">
                <time>{s.start}</time>
                <time className="faint">{s.end}</time>
              </div>
              <span className={`tl-dot${current ? " is-current" : ""}`} aria-hidden="true" />
              <div className="tl-card">
                <div className="tl-top">
                  <p className="tl-title">{s.title}</p>
                  <span className="pill neutral mono">{dur}</span>
                </div>
                <p className="tl-owner">
                  <User size={14} strokeWidth={1.5} aria-hidden="true" /> {s.owner}
                </p>
                {s.notes && <p className="muted small">{s.notes}</p>}
                {clashes.has(i) && (
                  <p className="tl-clash">
                    <AlertTriangle size={14} strokeWidth={1.5} aria-hidden="true" /> Overlaps another slot
                  </p>
                )}
                {editing && onChange && (
                  <div className="shift" role="group" aria-label={`Move ${s.title}`}>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onChange(shiftSlot(schedule, i, -15))}
                      aria-label={`Move ${s.title} 15 minutes earlier`}
                    >
                      <ChevronUp size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onChange(shiftSlot(schedule, i, 15))}
                      aria-label={`Move ${s.title} 15 minutes later`}
                    >
                      <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
