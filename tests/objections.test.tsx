// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Objections from "../src/components/Objections";
import type { Issue, TraceEvent } from "../src/lib/api";
import { objections } from "../src/lib/objections";

afterEach(cleanup);

const issue = (severity: Issue["severity"], area: string, evidence = `${area} ${severity}`): Issue => ({
  severity,
  area,
  evidence,
  suggestedFix: `fix ${area}`,
});
const review = (issues: Issue[], round = 0): TraceEvent => ({
  t: 1,
  agent: "devils_advocate",
  kind: "issues",
  message: "m",
  round,
  issues,
});

describe("objections", () => {
  it("marks a blocking issue revised when the next review no longer raises that area", () => {
    const o = objections([review([issue("critical", "budget")]), review([])]);
    expect(o).toHaveLength(1);
    expect(o[0]).toMatchObject({ review: 1, status: "revised", outcome: "Review 2 found no blocking budget issue." });
  });

  it("keeps it open when the same area is raised again, or when it is in the last review", () => {
    expect(objections([review([issue("major", "schedule")]), review([issue("major", "schedule")])])[0]).toMatchObject({
      status: "open",
      outcome: "Review 2 still found a blocking schedule issue.",
    });
    expect(objections([review([issue("major", "schedule")])])[0]).toMatchObject({
      status: "open",
      outcome: "Still open in the final plan.",
    });
  });

  it("does not let a minor note in the next review count as the same problem", () => {
    expect(objections([review([issue("critical", "budget")]), review([issue("minor", "budget")])])[0].status).toBe("revised");
  });

  it("accepts minor notes as they are, and handles a run with no reviews", () => {
    expect(objections([review([issue("minor", "checklist")])])[0].status).toBe("accepted");
    expect(objections([{ t: 1, agent: "mastermind", kind: "start", message: "m" }])).toEqual([]);
  });
});

describe("Objections cards", () => {
  const events = [
    review([
      issue("minor", "checklist"),
      issue("critical", "budget"),
      issue("major", "schedule"),
      issue("minor", "schedule"),
      issue("minor", "budget"),
      issue("minor", "checklist", "second"),
    ]),
    review([]),
  ];

  it("lists blocking objections first with their status, and folds the rest behind Show all", () => {
    render(<Objections events={events} />);
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0].textContent).toContain("Revised");
    expect(items[0].textContent).toContain("budget critical");
    fireEvent.click(screen.getByRole("button", { name: "Show all 6" }));
    expect(screen.getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Show fewer" })).toBeTruthy();
  });

  it("renders nothing when nothing was challenged", () => {
    const { container } = render(<Objections events={[review([])]} />);
    expect(container.textContent).toBe("");
  });
});

describe("Objections placeholder fix text", () => {
  it("shows what was asked for, but not the API's generic placeholder", () => {
    const real = issue("critical", "budget");
    const generic = { ...issue("major", "schedule"), suggestedFix: "Correct the flagged item." };
    render(<Objections events={[review([real, generic]), review([])]} />);
    expect(screen.getByText("Asked for: fix budget")).toBeTruthy();
    expect(screen.queryByText(/Correct the flagged item/)).toBeNull();
  });
});
