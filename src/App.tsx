import { useCallback, useRef, useState } from "react";
import { streamPlan, type PlanInputPayload, type PlanResult, type TraceEvent } from "./lib/api";
import PlannerForm from "./components/PlannerForm";
import AgentTrace from "./components/AgentTrace";
import PlanView from "./components/PlanView";
import RiskPanel from "./components/RiskPanel";

type Status = "idle" | "running" | "done" | "error";

export default function App() {
  const [status, setStatus] = useState<Status>("idle");
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [input, setInput] = useState<PlanInputPayload | null>(null);
  const [error, setError] = useState<string>("");
  const liveRef = useRef<HTMLDivElement>(null);

  const run = useCallback(async (payload: PlanInputPayload) => {
    setStatus("running");
    setEvents([]);
    setResult(null);
    setError("");
    setInput(payload);
    try {
      const res = await streamPlan(payload, (e) => {
        setEvents((prev) => [...prev, e]);
      });
      setResult(res);
      setStatus("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setStatus("error");
    }
  }, []);

  return (
    <div className="page">
      <header className="site-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">G3</span>
          <div>
            <h1>Gatherly</h1>
            <p className="tagline">Three AI agents plan your event. One plans, one builds, one attacks the plan until it holds.</p>
          </div>
        </div>
      </header>

      <main>
        <section className="card" aria-labelledby="form-heading">
          <h2 id="form-heading">Tell us about your event</h2>
          <PlannerForm disabled={status === "running"} onSubmit={run} />
        </section>

        {status !== "idle" && (
          <section className="card" aria-labelledby="trace-heading">
            <h2 id="trace-heading">Agent trace</h2>
            <div ref={liveRef} aria-live="polite" aria-busy={status === "running"}>
              <AgentTrace events={events} running={status === "running"} />
            </div>
          </section>
        )}

        {status === "error" && (
          <section className="card error-card" role="alert">
            <h2>Something went wrong</h2>
            <p>{error}</p>
            {input && (
              <button className="btn" onClick={() => run(input)}>Try again</button>
            )}
          </section>
        )}

        {result && input && (
          <>
            {result.source === "offline_fallback" && (
              <section className="card notice-card" role="status">
                <p>The AI model was unavailable, so this plan was built by the deterministic offline planner. Review the details before booking vendors.</p>
              </section>
            )}
            {result.risks.length > 0 && <RiskPanel risks={result.risks} />}
            <PlanView plan={result.plan} input={input} risks={result.risks} rounds={result.rounds} />
          </>
        )}
      </main>

      <footer className="site-footer">
        <p>
          Built for PromptWars x Syntax Squad. Mastermind splits the work, Workhorse drafts,
          Devil&apos;s Advocate catches overspend, clashes and forgotten items.
        </p>
      </footer>
    </div>
  );
}
