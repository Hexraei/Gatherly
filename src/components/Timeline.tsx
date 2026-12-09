import { ChevronDown, ChevronUp } from "lucide-react";
import type { ScheduleItem } from "../lib/api";
import { overlapping, shiftSlot, toMinutes } from "../lib/plan-edit";

function duration(start: string, end: string): string {
  const d = toMinutes(end) - toMinutes(start);
  if (d <= 0) return "";
  return d >= 60 ? `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60} min` : ""}` : `${d} min`;
}

export default function Timeline({
  schedule,
  editing,
  onChange,
}: {
  schedule: ScheduleItem[];
  editing?: boolean;
  onChange?: (next: ScheduleItem[]) => void;
}) {
  const clashes = overlapping(schedule);
  if (schedule.length === 0) return <p className="muted">No schedule came back. Try planning again.</p>;
  return (
    <ol className="timeline">
      {schedule.map((s, i) => (
        <li key={i} className={clashes.has(i) ? "is-clash" : ""}>
          <p className="tl-time">
            <time>{s.start}</time>&ndash;<time>{s.end}</time>
            <span className="tl-dur">{duration(s.start, s.end)}</span>
          </p>
          <p className="tl-title">{s.title}</p>
          <p className="tl-owner">
            {s.owner}
            {s.notes ? ` · ${s.notes}` : ""}
          </p>
          {clashes.has(i) && <p className="tl-clash">Overlaps another slot</p>}
          {editing && onChange && (
            <div className="shift" role="group" aria-label={`Move ${s.title}`}>
              <button type="button" className="icon-btn" onClick={() => onChange(shiftSlot(schedule, i, -15))} aria-label={`Move ${s.title} 15 minutes earlier`}>
                <ChevronUp size={16} aria-hidden="true" /> 15 min
              </button>
              <button type="button" className="icon-btn" onClick={() => onChange(shiftSlot(schedule, i, 15))} aria-label={`Move ${s.title} 15 minutes later`}>
                <ChevronDown size={16} aria-hidden="true" /> 15 min
              </button>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
