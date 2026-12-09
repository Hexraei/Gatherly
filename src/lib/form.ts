import type { PlanInputPayload } from "./api";

export const EVENT_TYPES = [
  { value: "college_fest", label: "College fest" },
  { value: "workshop", label: "Workshop" },
  { value: "birthday", label: "Birthday party" },
  { value: "wedding", label: "Wedding" },
  { value: "corporate", label: "Corporate meetup" },
  { value: "other", label: "Other" },
];

export const EXAMPLES = [
  { label: "Birthday for 40", eventType: "birthday", guests: "40", budget: "50000", notes: "Evening party with cake and music." },
  { label: "Product launch", eventType: "corporate", guests: "120", budget: "300000", notes: "Product launch with a demo stage and press seating." },
  { label: "Wedding sangeet", eventType: "wedding", guests: "150", budget: "600000", notes: "Sangeet night: live music, dance floor, dinner." },
  { label: "College fest for 300", eventType: "college_fest", guests: "300", budget: "80000", notes: "" },
];

export type Example = (typeof EXAMPLES)[number];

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

export function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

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
  if (!Number.isInteger(budget) || budget < 500 || budget > 10_000_000) errors.budget = "Enter a whole number from 500 to 10,000,000.";
  if (!Number.isInteger(guests) || guests < 1 || guests > 5000) errors.guests = "Guests must be a whole number from 1 to 5000.";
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
