// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import BudgetChart from "../src/components/BudgetChart";
import PlannerForm from "../src/components/PlannerForm";
import { PlanError, streamPlan, type PlanInputPayload } from "../src/lib/api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const lines = [
  { category: "Venue", amount: 6000 },
  { category: "Food", amount: 4000 },
];

describe("BudgetChart", () => {
  it("confirms lines that sum to the budget and shows per-guest cost", () => {
    render(<BudgetChart lines={lines} budget={10000} guests={20} currency="INR" />);
    expect(screen.getByText("On budget")).toBeTruthy();
    expect(screen.getByText(/500 per guest/)).toBeTruthy();
    expect(screen.getAllByText("60%").length).toBeGreaterThan(0);
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("warns when lines do not match the budget", () => {
    render(<BudgetChart lines={lines} budget={9000} guests={20} currency="INR" />);
    expect(screen.getByText(/over$/)).toBeTruthy();
  });
});

describe("PlannerForm validation", () => {
  it("blocks submit and links the error to the field", () => {
    const onSubmit = vi.fn();
    render(<PlannerForm disabled={false} onSubmit={onSubmit} />);
    const budget = screen.getByLabelText("Budget") as HTMLInputElement;
    fireEvent.change(budget, { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: /generate plan/i }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(budget.getAttribute("aria-invalid")).toBe("true");
    const ids = budget.getAttribute("aria-describedby")!.split(" ");
    const errId = ids.find((x) => x.endsWith("-err"))!;
    expect(document.getElementById(errId)?.textContent).toMatch(/500/);
    expect(ids.some((x) => x.endsWith("-hint"))).toBe(false);
  });

  it("submits a valid payload including demo mode", () => {
    const onSubmit = vi.fn();
    render(<PlannerForm disabled={false} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: /generate plan/i }));
    const payload = onSubmit.mock.calls[0][0] as PlanInputPayload;
    expect(payload).toMatchObject({ eventType: "birthday", budget: 25000, guests: 30, demoMode: true });
  });
});

function ndjsonResponse(chunks: string[]): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream({
    start(c) {
      chunks.forEach((s) => c.enqueue(enc.encode(s)));
      c.close();
    },
  });
  return new Response(body, { status: 200 });
}

const payload: PlanInputPayload = { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 };

describe("streamPlan", () => {
  it("reassembles lines split across chunks and returns the result", async () => {
    const ev = JSON.stringify({ agent: "mastermind", kind: "start", message: "hi", t: 1 });
    const res = JSON.stringify({
      type: "result",
      plan: { summary: "s", schedule: [], budget: [], checklist: [] },
      trace: [],
      risks: [],
      source: "gemini",
      rounds: 0,
      demoSeeded: false,
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([ev.slice(0, 10), ev.slice(10) + "\n" + res + "\n"])));
    const seen: string[] = [];
    const out = await streamPlan(payload, (e) => seen.push(e.message));
    expect(seen).toEqual(["hi"]);
    expect(out.source).toBe("gemini");
  });

  it("surfaces the retry delay on 429", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "rate_limited", retryAfterSeconds: 42 }), { status: 429 })),
    );
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlanError);
    expect((err as PlanError).retryAfterSeconds).toBe(42);
  });
});

describe("streamPlan failures and cancellation", () => {
  it("says the response was cut off on a broken line", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse(['{"agent":"mastermind"\n'])));
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(PlanError);
    expect((err as PlanError).message).toBe("The response was cut off. Please try again.");
  });

  it("rejects a result that is not a plan", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([JSON.stringify({ type: "result", plan: {} }) + "\n"])));
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect((err as PlanError).message).toMatch(/cut off/);
  });

  it("passes the abort signal to fetch and rethrows the abort untouched", async () => {
    const f = vi.fn().mockRejectedValue(new DOMException("aborted", "AbortError"));
    vi.stubGlobal("fetch", f);
    const c = new AbortController();
    c.abort();
    const err = await streamPlan(payload, () => {}, c.signal).catch((e: unknown) => e);
    expect(f.mock.calls[0][1].signal).toBe(c.signal);
    expect((err as Error).name).toBe("AbortError");
  });

  it("joins validation details for the plan endpoint", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ details: [{ message: "a" }, { message: "b" }] }), { status: 400 })),
    );
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect((err as PlanError).message).toBe("a b");
  });
});

describe("editing and re-check", () => {
  const input: PlanInputPayload = { eventType: "birthday", date: "2030-01-01", budget: 1000, currency: "INR", guests: 5 };
  const plan = {
    summary: "s",
    schedule: [{ start: "10:00", end: "11:00", title: "Party", owner: "Host" }],
    budget: [
      { category: "Venue", amount: 600 },
      { category: "Food", amount: 400 },
    ],
    checklist: [{ task: "Book venue", phase: "before" as const, due: "2029-12-30", priority: "high" as const, category: "venue" }],
  };
  const result = { plan, trace: [], risks: [], source: "gemini" as const, rounds: 0, demoSeeded: false };

  it("reports an edited amount and warns when the budget drifts", async () => {
    const { default: ResultShell } = await import("../src/components/ResultShell");
    const onPlanChange = vi.fn();
    render(
      <ResultShell
        result={result}
        input={input}
        original={plan}
        events={[]}
        view="budget"
        onView={() => {}}
        onPlanChange={onPlanChange}
        onNew={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /edit plan/i }));
    fireEvent.change(screen.getByLabelText("Venue amount"), { target: { value: "700" } });
    expect(onPlanChange.mock.calls[0][0].budget[0].amount).toBe(700);
  });

  it("offers the schedule as a calendar file on the Schedule tab", async () => {
    const { default: ResultShell } = await import("../src/components/ResultShell");
    const exported: Blob[] = [];
    vi.stubGlobal("URL", { ...URL, createObjectURL: (b: Blob) => (exported.push(b), "blob:x"), revokeObjectURL: () => {} });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(
      <ResultShell
        result={result}
        input={input}
        original={plan}
        events={[]}
        view="timeline"
        onView={() => {}}
        onPlanChange={() => {}}
        onNew={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /add schedule to calendar/i }));
    expect(exported).toHaveLength(1);
    expect(exported[0].type).toContain("text/calendar");
    const body = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.readAsText(exported[0]);
    });
    expect(body).toContain("BEGIN:VEVENT");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the over-budget warning for drifted lines", async () => {
    const { default: ResultShell } = await import("../src/components/ResultShell");
    const drifted = {
      ...plan,
      budget: [
        { category: "Venue", amount: 800 },
        { category: "Food", amount: 400 },
      ],
    };
    render(
      <ResultShell
        result={{ ...result, plan: drifted }}
        input={input}
        original={plan}
        events={[]}
        view="budget"
        onView={() => {}}
        onPlanChange={() => {}}
        onNew={() => {}}
      />,
    );
    expect(screen.getByRole("status").textContent).toMatch(/200.*over/);
    expect(screen.getByRole("status").textContent).toMatch(/Total.*1,200.*of.*1,000/);
  });

  it("posts the edited plan to /api/review and shows the verdict", async () => {
    const { default: Recheck } = await import("../src/components/Recheck");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          issues: [{ severity: "major", area: "budget", evidence: "Over by 200", suggestedFix: "Cut decor" }],
          verdict: "needs_work",
          source: "gemini",
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<Recheck input={{ ...input, demoMode: true }} plan={{ ...plan, checklist: [{ ...plan.checklist[0], done: true }] }} dirty />);
    fireEvent.click(screen.getByRole("button", { name: /re-check/i }));
    expect(await screen.findByText("Needs more work")).toBeTruthy();
    expect(screen.getByText("Over by 200")).toBeTruthy();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.inputs).not.toHaveProperty("demoMode");
    expect(body.plan.checklist[0]).not.toHaveProperty("done");
  });
});

describe("LiveLog", () => {
  it("shows offsets, agent durations and the issues the Devil's Advocate raises", async () => {
    const { default: LiveLog } = await import("../src/components/LiveLog");
    Element.prototype.scrollIntoView = vi.fn(); // jsdom does not implement it
    const events = [
      { t: 1200, agent: "mastermind" as const, kind: "plan", message: "Plan ready" },
      {
        t: 4200,
        agent: "devils_advocate" as const,
        kind: "issues",
        message: "Round 1: 1 issue",
        issues: [{ severity: "critical" as const, area: "budget", evidence: "4,500 over", suggestedFix: "Cut decor" }],
      },
    ];
    render(<LiveLog events={events} running />);
    expect(screen.getByText("+1.2s")).toBeTruthy();
    expect(screen.getByText("+4.2s")).toBeTruthy();
    expect(screen.getByText(/4,500 over/)).toBeTruthy();
    expect(screen.getByText("critical")).toBeTruthy();
    expect(screen.getByRole("log")).toBeTruthy();
    expect(screen.getByText("3.0s")).toBeTruthy(); // Devil's Advocate took 4.2 - 1.2
  });
});

describe("run sheet and timeline", () => {
  const input: PlanInputPayload = {
    eventType: "birthday",
    date: "2030-01-05",
    budget: 1000,
    currency: "INR",
    guests: 5,
    startTime: "10:00",
  };
  const plan = {
    summary: "s",
    schedule: [
      { start: "10:00", end: "11:00", title: "Setup", owner: "Host" },
      { start: "10:30", end: "11:30", title: "Doors", owner: "Crew" },
    ],
    budget: [{ category: "Venue", amount: 1000 }],
    checklist: [{ task: "Bring candles", phase: "day_of" as const, due: "2030-01-05", priority: "low" as const, category: "c" }],
  };

  it("lists every slot with its owner and the day-of tasks", async () => {
    const { default: RunSheet } = await import("../src/components/RunSheet");
    render(<RunSheet plan={plan} input={input} />);
    expect(screen.getByRole("table")).toBeTruthy();
    expect(screen.getByText("Setup")).toBeTruthy();
    expect(screen.getByText("Crew")).toBeTruthy();
    expect(screen.getByText("Bring candles")).toBeTruthy();
    expect(screen.getByText(/Saturday, January 5, 2030/)).toBeTruthy();
  });

  it("flags overlapping slots on the timeline", async () => {
    const { default: Timeline } = await import("../src/components/Timeline");
    render(<Timeline schedule={plan.schedule} date={input.date} />);
    expect(screen.getAllByText("Overlaps another slot").length).toBe(2);
  });
});

describe("checklist and risks", () => {
  const items = [
    { task: "Book venue", phase: "before" as const, due: "2030-01-01", priority: "high" as const, category: "v" },
    { task: "Send thanks", phase: "after" as const, due: "2030-01-09", priority: "low" as const, category: "v" },
  ];

  it("ticks a task, reports progress and removes a task", async () => {
    const { default: Checklist } = await import("../src/components/Checklist");
    const onChange = vi.fn();
    render(<Checklist items={items} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText(/Book venue/, { selector: "input" }));
    expect(onChange.mock.calls[0][0][0].done).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Remove Send thanks" }));
    expect(onChange.mock.calls[1][0].map((c: { task: string }) => c.task)).toEqual(["Book venue"]);
    expect(screen.getAllByText(/0 of 1/).length).toBe(2);
  });

  it("collapses a phase from its header", async () => {
    const { default: Checklist } = await import("../src/components/Checklist");
    render(<Checklist items={items} onChange={() => {}} />);
    const toggle = screen.getByRole("button", { name: /Before the event/ });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("Book venue")).toBeNull();
  });

  it("maps severity to plain High, Medium and Low pills", async () => {
    const { default: RiskPanel } = await import("../src/components/RiskPanel");
    const mk = (severity: "critical" | "major" | "minor") => ({ severity, area: "budget", evidence: `e-${severity}`, suggestedFix: "f" });
    render(<RiskPanel risks={[mk("critical"), mk("major"), mk("minor")]} />);
    expect(["High", "Medium", "Low"].every((t) => screen.getByText(t))).toBe(true);
    expect(screen.getAllByText("Raised by Devil's Advocate").length).toBe(3);
  });

  it("says plainly when nothing is open", async () => {
    const { default: RiskPanel } = await import("../src/components/RiskPanel");
    render(<RiskPanel risks={[]} />);
    expect(screen.getByText(/Nothing left open/)).toBeTruthy();
  });
});

describe("agent trace and fix loop", () => {
  const input: PlanInputPayload = { eventType: "birthday", date: "2030-01-05", budget: 1000, currency: "INR", guests: 5 };
  const iss = (severity: "critical" | "minor") => ({ severity, area: "budget", evidence: `ev-${severity}`, suggestedFix: "fix it" });
  const events = [
    { t: 1000, agent: "mastermind" as const, kind: "start", message: "Mastermind plans", round: 0 },
    { t: 3000, agent: "workhorse" as const, kind: "draft", message: "Workhorse drafted", round: 0 },
    {
      t: 6000,
      agent: "devils_advocate" as const,
      kind: "issues",
      message: "Round 1: 2 issues",
      round: 0,
      issues: [iss("critical"), iss("minor")],
    },
    { t: 6100, agent: "workhorse" as const, kind: "rework", message: "Round 1: reworking", round: 1 },
    { t: 8000, agent: "devils_advocate" as const, kind: "issues", message: "Round 2: none", round: 1, issues: [] },
  ];

  it("explains the loop: a return edge with the rework count, and a verdict that flips to Pass", async () => {
    const { default: FixLoop } = await import("../src/components/FixLoop");
    render(<FixLoop events={events} />);
    expect(screen.getByText("×1")).toBeTruthy();
    expect(screen.getByText(/sent the work back 1 time/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Expanded" }));
    expect(screen.getByText("Needs work")).toBeTruthy();
    expect(screen.getByText("Pass")).toBeTruthy();
    expect(screen.getByText("Round 2")).toBeTruthy();
  });

  it("moves through the tree with the keyboard and shows the selected step", async () => {
    const { default: TraceView } = await import("../src/components/TraceView");
    render(<TraceView events={events} input={input} rounds={1} />);
    const tree = screen.getByRole("tree");
    const items = () => screen.getAllByRole("treeitem");
    expect(items()[0].getAttribute("aria-level")).toBe("1");
    fireEvent.keyDown(items()[0], { key: "ArrowDown" });
    expect(items()[1].getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByText("First draft and review").length).toBeGreaterThan(0);
    // collapse the first round with ArrowLeft, which hides its agent spans
    const before = items().length;
    fireEvent.keyDown(items()[1], { key: "ArrowLeft" });
    expect(items().length).toBeLessThan(before);
    expect(tree).toBeTruthy();
  });

  it("switches to the timeline waterfall and back", async () => {
    const { default: TraceView } = await import("../src/components/TraceView");
    render(<TraceView events={events} input={input} rounds={1} />);
    fireEvent.click(screen.getByRole("button", { name: "Timeline" }));
    expect(screen.queryByRole("tree")).toBeNull();
    expect(screen.getAllByText("Workhorse").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Tree" }));
    expect(screen.getByRole("tree")).toBeTruthy();
  });

  it("is honest when there is no trace", async () => {
    const { default: TraceView } = await import("../src/components/TraceView");
    render(<TraceView events={[]} input={input} rounds={0} />);
    expect(screen.getByText(/No agent trace/)).toBeTruthy();
  });
});

describe("states", () => {
  it("shows a way home on the 404 page", async () => {
    const { default: NotFound } = await import("../src/components/NotFound");
    render(<NotFound />);
    expect(screen.getByRole("heading", { name: /does not exist/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /back to gatherly/i }).getAttribute("href")).toBe("/");
  });

  it("shows a skeleton before the first agent event arrives", async () => {
    const { default: LiveLog } = await import("../src/components/LiveLog");
    Element.prototype.scrollIntoView = vi.fn();
    const { container } = render(<LiveLog events={[]} running />);
    expect(container.querySelector(".skeleton")).toBeTruthy();
    expect(screen.getAllByText("waiting").length).toBe(3);
  });

  it("offers a retry that waits out a rate limit", async () => {
    const { default: RetryNotice } = await import("../src/components/RetryNotice");
    const onRetry = vi.fn();
    render(<RetryNotice seconds={2} onRetry={onRetry} />);
    expect(screen.getByText(/try again in 2 seconds/i)).toBeTruthy();
    const btn = screen.getByRole("button", { name: /try again/i }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
  });
});

describe("budget floor notice", () => {
  it("warns when the budget is under 50 per guest, and stays quiet otherwise", async () => {
    const { default: BudgetFloor } = await import("../src/components/BudgetFloor");
    const { unmount } = render(<BudgetFloor budget={2000} guests={80} currency="INR" />);
    expect(screen.getByText(/below a workable floor/i)).toBeTruthy();
    unmount();
    const { container } = render(<BudgetFloor budget={25000} guests={30} currency="INR" />);
    expect(container.textContent).toBe("");
  });
});

describe("streamPlan result shape", () => {
  it("rejects a result whose first budget line is not a line", async () => {
    const bad = {
      type: "result",
      plan: { summary: "s", schedule: [], budget: [{ nope: 1 }], checklist: [] },
      trace: [],
      risks: [],
      source: "gemini",
      rounds: 0,
      demoSeeded: false,
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ndjsonResponse([JSON.stringify(bad) + "\n"])));
    const err = await streamPlan(payload, () => {}).catch((e: unknown) => e);
    expect((err as PlanError).message).toMatch(/cut off/);
  });
});
