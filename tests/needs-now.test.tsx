// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HowChecked from "../src/components/HowChecked";
import NeedsNow from "../src/components/NeedsNow";
import type { ChecklistItem, Issue } from "../src/lib/api";
import { needsNow } from "../src/lib/needs-now";

afterEach(cleanup);

const task = (t: string, due: string, priority: ChecklistItem["priority"], done = false): ChecklistItem => ({
  task: t,
  phase: "before",
  due,
  priority,
  category: "x",
  done,
});
const risk = (severity: Issue["severity"]): Issue => ({ severity, area: "budget", evidence: `budget ${severity}`, suggestedFix: "f" });
const TODAY = "2030-01-10";

describe("needsNow", () => {
  it("puts open blocking issues first, then tasks by due date and priority, and skips done work and minor notes", () => {
    const list = needsNow(
      [
        task("Later", "2030-01-20", "high"),
        task("Overdue", "2030-01-08", "low"),
        task("Done", "2030-01-01", "high", true),
        task("Same day high", "2030-01-12", "high"),
        task("Same day low", "2030-01-12", "low"),
      ],
      [risk("minor"), risk("critical")],
      TODAY,
    );
    expect(list.map((n) => n.title)).toEqual(["budget critical", "Overdue", "Same day high", "Same day low", "Later"]);
    expect(list[0].reason).toBe("Open budget issue (critical)");
    expect(list[1].reason).toBe("Overdue by 2 days, low priority");
    expect(list[2].reason).toBe("Due in 2 days, high priority");
  });

  it("words today and tomorrow, and caps the list", () => {
    const list = needsNow([task("a", TODAY, "high"), task("b", "2030-01-11", "high")], [], TODAY, 1);
    expect(list).toHaveLength(1);
    expect(list[0].reason).toBe("Due today, high priority");
    expect(needsNow([task("b", "2030-01-11", "high")], [], TODAY)[0].reason).toBe("Due in 1 day, high priority");
    expect(needsNow([task("c", "2030-01-09", "high")], [], TODAY)[0].reason).toBe("Overdue by 1 day, high priority");
  });
});

describe("NeedsNow and HowChecked", () => {
  it("says so when nothing is waiting", () => {
    render(<NeedsNow checklist={[task("a", "2030-01-01", "high", true)]} risks={[]} />);
    expect(screen.getByText(/nothing is waiting on you/i)).toBeTruthy();
  });
  it("lists what is waiting", () => {
    render(<NeedsNow checklist={[task("Book the venue", "2099-01-01", "high")]} risks={[]} />);
    expect(screen.getByText("Book the venue")).toBeTruthy();
  });
  it("explains model versus code", () => {
    render(<HowChecked />);
    expect(screen.getByText(/never gets the last word on a number/i)).toBeTruthy();
  });
});
