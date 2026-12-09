import type { PlanInputPayload } from "./api";
import { localDate } from "./dates";
import type { FORM_EXAMPLES } from "./examples";
import { BUDGET_MAX, BUDGET_MIN, GUESTS_MAX, GUESTS_MIN, grouped } from "./limits";

export { localDate };

export const EVENT_TYPES = [
  { value: "college_fest", label: "College fest" },
  { value: "workshop", label: "Workshop" },
  { value: "birthday", label: "Birthday party" },
  { value: "wedding", label: "Wedding" },
  { value: "corporate", label: "Corporate meetup" },
  { value: "other", label: "Other" },
];

export type Example = (typeof FORM_EXAMPLES)[number];

/** Everything the form holds, as the strings the inputs show. */
export interface FormValues {
  eventType: string;
  eventTypeOther: string;
  date: string;
  budget: string;
  currency: string;
  guests: string;
  city: string;
  startTime: string;
  venueType: string;
  notes: string;
  demoMode: boolean;
}

export type FormErrors = Partial<Record<"date" | "budget" | "guests" | "eventTypeOther", string>>;

export const initialValues = (): FormValues => ({
  eventType: "birthday",
  eventTypeOther: "",
  date: localDate(14),
  budget: "25000",
  currency: "INR",
  guests: "30",
  city: "",
  startTime: "",
  venueType: "",
  notes: "",
  demoMode: false,
});

// The API has no city field, so the city rides along at the start of the notes.
export const cityPrefix = (v: Pick<FormValues, "city">) => (v.city.trim() ? `City: ${v.city.trim()}. ` : "");
export const notesMax = (v: Pick<FormValues, "city">) => Math.max(0, 500 - cityPrefix(v).length);

export function validate(v: FormValues, today = localDate()): FormErrors {
  const errors: FormErrors = {};
  const budget = Number(v.budget);
  const guests = Number(v.guests);
  if (!v.date) errors.date = "Pick a date.";
  else if (v.date < today) errors.date = "The date cannot be in the past.";
  if (!Number.isInteger(budget) || budget < BUDGET_MIN || budget > BUDGET_MAX)
    errors.budget = `Enter a whole number from ${grouped(BUDGET_MIN)} to ${grouped(BUDGET_MAX)}.`;
  if (!Number.isInteger(guests) || guests < GUESTS_MIN || guests > GUESTS_MAX)
    errors.guests = `Guests must be a whole number from ${GUESTS_MIN} to ${GUESTS_MAX}.`;
  if (v.eventType === "other" && !v.eventTypeOther.trim()) errors.eventTypeOther = "Name the event type.";
  return errors;
}

/** Call only after `validate` returned no errors. */
export function toPayload(v: FormValues): PlanInputPayload {
  const notes = (cityPrefix(v) + v.notes.trim()).trim();
  return {
    eventType: v.eventType,
    eventTypeOther: v.eventType === "other" ? v.eventTypeOther.trim() : undefined,
    date: v.date,
    budget: Number(v.budget),
    currency: v.currency,
    guests: Number(v.guests),
    startTime: v.startTime || undefined,
    venueType: v.venueType || undefined,
    notes: notes || undefined,
    demoMode: v.demoMode,
  };
}
