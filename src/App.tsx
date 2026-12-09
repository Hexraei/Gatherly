import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { PlanError, streamPlan, type Plan, type PlanInputPayload, type PlanResult, type TraceEvent } from "./lib/api";
import { loadSaved, newId, removeSaved, upsertSaved, type SavedPlan } from "./lib/saved";
import { encodeShare, fromHash, HASH_KEY } from "./lib/share";
import { useTheme } from "./lib/theme";
import LiveLog from "./components/LiveLog";
import NotFound from "./components/NotFound";
import Hero from "./components/Hero";
import PlannerForm from "./components/PlannerForm";
import ResultShell, { VIEWS, type ViewId } from "./components/ResultShell";
import RetryNotice from "./components/RetryNotice";
import SavedPlans from "./components/SavedPlans";
import ShortcutHelp from "./components/ShortcutHelp";
import Toasts, { useToasts } from "./components/Toasts";
import TopBar from "./components/TopBar";

type Status = "idle" | "running" | "done" | "error";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const { toasts, push } = useToasts();
  const [status, setStatus] = useState<Status>("idle");
  const [events, setEvents] = useState<TraceEvent[]>([]);
  const [result, setResult] = useState<PlanResult | null>(null);
  const [input, setInput] = useState<PlanInputPayload | null>(null);
  const [original, setOriginal] = useState<Plan | null>(null);
  const [error, setError] = useState("");
  const [retryAfter, setRetryAfter] = useState<number | undefined>();
  const [screen, setScreen] = useState<"form" | "result">("form");
  const [view, setView] = useState<ViewId>("plan");
  const [saved, setSaved] = useState<SavedPlan[]>(loadSaved);
  const [savedOpen, setSavedOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [shared, setShared] = useState(false);
  const planId = useRef(newId());
  const queue = useRef<TraceEvent[]>([]);
  const pending = useRef<PlanResult | null>(null);
  const timer = useRef<number>();
  const gPressed = useRef(false);

  const finish = useCallback(
    (res: PlanResult, payload: PlanInputPayload) => {
      setResult(res);
      setOriginal(res.plan);
      setStatus("done");
      setScreen("result");
      setView("plan");
      setSaved(upsertSaved({ id: planId.current, savedAt: Date.now(), input: payload, result: res }));
      push("Plan saved in this browser");
    },
    [push],
  );

  // The server can flush the whole stream at once. Release events one at a time so the agents'
  // back-and-forth is readable, and show the plan only when the trace has played out.
  const drain = useCallback(() => {
    const next = queue.current.shift();
    if (next) setEvents((prev) => [...prev, next]);
    if (queue.current.length === 0 && pending.current) {
      const { res, payload } = { res: pending.current, payload: pendingInput.current as PlanInputPayload };
      pending.current = null;
      window.clearInterval(timer.current);
      timer.current = undefined;
      finish(res, payload);
    }
  }, [finish]);
  const pendingInput = useRef<PlanInputPayload | null>(null);

  const startTimer = useCallback(() => {
    if (timer.current === undefined) timer.current = window.setInterval(drain, queue.current.length > 12 ? 160 : 420);
  }, [drain]);

  useEffect(() => () => window.clearInterval(timer.current), []);

  const run = useCallback(
    async (payload: PlanInputPayload) => {
      window.clearInterval(timer.current);
      timer.current = undefined;
      queue.current = [];
      pending.current = null;
      pendingInput.current = payload;
      planId.current = newId();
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
        if (instant || queue.current.length === 0) finish(res, payload);
        else pending.current = res;
      } catch (err) {
        window.clearInterval(timer.current);
        timer.current = undefined;
        queue.current = [];
        setError(err instanceof Error ? err.message : "Something went wrong.");
        setRetryAfter(err instanceof PlanError ? err.retryAfterSeconds : undefined);
        setStatus("error");
      }
    },
    [startTimer, finish],
  );

  // Open a plan straight from a share link.
  useEffect(() => {
    void fromHash(window.location.hash).then((s) => {
      if (!s) return;
      setInput(s.input);
      setOriginal(s.plan);
      setResult({ plan: s.plan, trace: [], risks: s.risks, source: s.source, rounds: s.rounds, demoSeeded: false });
      setEvents([]);
      setShared(true);
      setStatus("done");
      setScreen("result");
      // ?print=1 opens the run sheet and goes straight to the print dialog.
      if (new URLSearchParams(window.location.search).get("print") === "1") {
        setView("runsheet");
        window.setTimeout(() => window.print(), 600);
      }
    });
  }, []);

  const changePlan = useCallback(
    (plan: Plan) => {
      setResult((r) => {
        if (!r) return r;
        const next = { ...r, plan };
        if (!shared && input) setSaved(upsertSaved({ id: planId.current, savedAt: Date.now(), input, result: next }));
        return next;
      });
    },
    [input, shared],
  );

  const copyShare = useCallback(async () => {
    if (!result || !input) return;
    try {
      const token = await encodeShare({ input, plan: result.plan, risks: result.risks, source: result.source, rounds: result.rounds });
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}${HASH_KEY}${token}`);
      push("Share link copied");
    } catch {
      push("Could not copy the link");
    }
  }, [result, input, push]);

  const openSaved = useCallback((p: SavedPlan) => {
    planId.current = p.id;
    setInput(p.input);
    setOriginal(p.result.plan);
    setResult(p.result);
    setEvents(p.result.trace);
    setShared(false);
    setStatus("done");
    setScreen("result");
    setView("plan");
    setSavedOpen(false);
  }, []);

  // Keyboard: 1 to 6 switch views, g then s shares, ? lists shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "?") return setHelpOpen((v) => !v);
      if (screen === "result" && /^[1-6]$/.test(e.key)) return setView(VIEWS[Number(e.key) - 1].id);
      if (e.key === "g") {
        gPressed.current = true;
        window.setTimeout(() => (gPressed.current = false), 1200);
      } else if (e.key === "s" && gPressed.current && result) {
        gPressed.current = false;
        void copyShare();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [screen, result, copyShare]);

  const showResult = screen === "result" && result && input;
  const unknownPath = !["/", "/index.html"].includes(window.location.pathname);

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <TopBar
        theme={theme}
        onTheme={toggleTheme}
        savedCount={saved.length}
        savedOpen={savedOpen}
        onSaved={() => setSavedOpen((v) => !v)}
        canShare={!!result}
        onShare={() => void copyShare()}
        onHome={() => setScreen("form")}
      />
      {savedOpen && (
        <SavedPlans
          plans={saved}
          onOpen={openSaved}
          onRemove={(id) => setSaved(removeSaved(id))}
          onClose={() => setSavedOpen(false)}
          onNew={() => { setSavedOpen(false); setScreen("form"); }}
        />
      )}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} />}

      <main id="main" className="wrap page">
        {unknownPath ? <NotFound /> : <>
        {shared && showResult && (
          <p className="banner warn" role="status">
            You are viewing a shared plan. The agent trace is not included in share links, and your edits stay in this browser.
          </p>
        )}

        {showResult && (
          <ResultShell
            result={result}
            input={input}
            original={original ?? result.plan}
            events={events}
            view={view}
            onView={setView}
            onPlanChange={changePlan}
            onNew={() => setScreen("form")}
          />
        )}

        <div hidden={!!showResult} className="home">
          <Hero />
          <PlannerForm disabled={status === "running"} onSubmit={run} />
          <section className="work" aria-label="Progress">
            {status === "running" && <LiveLog events={events} running />}
            {status === "error" && (
              <div className="card error-panel" role="alert">
                <h2 className="h3"><AlertCircle size={16} strokeWidth={1.5} aria-hidden="true" /> The plan did not finish</h2>
                <p>{error}</p>
                {input && <RetryNotice seconds={retryAfter} onRetry={() => run(input)} />}
              </div>
            )}
            {status === "done" && result && (
              <div className="card">
                <p>Your plan is ready.</p>
                <button className="btn primary" onClick={() => setScreen("result")}>Open plan</button>
              </div>
            )}
          </section>
        </div>
        </>}
      </main>
      <Toasts toasts={toasts} />
    </>
  );
}
