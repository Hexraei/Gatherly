import type { ChecklistItem, Plan, PlanInputPayload } from "./api";

const CURRENCY_SYMBOLS: Record<string, string> = { INR: "\u20B9", USD: "$", EUR: "\u20AC", GBP: "\u00A3" };

export function currencySymbol(code: string): string {
  return CURRENCY_SYMBOLS[code] ?? code + " ";
}

export function formatMoney(amount: number, currency: string): string {
  return currencySymbol(currency) + amount.toLocaleString("en-IN");
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r\n?|\n/g, "\\n");
}

export function toICS(plan: Plan, input: PlanInputPayload): string {
  const dt = (date: string, time: string) => date.replace(/-/g, "") + "T" + time.replace(":", "") + "00";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Gatherly//Event Plan//EN"];
  for (const item of plan.schedule) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${dt(input.date, item.start)}-${item.title.replace(/\W+/g, "-").slice(0, 30)}@gatherly`,
      `DTSTART:${dt(input.date, item.start)}`,
      `DTEND:${dt(input.date, item.end)}`,
      `SUMMARY:${icsEscape(item.title)}`,
      `DESCRIPTION:${icsEscape(`Owner: ${item.owner}${item.notes ? " - " + item.notes : ""}`)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function toText(plan: Plan, input: PlanInputPayload, risks: { severity: string; evidence: string }[]): string {
  const type = input.eventType === "other" && input.eventTypeOther ? input.eventTypeOther : input.eventType;
  const lines = [
    `${type.toUpperCase()} PLAN - ${input.date} - ${input.guests} guests - ${formatMoney(input.budget, input.currency)}`,
    "",
    plan.summary,
    "",
    "SCHEDULE",
    ...plan.schedule.map((s) => `  ${s.start}-${s.end}  ${s.title} (${s.owner})`),
    "",
    "BUDGET",
    ...plan.budget.map((b) => `  ${b.category}: ${formatMoney(b.amount, input.currency)} (${Math.round((b.amount / input.budget) * 100)}%)`),
    `  Per guest: ${formatMoney(Math.round(input.budget / input.guests), input.currency)}`,
    "",
    "CHECKLIST",
    ...(["before", "day_of", "after"] as const).map((phase) => {
      const items = plan.checklist.filter((c: ChecklistItem) => c.phase === phase);
      if (!items.length) return "";
      return `  ${phase.replace("_", " ").toUpperCase()}\n${items.map((c) => `    [${c.done ? "x" : " "}] ${c.task} - due ${c.due} (${c.priority})`).join("\n")}`;
    }).filter(Boolean),
  ];
  if (risks.length) {
    lines.push("", "RESIDUAL RISKS", ...risks.map((r) => `  [${r.severity}] ${r.evidence}`));
  }
  return lines.filter((l) => l !== undefined).join("\n");
}

export function download(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
