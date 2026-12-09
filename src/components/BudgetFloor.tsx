import { TriangleAlert } from "lucide-react";
import { formatMoney } from "../lib/export";

/** Same floor the API's PER_GUEST_LOW check uses: under 50 per guest food and venue cannot be costed realistically. */
export const PER_GUEST_FLOOR = 50;

export const belowFloor = (budget: number, guests: number) => guests > 0 && budget / guests < PER_GUEST_FLOOR;

export default function BudgetFloor({ budget, guests, currency }: { budget: number; guests: number; currency: string }) {
  if (!belowFloor(budget, guests)) return null;
  return (
    <div className="banner warn" role="status">
      <TriangleAlert size={16} strokeWidth={1.5} aria-hidden="true" />
      <p>
        <strong>This budget is below a workable floor.</strong> {formatMoney(budget, currency)} for {guests.toLocaleString()} guests is{" "}
        {formatMoney(Math.round(budget / guests), currency)} each, under the {formatMoney(PER_GUEST_FLOOR, currency)} per guest needed for
        basic food and a venue. Treat the lines below as a rough split, not something you can book against, or raise the budget or cut the
        guest count.
      </p>
    </div>
  );
}
