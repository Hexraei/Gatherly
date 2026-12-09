import type { BudgetLine, ChecklistItem, Issue, Plan, PlanInputPayload, PlanResult, ScheduleItem, TraceEvent } from "./api";
import { addDays, localDate } from "./dates";

// Stored example plans. They open instantly with no model call, so the first click never waits or fails.
// Dates are computed from today so the plans always look current; amounts are fixed and add up exactly.

interface Spec {
  id: string;
  label: string;
  input: Omit<PlanInputPayload, "date">;
  /** Days from today to the event. */
  inDays: number;
  summary: string;
  schedule: ScheduleItem[];
  budget: BudgetLine[];
  /** `due` is days relative to the event date (negative is before). */
  checklist: (Omit<ChecklistItem, "due"> & { due: number })[];
  /** What the Devil's Advocate flagged in the first draft, so the plan shows a real fix loop. */
  objections: Issue[];
}

const task = (t: string, phase: ChecklistItem["phase"], due: number, priority: ChecklistItem["priority"], category: string) => ({
  task: t,
  phase,
  due,
  priority,
  category,
});
const slot = (start: string, end: string, title: string, owner: string, notes?: string): ScheduleItem => ({
  start,
  end,
  title,
  owner,
  notes,
});
const line = (category: string, amount: number, min: number, target: number, notes: string): BudgetLine => ({
  category,
  amount,
  min,
  target,
  notes,
});

const SPECS: Spec[] = [
  {
    id: "birthday",
    label: "Birthday for 40",
    input: {
      eventType: "birthday",
      budget: 50000,
      currency: "INR",
      guests: 40,
      startTime: "17:00",
      venueType: "indoor",
      notes: "Evening party with cake and music.",
    },
    inDays: 30,
    summary:
      "An evening birthday for 40 guests: arrivals at 17:00, dinner at 19:00, cake at 20:30 and a close at 22:00. Food and venue take 70% of the budget and 6% is held as contingency.",
    schedule: [
      slot("15:30", "17:00", "Venue setup and sound check", "Venue team"),
      slot("17:00", "18:00", "Guests arrive, welcome drinks", "Host"),
      slot("18:00", "19:00", "Music and games", "DJ"),
      slot("19:00", "20:30", "Dinner service", "Caterer"),
      slot("20:30", "21:00", "Cake cutting and toasts", "Host"),
      slot("21:00", "22:00", "Dance floor and close", "DJ"),
    ],
    budget: [
      line("Venue", 15000, 12000, 16000, "Private hall for 40, four hours"),
      line("Food and Beverages", 20000, 16000, 22000, "About 500 per head, dinner and drinks"),
      line("Birthday Cake", 3000, 2000, 3500, "Custom cake, 3 kg"),
      line("Music and Entertainment", 5000, 4000, 6000, "DJ and sound"),
      line("Decorations", 4000, 3000, 5000, "Balloons, lights and a photo corner"),
      line("Contingency", 3000, 2500, 5000, "6% buffer for surprises"),
    ],
    checklist: [
      task("Book the venue", "before", -28, "high", "venue"),
      task("Send invitations", "before", -21, "high", "guests"),
      task("Order the cake", "before", -10, "medium", "food"),
      task("Confirm the caterer's headcount", "before", -5, "high", "food"),
      task("Brief the DJ on the playlist", "before", -3, "medium", "music"),
      task("Set up the venue and test sound", "day_of", 0, "high", "venue"),
      task("Settle the venue and caterer balances", "after", 1, "medium", "payments"),
      task("Share photos with guests", "after", 3, "low", "guests"),
    ],
    objections: [
      {
        severity: "critical",
        area: "budget",
        evidence: "The first draft's budget lines added up to ₹54,000 against a ₹50,000 budget.",
        suggestedFix: "Trim food and venue so the lines add up to exactly ₹50,000.",
      },
      {
        severity: "major",
        area: "checklist",
        evidence: "No checklist item covers a first-aid kit or an emergency contact for 40 guests.",
        suggestedFix: "Add a safety item to the day-of tasks.",
      },
    ],
  },
  {
    id: "wedding",
    label: "Wedding sangeet",
    input: {
      eventType: "wedding",
      budget: 600000,
      currency: "INR",
      guests: 150,
      startTime: "18:00",
      venueType: "indoor",
      notes: "Sangeet night: live music, dance floor, dinner.",
    },
    inDays: 60,
    summary:
      "A sangeet night for 150 guests: welcome at 18:00, performances from 19:00, dinner at 21:00 and a dance floor until midnight. Catering is the biggest line at 35% and 5% is held as contingency.",
    schedule: [
      slot("14:00", "17:30", "Stage, lighting and sound setup", "Decor team"),
      slot("18:00", "19:00", "Guests arrive, welcome drinks", "Family hosts"),
      slot("19:00", "20:30", "Family performances", "Choreographer"),
      slot("20:30", "21:00", "Live music set", "Band"),
      slot("21:00", "22:30", "Dinner", "Caterer"),
      slot("22:30", "23:59", "Dance floor", "DJ"),
    ],
    budget: [
      line("Venue", 150000, 120000, 160000, "Banquet hall with stage, one evening"),
      line("Catering", 210000, 170000, 230000, "About 1,400 per head, dinner and snacks"),
      line("Live Music and DJ", 80000, 60000, 90000, "Band set plus DJ for the dance floor"),
      line("Decor and Lighting", 70000, 50000, 80000, "Stage, entrance and lighting"),
      line("Photo and Video", 45000, 35000, 50000, "Photographer and short film"),
      line("Choreography and Favours", 15000, 10000, 18000, "Rehearsals and guest favours"),
      line("Contingency", 30000, 25000, 45000, "5% buffer for surprises"),
    ],
    checklist: [
      task("Book the venue and the band", "before", -55, "high", "venue"),
      task("Send invitations and collect RSVPs", "before", -40, "high", "guests"),
      task("Book photographer and decor", "before", -35, "medium", "vendors"),
      task("Schedule choreography rehearsals", "before", -21, "medium", "entertainment"),
      task("Finalise the menu and headcount", "before", -10, "high", "food"),
      task("Confirm vendor arrival times", "before", -2, "high", "vendors"),
      task("Stage walk-through and sound check", "day_of", 0, "high", "venue"),
      task("Keep a first-aid kit at the venue", "day_of", 0, "medium", "safety"),
      task("Settle vendor balances", "after", 2, "medium", "payments"),
    ],
    objections: [
      {
        severity: "critical",
        area: "schedule",
        evidence: "Dinner ran past the live music set, so the band would have played over service.",
        suggestedFix: "Move dinner to 21:00 and end the music set before it.",
      },
      {
        severity: "major",
        area: "budget",
        evidence: "The first draft left only 2% for contingency on a 150-guest event.",
        suggestedFix: "Hold at least 5% as a visible contingency line.",
      },
    ],
  },
  {
    id: "corporate",
    label: "Product launch",
    input: {
      eventType: "corporate",
      budget: 300000,
      currency: "INR",
      guests: 120,
      startTime: "10:00",
      venueType: "indoor",
      notes: "Product launch with a demo stage and press seating.",
    },
    inDays: 40,
    summary:
      "A morning product launch for 120 guests: registration at 10:00, keynote at 10:45, live demos at 11:30 and press Q and A before lunch. Venue and AV take 30% and 8% is held as contingency.",
    schedule: [
      slot("07:30", "09:45", "Stage, AV and demo stations setup", "Production crew"),
      slot("09:45", "10:45", "Registration and press check-in", "Event staff"),
      slot("10:45", "11:30", "Keynote", "CEO"),
      slot("11:30", "12:30", "Live product demos", "Product team"),
      slot("12:30", "13:15", "Press Q and A", "Comms lead"),
      slot("13:15", "14:30", "Lunch and networking", "Caterer"),
    ],
    budget: [
      line("Venue and AV", 90000, 75000, 100000, "Hall, projection and sound for 120"),
      line("Stage and Demo Setup", 60000, 45000, 70000, "Stage, demo tables and signage"),
      line("Catering", 70000, 55000, 75000, "Tea, coffee and a seated lunch"),
      line("Press and Invites", 25000, 18000, 30000, "Press kit, invitations and outreach"),
      line("Branding", 30000, 22000, 35000, "Banners, badges and giveaways"),
      line("Contingency", 25000, 20000, 35000, "8% buffer for surprises"),
    ],
    checklist: [
      task("Book the venue and AV vendor", "before", -38, "high", "venue"),
      task("Send press and guest invitations", "before", -30, "high", "guests"),
      task("Print badges and signage", "before", -10, "medium", "branding"),
      task("Rehearse the keynote and demos", "before", -3, "high", "program"),
      task("Test AV and the demo network", "before", -1, "high", "venue"),
      task("Set up registration desk", "day_of", 0, "high", "guests"),
      task("Collect press feedback", "after", 1, "medium", "press"),
      task("Settle vendor invoices", "after", 7, "low", "payments"),
    ],
    objections: [
      {
        severity: "major",
        area: "schedule",
        evidence: "The demos started before registration closed, so press would miss the keynote.",
        suggestedFix: "Give registration a full hour and start the keynote after it.",
      },
      {
        severity: "major",
        area: "budget",
        evidence: "The first draft had no line for press outreach, a core part of a launch.",
        suggestedFix: "Add a press and invites line.",
      },
    ],
  },
  {
    id: "college_fest",
    label: "College fest for 300",
    input: { eventType: "college_fest", budget: 80000, currency: "INR", guests: 300, startTime: "09:00", venueType: "outdoor", notes: "" },
    inDays: 35,
    summary:
      "A one-day fest for 300 students: gates at 09:00, a stage programme from 11:00, food stalls through the afternoon and a headline act at 17:00. Food is the biggest line at 45% and 10% is held as contingency.",
    schedule: [
      slot("07:00", "09:00", "Stage, sound and stall setup", "Organising team"),
      slot("09:00", "11:00", "Gates open, registration, food stalls", "Volunteers"),
      slot("11:00", "13:00", "Stage programme: dance and music", "Cultural committee"),
      slot("13:00", "14:00", "Lunch break", "Food stalls"),
      slot("14:00", "17:00", "Competitions and games", "Events committee"),
      slot("17:00", "19:00", "Headline act and closing", "Stage manager"),
    ],
    budget: [
      line("Food and Beverages", 36000, 28000, 40000, "Stalls and water for 300"),
      line("Stage and Sound", 22000, 17000, 25000, "Stage, PA system and lighting"),
      line("Decorations", 8000, 5000, 10000, "Gate, banners and stage backdrop"),
      line("Security and Volunteers", 6000, 4000, 8000, "Gate security and volunteer meals"),
      line("Contingency", 8000, 6000, 12000, "10% buffer for surprises"),
    ],
    checklist: [
      task("Get the campus permission letter", "before", -30, "high", "permissions"),
      task("Book stage, sound and lighting", "before", -21, "high", "vendors"),
      task("Confirm food stall vendors", "before", -14, "high", "food"),
      task("Recruit and brief volunteers", "before", -7, "medium", "people"),
      task("Arrange a first-aid desk", "before", -3, "high", "safety"),
      task("Run a sound and stage check", "day_of", 0, "high", "vendors"),
      task("Clean up and return rentals", "after", 1, "medium", "venue"),
      task("Settle vendor payments", "after", 3, "low", "payments"),
    ],
    objections: [
      {
        severity: "critical",
        area: "budget",
        evidence: "The first draft's budget lines added up to ₹94,400 against an ₹80,000 budget.",
        suggestedFix: "Cut stage and food lines so they add up to exactly ₹80,000.",
      },
      {
        severity: "critical",
        area: "schedule",
        evidence: "Venue setup overlapped the gate opening, with stalls still being built as guests arrived.",
        suggestedFix: "Finish setup by 09:00, before the gates open.",
      },
      {
        severity: "major",
        area: "checklist",
        evidence: "No checklist item covers safety or first aid for 300 people.",
        suggestedFix: "Add a first-aid desk to the before tasks.",
      },
    ],
  },
];

export { addDays };

export const EXAMPLE_LIST = SPECS.map(({ id, label }) => ({ id, label }));

/** The same examples as form values, so the chips and the stored plans can never drift apart. */
export const FORM_EXAMPLES = SPECS.map((s) => ({
  label: s.label,
  eventType: s.input.eventType,
  guests: String(s.input.guests),
  budget: String(s.input.budget),
  notes: s.input.notes ?? "",
}));

const AFTER = ["Mastermind is breaking the event into steps.", "Workhorse drafted the plan.", "Workhorse drafted the plan again."];

function traceFor(objections: Issue[]): TraceEvent[] {
  const e = (
    t: number,
    agent: TraceEvent["agent"],
    kind: string,
    message: string,
    round: number,
    extra: Partial<TraceEvent> = {},
  ): TraceEvent => ({ t, agent, kind, message, round, ...extra });
  return [
    e(900, "mastermind", "start", AFTER[0], 0),
    e(2600, "mastermind", "plan", "Plan: schedule, then budget, then checklist.", 0),
    e(7400, "workhorse", "draft", AFTER[1], 0),
    e(7600, "system", "validation", "Automatic checks found no arithmetic errors.", 0),
    e(12100, "devils_advocate", "issues", `Round 1: ${objections.length} issue${objections.length === 1 ? "" : "s"} found.`, 0, {
      issues: objections,
    }),
    e(12200, "workhorse", "rework", "Round 1: reworking the plan.", 1),
    e(16300, "workhorse", "draft", AFTER[2], 1),
    e(16500, "system", "validation", "Automatic checks found no arithmetic errors.", 1),
    e(19800, "devils_advocate", "issues", "Round 2: no issues found.", 1, { issues: [] }),
    e(19900, "system", "done", "Plan ready.", 1),
  ];
}

export function buildExample(id: string, today = localDate()): { input: PlanInputPayload; result: PlanResult } | null {
  const s = SPECS.find((x) => x.id === id);
  if (!s) return null;
  const date = addDays(today, s.inDays);
  const plan: Plan = {
    summary: s.summary,
    schedule: s.schedule,
    budget: s.budget,
    checklist: s.checklist.map((c) => ({ ...c, due: addDays(date, c.due) })),
  };
  return {
    input: { ...s.input, date },
    result: { plan, trace: traceFor(s.objections), risks: [], source: "gemini", rounds: 1, demoSeeded: false },
  };
}
