import { useId, useState } from "react";
import { AlertCircle, FlaskConical, Sparkles } from "lucide-react";
import type { PlanInputPayload } from "../lib/api";

const EVENT_TYPES = [
  { value: "college_fest", label: "College fest" },
  { value: "workshop", label: "Workshop" },
  { value: "birthday", label: "Birthday party" },
  { value: "wedding", label: "Wedding" },
  { value: "corporate", label: "Corporate meetup" },
  { value: "other", label: "Other" },
];

const EXAMPLES = [
  { label: "Birthday for 40", eventType: "birthday", guests: "40", budget: "50000", notes: "Evening party with cake and music." },
  { label: "Product launch", eventType: "corporate", guests: "120", budget: "300000", notes: "Product launch with a demo stage and press seating." },
  { label: "Wedding sangeet", eventType: "wedding", guests: "150", budget: "600000", notes: "Sangeet night: live music, dance floor, dinner." },
  { label: "College fest for 300", eventType: "college_fest", guests: "300", budget: "80000", notes: "" },
];

function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export default function PlannerForm({ disabled, onSubmit }: { disabled: boolean; onSubmit: (p: PlanInputPayload) => void }) {
  const uid = useId();
  const [eventType, setEventType] = useState("birthday");
  const [eventTypeOther, setEventTypeOther] = useState("");
  const [date, setDate] = useState(localDate(14));
  const [budget, setBudget] = useState("25000");
  const [currency, setCurrency] = useState("INR");
  const [guests, setGuests] = useState("30");
  const [city, setCity] = useState("");
  const [startTime, setStartTime] = useState("");
  const [venueType, setVenueType] = useState("");
  const [notes, setNotes] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const id = (n: string) => `${uid}-${n}`;
  // The API has no city field, so the city rides along at the start of the notes.
  const cityPrefix = city.trim() ? `City: ${city.trim()}. ` : "";
  const notesMax = Math.max(0, 500 - cityPrefix.length);

  const aria = (n: string, hint?: boolean) => ({
    "aria-invalid": errors[n] ? true : undefined,
    "aria-describedby": [hint ? id(n + "-hint") : "", errors[n] ? id(n + "-err") : ""].filter(Boolean).join(" ") || undefined,
  });
  const Err = ({ n }: { n: string }) =>
    errors[n] ? (
      <p id={id(n + "-err")} className="field-error"><AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" /> {errors[n]}</p>
    ) : null;
  const Hint = ({ n, children }: { n: string; children: string }) => <p id={id(n + "-hint")} className="hint">{children}</p>;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const next: Record<string, string> = {};
    const b = Number(budget);
    const g = Number(guests);
    if (!date) next.date = "Pick a date.";
    else if (date < localDate()) next.date = "The date cannot be in the past.";
    if (!Number.isInteger(b) || b < 500 || b > 10_000_000) next.budget = "Enter a whole number from 500 to 10,000,000.";
    if (!Number.isInteger(g) || g < 1 || g > 5000) next.guests = "Guests must be a whole number from 1 to 5000.";
    if (eventType === "other" && !eventTypeOther.trim()) next.eventTypeOther = "Name the event type.";
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) {
      document.getElementById(id(first))?.focus();
      return;
    }
    const full = (cityPrefix + notes.trim()).trim();
    onSubmit({
      eventType,
      eventTypeOther: eventType === "other" ? eventTypeOther.trim() : undefined,
      date,
      budget: b,
      currency,
      guests: g,
      startTime: startTime || undefined,
      venueType: venueType || undefined,
      notes: full || undefined,
      demoMode,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="card form" aria-label="Event details">
      <fieldset className="examples" disabled={disabled}>
        <legend>Start from an example</legend>
        {EXAMPLES.map((x) => (
          <button
            type="button"
            key={x.label}
            className="chip"
            onClick={() => {
              setEventType(x.eventType);
              setGuests(x.guests);
              setBudget(x.budget);
              setNotes(x.notes);
              setErrors({});
            }}
          >
            {x.label}
          </button>
        ))}
      </fieldset>

      <div className="form-grid">
        <div className="field">
          <label htmlFor={id("eventType")}>Event type</label>
          <select id={id("eventType")} value={eventType} onChange={(e) => setEventType(e.target.value)} disabled={disabled}>
            {EVENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor={id("guests")}>Guests</label>
          <input id={id("guests")} inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} disabled={disabled} {...aria("guests", true)} />
          <Hint n="guests">Between 1 and 5,000.</Hint>
          <Err n="guests" />
        </div>

        {eventType === "other" && (
          <div className="field span-2">
            <label htmlFor={id("eventTypeOther")}>What kind of event?</label>
            <input id={id("eventTypeOther")} value={eventTypeOther} onChange={(e) => setEventTypeOther(e.target.value)} maxLength={60} placeholder="Housewarming" disabled={disabled} {...aria("eventTypeOther")} />
            <Err n="eventTypeOther" />
          </div>
        )}

        <div className="field">
          <label htmlFor={id("city")}>City <span className="optional">optional</span></label>
          <input id={id("city")} value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} placeholder="Pune" disabled={disabled} aria-describedby={id("city-hint")} />
          <Hint n="city">Helps the agents think about venues and weather.</Hint>
        </div>

        <div className="field">
          <label htmlFor={id("date")}>Date</label>
          <input id={id("date")} type="date" value={date} min={localDate()} onChange={(e) => setDate(e.target.value)} disabled={disabled} {...aria("date")} />
          <Err n="date" />
        </div>

        <div className="field span-2">
          <label htmlFor={id("budget")}>Budget</label>
          <div className="money">
            <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={disabled}>
              <option>INR</option><option>USD</option><option>EUR</option><option>GBP</option>
            </select>
            <input id={id("budget")} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} disabled={disabled} {...aria("budget", true)} />
          </div>
          <Hint n="budget">Whole number, 500 to 10,000,000. The plan will add up to exactly this.</Hint>
          <Err n="budget" />
        </div>

        <div className="field">
          <label htmlFor={id("startTime")}>Start time <span className="optional">optional</span></label>
          <input id={id("startTime")} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={disabled} />
        </div>

        <div className="field">
          <label htmlFor={id("venueType")}>Venue <span className="optional">optional</span></label>
          <select id={id("venueType")} value={venueType} onChange={(e) => setVenueType(e.target.value)} disabled={disabled}>
            <option value="">Not decided</option>
            <option value="indoor">Indoor</option>
            <option value="outdoor">Outdoor</option>
          </select>
        </div>

        <div className="field span-2">
          <label htmlFor={id("notes")}>Vibe and notes <span className="optional">optional</span></label>
          <textarea id={id("notes")} value={notes} onChange={(e) => setNotes(e.target.value.slice(0, notesMax))} maxLength={notesMax} rows={4} placeholder="Theme, dietary needs, hard constraints" disabled={disabled} aria-describedby={id("notes-hint")} />
          <Hint n="notes">{`${notes.length} of ${notesMax} characters.`}</Hint>
        </div>
      </div>

      <label className="switch" htmlFor={id("demo")}>
        <input id={id("demo")} type="checkbox" role="switch" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} disabled={disabled} />
        <span className="switch-track" aria-hidden="true" />
        <span className="switch-text">
          <strong><FlaskConical size={14} strokeWidth={1.5} aria-hidden="true" /> Demo mode</strong>
          <span>Seed mistakes so you can watch the Devil&apos;s Advocate catch them.</span>
        </span>
      </label>

      <div className="cta-row">
        <button className="btn primary cta" type="submit" disabled={disabled}>
          <Sparkles size={16} strokeWidth={1.5} aria-hidden="true" /> {disabled ? "Agents are working" : "Generate plan"}
        </button>
        <p className="muted small">About 30 seconds. Demo mode takes closer to a minute.</p>
      </div>
    </form>
  );
}
