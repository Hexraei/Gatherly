import { AlertCircle } from "lucide-react";
import { BUDGET_MAX, BUDGET_MIN, CURRENCIES, GUESTS_MAX, GUESTS_MIN, grouped } from "../lib/limits";
import { localDate } from "../lib/dates";
import { EVENT_TYPES, notesMax, type FormErrors, type FormValues } from "../lib/form";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error">
      <AlertCircle size={14} strokeWidth={1.5} aria-hidden="true" /> {message}
    </p>
  ) : null;
}

const Hint = ({ id, children }: { id: string; children: string }) => (
  <p id={id} className="hint">
    {children}
  </p>
);

interface Props {
  values: FormValues;
  errors: FormErrors;
  disabled: boolean;
  set: <K extends keyof FormValues>(key: K, value: FormValues[K]) => void;
  /** Builds a stable DOM id for a field. */
  id: (name: string) => string;
}

export default function FormFields({ values: v, errors, disabled, set, id }: Props) {
  const max = notesMax(v);
  // Links a field to its hint and error text, and flags it invalid, for assistive tech.
  const aria = (name: keyof FormErrors, hint?: boolean) => ({
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby":
      [hint && !errors[name] ? id(name + "-hint") : "", errors[name] ? id(name + "-err") : ""].filter(Boolean).join(" ") || undefined,
  });
  const err = (name: keyof FormErrors) => <FieldError id={id(name + "-err")} message={errors[name]} />;

  return (
    <div className="form-grid">
      <div className="field">
        <label htmlFor={id("eventType")}>Event type</label>
        <select id={id("eventType")} value={v.eventType} onChange={(e) => set("eventType", e.target.value)} disabled={disabled}>
          {EVENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={id("guests")}>Guests</label>
        <input
          id={id("guests")}
          inputMode="numeric"
          value={v.guests}
          onChange={(e) => set("guests", e.target.value)}
          disabled={disabled}
          {...aria("guests", true)}
        />
        {!errors.guests && <Hint id={id("guests-hint")}>{`Between ${GUESTS_MIN} and ${grouped(GUESTS_MAX)}.`}</Hint>}
        {err("guests")}
      </div>

      {v.eventType === "other" && (
        <div className="field span-2">
          <label htmlFor={id("eventTypeOther")}>What kind of event?</label>
          <input
            id={id("eventTypeOther")}
            value={v.eventTypeOther}
            onChange={(e) => set("eventTypeOther", e.target.value)}
            maxLength={60}
            placeholder="Housewarming"
            disabled={disabled}
            {...aria("eventTypeOther")}
          />
          {err("eventTypeOther")}
        </div>
      )}

      <div className="field">
        <label htmlFor={id("city")}>
          City <span className="optional">optional</span>
        </label>
        <input
          id={id("city")}
          value={v.city}
          onChange={(e) => set("city", e.target.value)}
          maxLength={60}
          placeholder="Pune"
          disabled={disabled}
          aria-describedby={id("city-hint")}
        />
        <Hint id={id("city-hint")}>Helps the agents think about venues and weather.</Hint>
      </div>

      <div className="field">
        <label htmlFor={id("date")}>Date</label>
        <input
          id={id("date")}
          type="date"
          value={v.date}
          min={localDate()}
          onChange={(e) => set("date", e.target.value)}
          disabled={disabled}
          {...aria("date")}
        />
        {err("date")}
      </div>

      <div className="field span-2">
        <label htmlFor={id("budget")}>Budget</label>
        <div className="money">
          <select aria-label="Currency" value={v.currency} onChange={(e) => set("currency", e.target.value)} disabled={disabled}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <input
            id={id("budget")}
            inputMode="numeric"
            value={v.budget}
            onChange={(e) => set("budget", e.target.value)}
            disabled={disabled}
            {...aria("budget", true)}
          />
        </div>
        {!errors.budget && (
          <Hint
            id={id("budget-hint")}
          >{`Whole number, ${grouped(BUDGET_MIN)} to ${grouped(BUDGET_MAX)}. The plan will add up to exactly this.`}</Hint>
        )}
        {err("budget")}
      </div>

      <div className="field">
        <label htmlFor={id("startTime")}>
          Start time <span className="optional">optional</span>
        </label>
        <input
          id={id("startTime")}
          type="time"
          value={v.startTime}
          onChange={(e) => set("startTime", e.target.value)}
          disabled={disabled}
        />
      </div>

      <div className="field">
        <label htmlFor={id("venueType")}>
          Venue <span className="optional">optional</span>
        </label>
        <select id={id("venueType")} value={v.venueType} onChange={(e) => set("venueType", e.target.value)} disabled={disabled}>
          <option value="">Not decided</option>
          <option value="indoor">Indoor</option>
          <option value="outdoor">Outdoor</option>
        </select>
      </div>

      <div className="field span-2">
        <label htmlFor={id("notes")}>
          Vibe and notes <span className="optional">optional</span>
        </label>
        <textarea
          id={id("notes")}
          value={v.notes}
          onChange={(e) => set("notes", e.target.value.slice(0, max))}
          maxLength={max}
          rows={4}
          placeholder="Theme, dietary needs, hard constraints"
          disabled={disabled}
          aria-describedby={id("notes-hint")}
        />
        <Hint id={id("notes-hint")}>{`${v.notes.length} of ${max} characters.`}</Hint>
      </div>
    </div>
  );
}
