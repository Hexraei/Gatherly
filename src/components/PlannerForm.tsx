import { useState } from "react";
import type { PlanInputPayload } from "../lib/api";

const EVENT_TYPES = [
  { value: "college_fest", label: "College fest" },
  { value: "workshop", label: "Workshop" },
  { value: "birthday", label: "Birthday party" },
  { value: "wedding", label: "Wedding" },
  { value: "corporate", label: "Corporate meetup" },
  { value: "other", label: "Other" },
];

const SAMPLES = [
  { label: "Birthday, 30 guests, \u20B925k", values: { eventType: "birthday", guests: 30, budget: 25000 } },
  { label: "Workshop, 80 guests, \u20B940k", values: { eventType: "workshop", guests: 80, budget: 40000 } },
  { label: "College fest, 500 guests, \u20B93L", values: { eventType: "college_fest", guests: 500, budget: 300000 } },
];

function nextWeek(): string {
  const d = new Date();
  d.setDate(d.getDate() + 14);
  return d.toISOString().slice(0, 10);
}

export default function PlannerForm({
  disabled,
  onSubmit,
}: {
  disabled: boolean;
  onSubmit: (p: PlanInputPayload) => void;
}) {
  const [eventType, setEventType] = useState("birthday");
  const [eventTypeOther, setEventTypeOther] = useState("");
  const [date, setDate] = useState(nextWeek());
  const [budget, setBudget] = useState("25000");
  const [currency, setCurrency] = useState("INR");
  const [guests, setGuests] = useState("30");
  const [startTime, setStartTime] = useState("");
  const [venueType, setVenueType] = useState("");
  const [notes, setNotes] = useState("");
  const [demoMode, setDemoMode] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function applySample(s: (typeof SAMPLES)[number]) {
    setEventType(s.values.eventType);
    setGuests(String(s.values.guests));
    setBudget(String(s.values.budget));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    const b = Number(budget);
    const g = Number(guests);
    if (!date) errs.date = "Pick a date.";
    else if (date < new Date().toISOString().slice(0, 10)) errs.date = "The date cannot be in the past.";
    if (!Number.isInteger(b) || b < 500) errs.budget = "Budget must be at least 500.";
    if (!Number.isInteger(g) || g < 1 || g > 5000) errs.guests = "Guests must be between 1 and 5000.";
    if (eventType === "other" && !eventTypeOther.trim()) errs.eventTypeOther = "Name the event type.";
    setErrors(errs);
    if (Object.keys(errs).length) return;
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
    <form onSubmit={submit} noValidate>
      <div className="sample-row" role="group" aria-label="Sample events">
        <span className="sample-label">Try:</span>
        {SAMPLES.map((s) => (
          <button type="button" key={s.label} className="chip" onClick={() => applySample(s)} disabled={disabled}>
            {s.label}
          </button>
        ))}
      </div>

      <div className="grid">
        <div className="field">
          <label htmlFor="eventType">Event type</label>
          <select id="eventType" value={eventType} onChange={(e) => setEventType(e.target.value)} disabled={disabled}>
            {EVENT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>{t.label}</option>
            ))}
          </select>
        </div>
        {eventType === "other" && (
          <div className="field">
            <label htmlFor="eventTypeOther">Name it</label>
            <input
              id="eventTypeOther"
              value={eventTypeOther}
              onChange={(e) => setEventTypeOther(e.target.value)}
              maxLength={60}
              placeholder="Housewarming"
              disabled={disabled}
            />
            {errors.eventTypeOther && <p className="field-error">{errors.eventTypeOther}</p>}
          </div>
        )}
        <div className="field">
          <label htmlFor="date">Date</label>
          <input id="date" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} disabled={disabled} />
          {errors.date && <p className="field-error">{errors.date}</p>}
        </div>
        <div className="field">
          <label htmlFor="budget">Budget</label>
          <div className="budget-row">
            <select id="currency" aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={disabled}>
              <option value="INR">INR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
            <input id="budget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} disabled={disabled} />
          </div>
          {errors.budget && <p className="field-error">{errors.budget}</p>}
        </div>
        <div className="field">
          <label htmlFor="guests">Guests</label>
          <input id="guests" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} disabled={disabled} />
          {errors.guests && <p className="field-error">{errors.guests}</p>}
        </div>
        <div className="field">
          <label htmlFor="startTime">Start time <span className="optional">(optional)</span></label>
          <input id="startTime" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} disabled={disabled} />
        </div>
        <div className="field">
          <label htmlFor="venueType">Venue <span className="optional">(optional)</span></label>
          <select id="venueType" value={venueType} onChange={(e) => setVenueType(e.target.value)} disabled={disabled}>
            <option value="">Not sure</option>
            <option value="indoor">Indoor</option>
            <option value="outdoor">Outdoor</option>
          </select>
        </div>
      </div>

      <div className="field">
        <label htmlFor="notes">Notes <span className="optional">(optional)</span></label>
        <textarea
          id="notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
          rows={2}
          placeholder="Anything the agents should know: theme, dietary needs, constraints..."
          disabled={disabled}
        />
      </div>

      <div className="form-footer">
        <label className="demo-toggle">
          <input type="checkbox" checked={demoMode} onChange={(e) => setDemoMode(e.target.checked)} disabled={disabled} />
          Demo: seed mistakes so the Devil&apos;s Advocate catches them
        </label>
        <button className="btn primary" type="submit" disabled={disabled}>
          {disabled ? "Planning..." : "Plan my event"}
        </button>
      </div>
    </form>
  );
}
