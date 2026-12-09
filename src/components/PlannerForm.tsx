import { useId, useState } from "react";
import { FlaskConical, Sparkles } from "lucide-react";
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
  { label: "Birthday, 30 guests, 25k", eventType: "birthday", guests: "30", budget: "25000" },
  { label: "Workshop, 80 guests, 40k", eventType: "workshop", guests: "80", budget: "40000" },
  { label: "College fest, 500 guests, 3L", eventType: "college_fest", guests: "500", budget: "300000" },
];

function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function FieldError({ id, msg }: { id: string; msg?: string }) {
  return msg ? (
    <p id={id} className="field-error">
      {msg}
    </p>
  ) : null;
}

export default function PlannerForm({
  disabled,
  onSubmit,
}: {
  disabled: boolean;
  onSubmit: (p: PlanInputPayload) => void;
}) {
  const uid = useId();
  const [eventType, setEventType] = useState("birthday");
  const [eventTypeOther, setEventTypeOther] = useState("");
  const [date, setDate] = useState(localDate(14));
  const [budget, setBudget] = useState("25000");
  const [currency, setCurrency] = useState("INR");
  const [guests, setGuests] = useState("30");
  const [startTime, setStartTime] = useState("");
  const [venueType, setVenueType] = useState("");
  const [notes, setNotes] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const id = (name: string) => `${uid}-${name}`;
  const err = (name: string) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? id(name + "-err") : undefined,
  });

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
    if (Object.keys(next).length) {
      const first = Object.keys(next)[0];
      document.getElementById(id(first))?.focus();
      return;
    }
    onSubmit({
      eventType,
      eventTypeOther: eventType === "other" ? eventTypeOther.trim() : undefined,
      date,
      budget: b,
      currency,
      guests: g,
      startTime: startTime || undefined,
      venueType: venueType || undefined,
      notes: notes.trim() || undefined,
      demoMode,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="form">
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
              setErrors({});
            }}
          >
            {x.label}
          </button>
        ))}
      </fieldset>

      <div className="field">
        <label htmlFor={id("eventType")}>Event type</label>
        <select id={id("eventType")} value={eventType} onChange={(e) => setEventType(e.target.value)} disabled={disabled}>
          {EVENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      {eventType === "other" && (
        <div className="field">
          <label htmlFor={id("eventTypeOther")}>What kind of event?</label>
          <input
            id={id("eventTypeOther")}
            value={eventTypeOther}
            onChange={(e) => setEventTypeOther(e.target.value)}
            maxLength={60}
            placeholder="Housewarming"
            disabled={disabled}
            {...err("eventTypeOther")}
          />
          <FieldError id={id("eventTypeOther-err")} msg={errors.eventTypeOther} />
        </div>
      )}

      <div className="row">
        <div className="field">
          <label htmlFor={id("date")}>Date</label>
          <input
            id={id("date")}
            type="date"
            value={date}
            min={localDate()}
            onChange={(e) => setDate(e.target.value)}
            disabled={disabled}
            {...err("date")}
          />
          <FieldError id={id("date-err")} msg={errors.date} />
        </div>
        <div className="field">
          <label htmlFor={id("startTime")}>
            Start time <span className="optional">optional</span>
          </label>
          <input id={id("startTime")} type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={disabled} />
        </div>
      </div>

      <div className="row">
        <div className="field">
          <label htmlFor={id("budget")}>Budget</label>
          <div className="money">
            <select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={disabled}>
              <option>INR</option>
              <option>USD</option>
              <option>EUR</option>
              <option>GBP</option>
            </select>
            <input
              id={id("budget")}
              inputMode="numeric"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              disabled={disabled}
              {...err("budget")}
            />
          </div>
          <FieldError id={id("budget-err")} msg={errors.budget} />
        </div>
        <div className="field">
          <label htmlFor={id("guests")}>Guests</label>
          <input
            id={id("guests")}
            inputMode="numeric"
            value={guests}
            onChange={(e) => setGuests(e.target.value)}
            disabled={disabled}
            {...err("guests")}
          />
          <FieldError id={id("guests-err")} msg={errors.guests} />
        </div>
      </div>

      <div className="field">
        <label htmlFor={id("venueType")}>
          Venue <span className="optional">optional</span>
        </label>
        <select id={id("venueType")} value={venueType} onChange={(e) => setVenueType(e.target.value)} disabled={disabled}>
          <option value="">Not decided</option>
          <option value="indoor">Indoor</option>
          <option value="outdoor">Outdoor</option>
        </select>
      </div>

      <div className="field">
        <label htmlFor={id("notes")}>
          Notes <span className="optional">optional</span>
        </label>
        <textarea
          id={id("notes")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Theme, dietary needs, hard constraints"
          disabled={disabled}
        />
      </div>

      <label className="switch" htmlFor={id("demo")}>
        <input
          id={id("demo")}
          type="checkbox"
          role="switch"
          checked={demoMode}
          onChange={(e) => setDemoMode(e.target.checked)}
          disabled={disabled}
        />
        <span className="switch-track" aria-hidden="true" />
        <span className="switch-text">
          <strong>
            <FlaskConical size={14} aria-hidden="true" /> Demo mode
          </strong>
          <span>Seed an overspend, a timing clash and a missing item so you can watch them get caught.</span>
        </span>
      </label>

      <button className="btn primary block" type="submit" disabled={disabled}>
        <Sparkles size={16} aria-hidden="true" /> {disabled ? "Agents are working" : "Plan my event"}
      </button>
    </form>
  );
}
