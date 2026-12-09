import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardList, Hammer, Scale } from "lucide-react";
import { PlanError, streamPlan, type Plan, type PlanInputPayload, type PlanResult, type TraceEvent } from "./lib/api";
import PlannerForm from "./components/PlannerForm";
import AgentTrace from "./components/AgentTrace";
import PlanView from "./components/PlanView";
import ResultTabs from "./components/ResultTabs";
import RiskPanel from "./components/RiskPanel";
import RetryNotice from "./components/RetryNotice";
import { fromHash } from "./lib/share";

type Status = "idle" | "running" | "done" | "error";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function App() {
  const [status, setStatus] = useState<Status>("idle");
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [input, setInput] = useState<PlanInputPayload | null>(null);
  const [original, setOriginal] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState<number | undefined>();
  const queue = useRef<TraceEvent[]>([]);
  const pending = useRef<PlanResult | null>(null);
  const timer = useRef<number>();
  const resultRef = useRef<HTMLDivElement>(null);
  const [shared, setShared] = useState(false);

  // Open a plan straight from a share link.
  useEffect(() => {
    void fromHash(window.location.hash).then((s) => {
      if (!s) return;
      setInput(s.input);
      setOriginal(s.plan);
      setResult({ plan: s.plan, trace: [], risks: s.risks, source: s.source, rounds: s.rounds, demoSeeded: false });
      setShared(true);
      setStatus("done");
    });
  }, []);

  // The server can flush the whole stream at once. Release events one at a time
  // so the agents' back-and-forth is readable, and show the plan only when the trace has played out.
  const drain = useCallback(() => {
    const next = queue.current.shift();
    if (next) setEvents((prev) => [...prev, next]);
    if (queue.current.length === 0 && pending.current) {
      setResult(pending.current);
      setOriginal(pending.current.plan);
      pending.current = null;
      setStatus("done");
      window.clearInterval(timer.current);
      timer.current = undefined;
    }
  }, []);

  const startTimer = useCallback(() => {
    if (timer.current === undefined) {
      timer.current = window.setInterval(drain, queue.current.length > 12 ? 160 : 420);
    }
  }, [drain]);

  useEffect(() => () => window.clearInterval(timer.current), []);

  useEffect(() => {
    if (status === "done") resultRef.current?.querySelector<HTMLElement>("#summary-heading")?.focus();
  }, [status]);

  const run = useCallback(
    async (payload: PlanInputPayload) => {
      window.clearInterval(timer.current);
      timer.current = undefined;
      queue.current = [];
      pending.current = null;
      setShared(false);
      setStatus("running");
      setEvents([]);
      setResult(null);
      setError("");
      setRetryAfter(undefined);
      setInput(payload);
      const instant = reducedMotion();
      try {
        const res = await streamPlan(payload, (e) => {
          if (instant) setEvents((prev) => [...prev, e]);
          else {
            queue.current.push(e);
            startTimer();
          }
        });
        if (instant || queue.current.length === 0) {
          setResult(res);
          setOriginal(res.plan);
          setStatus("done");
        } else pending.current = res;
      } catch (err) {
        window.clearInterval(timer.current);
        timer.current = undefined;
        queue.current = [];
        setError(err instanceof Error ? err.message : "Something went wrong.");
        setRetryAfter(err instanceof PlanError ? err.retryAfterSeconds : undefined);
        setStatus("error");
      }
    },
    [startTimer],
  );

  return (
    <>
      <a className="skip" href="#workroom">
        Skip to results
      </a>
      <header className="masthead">
        <div className="wrap masthead-in">
          <p className="wordmark">Gatherly</p>
          <p className="masthead-note">An event plan that has already been argued with.</p>
        </div>
      </header>

      <div className="wrap layout">
        <aside className="side" aria-labelledby="form-heading">
          <h1 id="form-heading">Plan an event</h1>
          <p className="muted">Three agents draft it, attack it and fix it before you see it.</p>
          <PlannerForm disabled={status === "running"} onSubmit={run} />
        </aside>

        <main id="workroom" className="work" tabIndex={-1}>
          {status === "idle" && <Intro />}

          {status === "running" && (
            <section className="panel" aria-labelledby="trace-heading" aria-busy="true">
              <div className="panel-head">
                <h2 id="trace-heading">The agents at work</h2>
                <p className="live-dot">Live <Elapsed /></p>
              </div>
              <AgentTrace events={events} running />
              {events.length === 0 && <div className="skeleton" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>}
            </section>
          )}

          {status === "error" && (
            <section className="panel error-panel" role="alert">
              <h2>The plan did not finish</h2>
              <p>{error}</p>
              {input && <RetryNotice seconds={retryAfter} onRetry={() => run(input)} />}
            </section>
          )}

          {shared && status === "done" && (
            <p className="notice-line" role="status">
              You are viewing a shared plan. The agent trace is not included in share links, and your edits stay in this browser.
            </p>
          )}

          <div ref={resultRef}>
            {result && input && (
              <ResultTabs
                label="Plan results"
                tabs={[
                  {
                    id: "plan",
                    label: "Plan",
                    panel: (
                      <PlanView
                        result={result}
                        input={input}
                        original={original ?? result.plan}
                        onPlanChange={(plan) => setResult((r) => (r ? { ...r, plan } : r))}
                      />
                    ),
                  },
                  {
                    id: "trace",
                    label: "Agent trace",
                    panel: (
                      <section className="panel" aria-labelledby="trace-heading">
                        <h2 id="trace-heading">What the agents did</h2>
                        <AgentTrace events={events} running={false} />
                      </section>
                    ),
                  },
                  {
                    id: "risks",
                    label: result.risks.length ? `Risks (${result.risks.length})` : "Risks",
                    panel: <RiskPanel risks={result.risks} />,
                  },
                ]}
              />
            )}
          </div>
        </main>
      </div>

      <footer className="wrap foot">
        <p>Plans are suggestions generated by AI. Confirm prices, permits and bookings yourself.</p>
      </footer>
    </>
  );
}

function Elapsed() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setS((n) => n + 1), 1000);
    return () => window.clearInterval(t);
  }, []);
  return <span className="elapsed">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span>;
}

function Intro() {
  const roles = [
    { Icon: ClipboardList, name: "Mastermind", text: "Splits your event into steps and names the risks specific to it." },
    { Icon: Hammer, name: "Workhorse", text: "Drafts the schedule, the budget split and the checklist for each step." },
    { Icon: Scale, name: "Devil's Advocate", text: "Checks for overspend, clashing times and forgotten items, then sends the work back." },
  ];
  return (
    <section className="intro" aria-labelledby="intro-heading">
      <h2 id="intro-heading">How a plan gets made</h2>
      <ol className="intro-list">
        {roles.map(({ Icon, name, text }) => (
          <li key={name}>
            <Icon size={22} aria-hidden="true" />
            <div>
              <h3>{name}</h3>
              <p>{text}</p>
            </div>
          </li>
        ))}
      </ol>
      <p className="muted">
        Fill in the form and press Plan my event. Turn on demo mode to see the Devil&apos;s Advocate catch deliberate
        mistakes.
      </p>
    </section>
  );
}
