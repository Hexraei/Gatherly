import type { BudgetLine, ChecklistItem, Plan, PlanInput, ScheduleItem } from "./schemas.js";
import { DAY_END, DAY_START, toHHMM, toMinutes, todayStr } from "./validators.js";

/**
 * Deterministic planner. Rule-based, no model. Used when the model is
 * unavailable, and its output is also the safety net behind every LLM draft.
 * The result is labelled "offline planner" in the UI.
 */

interface EventProfile {
  durationMin: number;
  defaultStart: string;
  program: Array<[string, number, string]>; // title, minutes, owner
  categories: Array<[string, number]>; // category, share of budget
  extraChecklist: Array<[string, "high" | "medium" | "low", string]>; // task, priority, category
}

const PROFILES: Record<string, EventProfile> = {
  college_fest: {
    durationMin: 8 * 60,
    defaultStart: "09:00",
    program: [
      ["Venue setup, sound check and signage", 120, "Logistics lead"],
      ["Registration desk opens", 45, "Volunteers"],
      ["Opening ceremony", 30, "Host"],
      ["Main events block 1", 120, "Event coordinators"],
      ["Lunch break", 60, "Caterer"],
      ["Main events block 2", 120, "Event coordinators"],
      ["Prize distribution and closing", 45, "Host"],
      ["Teardown, equipment return and cleanup", 60, "Logistics lead"],
    ],
    categories: [
      ["Venue and setup", 0.22],
      ["Food and refreshments", 0.3],
      ["Sound, lights and AV", 0.18],
      ["Prizes and certificates", 0.12],
      ["Publicity and decor", 0.08],
      ["Contingency", 0.1],
    ],
    extraChecklist: [
      ["Get college authority permission for venue and timings", "high", "permissions"],
      ["Arrange first-aid kit and a medical contact on site", "high", "safety"],
      ["Brief volunteers on roles and emergency exits", "medium", "safety"],
    ],
  },
  workshop: {
    durationMin: 4 * 60,
    defaultStart: "10:00",
    program: [
      ["Room setup, projector and materials check", 45, "Organiser"],
      ["Check-in and seating", 15, "Volunteers"],
      ["Session 1 with live exercises", 75, "Trainer"],
      ["Break with refreshments", 20, "Caterer"],
      ["Session 2 with Q&A", 75, "Trainer"],
      ["Feedback forms and wrap-up", 15, "Organiser"],
      ["Room reset and equipment return", 15, "Organiser"],
    ],
    categories: [
      ["Venue", 0.2],
      ["Trainer fee and materials", 0.35],
      ["Food and refreshments", 0.2],
      ["Equipment and stationery", 0.15],
      ["Contingency", 0.1],
    ],
    extraChecklist: [
      ["Confirm venue booking and any institutional approval", "high", "permissions"],
      ["Test projector, mics and backup laptop", "high", "safety"],
      ["Keep a first-aid kit and drinking water accessible", "medium", "safety"],
    ],
  },
  birthday: {
    durationMin: 4 * 60,
    defaultStart: "17:00",
    program: [
      ["Decor, cake and food setup", 60, "Family team"],
      ["Guests arrive, welcome drinks", 30, "Host"],
      ["Games and activities", 60, "Activity lead"],
      ["Cake cutting", 20, "Host"],
      ["Dinner served", 60, "Caterer"],
      ["Return gifts and goodbyes", 20, "Family team"],
      ["Cleanup and leftover packing", 30, "Family team"],
    ],
    categories: [
      ["Food and cake", 0.4],
      ["Decor and theme", 0.2],
      ["Venue or home setup", 0.1],
      ["Games and entertainment", 0.1],
      ["Return gifts", 0.1],
      ["Contingency", 0.1],
    ],
    extraChecklist: [
      ["Confirm the venue or society permission if using a common hall", "high", "permissions"],
      ["Check guest allergies with parents before finalising the menu", "high", "safety"],
      ["Keep a first-aid kit handy for kids' activities", "medium", "safety"],
    ],
  },
  wedding: {
    durationMin: 10 * 60,
    defaultStart: "08:00",
    program: [
      ["Venue, decor and mandap setup", 150, "Decor team"],
      ["Guest arrival and welcome", 60, "Ushers"],
      ["Ceremony", 120, "Officiant"],
      ["Photo session", 45, "Photographer"],
      ["Reception lunch or dinner", 90, "Caterer"],
      ["Family rituals and blessings", 60, "Family elders"],
      ["Send-off and gift desk close", 30, "Ushers"],
      ["Teardown and vendor settlement", 45, "Logistics lead"],
    ],
    categories: [
      ["Venue", 0.25],
      ["Catering", 0.35],
      ["Decor and flowers", 0.15],
      ["Photography", 0.1],
      ["Attire and makeup", 0.05],
      ["Contingency", 0.1],
    ],
    extraChecklist: [
      ["Book marriage hall and confirm the booking in writing", "high", "permissions"],
      ["Confirm any municipal or venue permits for loudspeakers", "medium", "permissions"],
      ["Arrange first-aid and a doctor-on-call for elderly guests", "high", "safety"],
    ],
  },
  corporate: {
    durationMin: 5 * 60,
    defaultStart: "09:30",
    program: [
      ["AV setup and registration desk", 60, "Logistics lead"],
      ["Welcome and keynote", 45, "Host"],
      ["Speaker sessions", 90, "Speakers"],
      ["Networking lunch", 60, "Caterer"],
      ["Panel and closing remarks", 45, "Host"],
      ["Venue reset and vendor handover", 30, "Logistics lead"],
    ],
    categories: [
      ["Venue and AV", 0.35],
      ["Food and beverages", 0.3],
      ["Speaker costs and kits", 0.2],
      ["Branding and signage", 0.05],
      ["Contingency", 0.1],
    ],
    extraChecklist: [
      ["Confirm venue contract and AV requirements in writing", "high", "permissions"],
      ["Share emergency contacts and venue exits with staff", "medium", "safety"],
      ["Plan a backup for speaker no-shows", "high", "contingency"],
    ],
  },
};

function profileFor(input: PlanInput): EventProfile {
  return PROFILES[input.eventType] ?? PROFILES.workshop;
}

export function fallbackPlan(input: PlanInput, today: string = todayStr()): Plan {
  const profile = profileFor(input);
  // startTime is the EVENT start: setup finishes by then, the program follows.
  const eventStart = Math.max(
    DAY_START + 60,
    Math.min(input.startTime ? toMinutes(input.startTime) : toMinutes(profile.defaultStart), 22 * 60),
  );
  const [setupItem, ...program] = profile.program;
  const programTotal = program.reduce((a, [, m]) => a + m, 0);
  const scale = Math.min(1, (DAY_END - eventStart) / programTotal);
  const setupDur = Math.max(15, Math.floor(setupItem[1] * scale));
  const setupStart = Math.max(DAY_START, eventStart - setupDur);

  const schedule: ScheduleItem[] = [{ start: toHHMM(setupStart), end: toHHMM(eventStart), title: setupItem[0], owner: setupItem[2] }];
  let cursor = eventStart;
  for (const [title, mins, owner] of program) {
    const dur = Math.max(15, Math.floor(mins * scale));
    if (cursor >= DAY_END) break;
    const e = Math.min(DAY_END, cursor + dur);
    schedule.push({ start: toHHMM(cursor), end: toHHMM(e), title, owner });
    cursor = e;
  }

  const budget: BudgetLine[] = [];
  let allocated = 0;
  profile.categories.forEach(([category, share], i) => {
    const isLast = i === profile.categories.length - 1;
    const amount = isLast ? input.budget - allocated : Math.round(input.budget * share);
    allocated += amount;
    budget.push({ category, amount });
  });

  // Scale "before" deadlines to the real lead time: never in the past, never after the event.
  const leadDays = Math.max(0, Math.round((Date.parse(input.date) - Date.parse(today)) / 86400000));
  const dueBefore = (offset: number) => shiftDate(input.date, -Math.min(offset, leadDays));
  const checklist: ChecklistItem[] = [
    { task: "Fix the venue and confirm the booking", phase: "before", due: dueBefore(21), priority: "high", category: "venue" },
    { task: "Finalise catering for " + input.guests + " guests", phase: "before", due: dueBefore(10), priority: "high", category: "food" },
    { task: "Collect all permissions and approvals", phase: "before", due: dueBefore(14), priority: "high", category: "permissions" },
    {
      task: "Build a contingency plan (weather, vendors, power)",
      phase: "before",
      due: dueBefore(7),
      priority: "high",
      category: "contingency",
    },
    { task: "Send invitations or announcements", phase: "before", due: dueBefore(14), priority: "medium", category: "guests" },
    { task: "Reconfirm every vendor 48 hours before", phase: "before", due: dueBefore(2), priority: "high", category: "vendors" },
    ...profile.extraChecklist.map(([task, priority, category]) => ({
      task,
      phase: "before" as const,
      due: dueBefore(7),
      priority,
      category,
    })),
    { task: "Run the schedule and keep the buffer slots", phase: "day_of", due: input.date, priority: "high", category: "operations" },
    { task: "Track spending against the budget lines", phase: "day_of", due: input.date, priority: "medium", category: "budget" },
    {
      task: "Settle vendor payments and collect feedback",
      phase: "after",
      due: shiftDate(input.date, 2),
      priority: "medium",
      category: "vendors",
    },
    { task: "Send thank-you notes and share photos", phase: "after", due: shiftDate(input.date, 3), priority: "low", category: "guests" },
  ];

  const type = input.eventType === "other" && input.eventTypeOther ? input.eventTypeOther : input.eventType.replace("_", " ");
  return {
    summary: `A ${type} for ${input.guests} guests on ${input.date} with a ${input.budget} ${input.currency} budget. The schedule runs ${profile.program.length} blocks including setup and teardown, the budget holds a contingency line, and the checklist covers venue, food, permissions, safety and backup plans. Built by the offline planner (model unavailable), so review the details before booking vendors.`,
    schedule,
    budget,
    checklist,
  };
}

function shiftDate(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
