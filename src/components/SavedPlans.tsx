import { useEffect, useRef } from "react";
import { CalendarDays, FileText, Sparkles, Trash2 } from "lucide-react";
import type { SavedPlan } from "../lib/saved";
import { formatMoney } from "../lib/export";

function ago(ts: number): string {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export const planTitle = (i: SavedPlan["input"]) =>
  `${(i.eventType === "other" && i.eventTypeOther ? i.eventTypeOther : i.eventType.replace("_", " ")).replace(/^./, (c) => c.toUpperCase())} for ${i.guests}`;

export default function SavedPlans({
  plans,
  onOpen,
  onRemove,
  onClose,
  onNew,
}: {
  plans: SavedPlan[];
  onOpen: (p: SavedPlan) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
  onNew: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button, [href]")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        document.getElementById("saved-trigger")?.focus();
      }
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current && !ref.current.contains(t) && !document.getElementById("saved-trigger")?.contains(t)) onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [onClose]);

  return (
    <div ref={ref} className="popover saved" role="dialog" aria-label="Saved plans">
      <h2 className="popover-title">Saved plans</h2>
      {plans.length === 0 ? (
        <div className="empty">
          <div className="empty-art" aria-hidden="true">
            <CalendarDays size={28} strokeWidth={1.5} />
            <FileText size={28} strokeWidth={1.5} />
            <Sparkles size={28} strokeWidth={1.5} />
          </div>
          <p>Plans you generate are kept here in this browser, the last five.</p>
          <button className="btn primary" onClick={onNew}>Plan an event</button>
        </div>
      ) : (
        <ul className="saved-list">
          {plans.map((p) => (
            <li key={p.id}>
              <button className="saved-open" onClick={() => onOpen(p)}>
                <span className="saved-name">{planTitle(p.input)}</span>
                <span className="saved-meta mono">
                  {p.input.date} · {formatMoney(p.input.budget, p.input.currency)} · {ago(p.savedAt)}
                </span>
              </button>
              <button className="icon-btn" onClick={() => onRemove(p.id)} aria-label={`Delete ${planTitle(p.input)} saved on ${p.input.date}`}>
                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
