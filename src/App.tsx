import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { usePersistedFlag } from "./hooks/usePersistedFlag";
import { usePlanRun } from "./hooks/usePlanRun";
import { useSharedPlan } from "./hooks/useSharedPlan";
import { useShortcuts } from "./hooks/useShortcuts";
import { useTimeout } from "./hooks/useTimeout";
import type { Plan, PlanInputPayload, PlanResult } from "./lib/api";
import { buildExample } from "./lib/examples";
import { loadSaved, newId, removeSaved, upsertSaved, type SavedPlan } from "./lib/saved";
import { encodeShare, HASH_KEY } from "./lib/share";
import { useTheme } from "./lib/theme";
import LiveLog from "./components/LiveLog";
import NotFound from "./components/NotFound";
import Hero from "./components/Hero";
import PlannerForm from "./components/PlannerForm";
import ResultShell, { VIEWS, type ViewId } from "./components/ResultShell";
import RetryNotice from "./components/RetryNotice";
import SavedPlans, { planTitle } from "./components/SavedPlans";
import ShortcutHelp from "./components/ShortcutHelp";
import Toasts, { useToasts } from "./components/Toasts";
import TopBar from "./components/TopBar";

/** The plan on screen: the user's edits live in `result.plan`, `original` is what the agents produced. */
interface Current {
  result: PlanResult;
  original: Plan;
  shared: boolean;
  /** A stored example: opens instantly with no model call, and is not saved. */
  example?: boolean;
}

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const { toasts, push } = useToasts();
  const [input, setInput] = useState<PlanInputPayload | null>(null);
  const [current, setCurrent] = useState<Current | null>(null);
  const [screen, setScreen] = useState<"form" | "result">("form");
  const [view, setView] = useState<ViewId>("plan");
  const [saved, setSaved] = useState<SavedPlan[]>(loadSaved);
  const [savedOpen, setSavedOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [shortcutsOn, setShortcutsOn] = usePersistedFlag("gatherly-shortcuts", true);
  const planId = useRef(newId());

  const show = useCallback((next: Current, nextInput: PlanInputPayload) => {
    setInput(nextInput);
    setCurrent(next);
    setScreen("result");
    setView("plan");
  }, []);

  const onDone = useCallback(
    (result: PlanResult, payload: PlanInputPayload) => {
      show({ result, original: result.plan, shared: false }, payload);
      setSaved(upsertSaved({ id: planId.current, savedAt: Date.now(), input: payload, result }));
      push("Plan saved in this browser");
    },
    [show, push],
  );
  const { status, events, error, retryAfter, run: runPlan, settle } = usePlanRun(onDone);
  const later = useTimeout();
  const [unknownPath] = useState(() => !["/", "/index.html"].includes(window.location.pathname));

  const run = useCallback(
    (payload: PlanInputPayload) => {
      planId.current = newId();
      setInput(payload);
      setCurrent(null);
      void runPlan(payload);
    },
    [runPlan],
  );

  const openShared = useCallback(
    (
      s: { input: PlanInputPayload; plan: Plan; risks: PlanResult["risks"]; source: PlanResult["source"]; rounds: number },
      print: boolean,
    ) => {
      settle();
      show(
        {
          result: { plan: s.plan, trace: [], risks: s.risks, source: s.source, rounds: s.rounds, demoSeeded: false },
          original: s.plan,
          shared: true,
        },
        s.input,
      );
      // ?print=1 opens the run sheet and goes straight to the print dialog.
      if (print) {
        setView("runsheet");
        later(() => window.print(), 600);
      }
    },
    [settle, show, later],
  );
  useSharedPlan(openShared);

  const openSaved = useCallback(
    (p: SavedPlan) => {
      planId.current = p.id;
      settle();
      show({ result: p.result, original: p.result.plan, shared: false }, p.input);
      setSavedOpen(false);
    },
    [settle, show],
  );

  const openExample = useCallback(
    (id: string) => {
      const ex = buildExample(id);
      if (!ex) return;
      settle();
      planId.current = newId();
      show({ result: ex.result, original: ex.result.plan, shared: false, example: true }, ex.input);
    },
    [settle, show],
  );

  const changePlan = useCallback(
    (plan: Plan) => {
      setCurrent((c) => {
        if (!c) return c;
        const result = { ...c.result, plan };
        if (!c.shared && !c.example && input) setSaved(upsertSaved({ id: planId.current, savedAt: Date.now(), input, result }));
        return { ...c, result };
      });
    },
    [input],
  );

  const copyShare = useCallback(async () => {
    if (!current || !input) return;
    const { result } = current;
    try {
      const token = await encodeShare({ input, plan: result.plan, risks: result.risks, source: result.source, rounds: result.rounds });
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}${HASH_KEY}${token}`);
      push("Share link copied");
    } catch {
      push("Could not copy the link");
    }
  }, [current, input, push]);

  useShortcuts({
    enabled: shortcutsOn,
    inResult: screen === "result",
    views: VIEWS.length,
    canShare: !!current,
    onView: useCallback((i: number) => setView(VIEWS[i].id), []),
    onShare: useCallback(() => void copyShare(), [copyShare]),
    onHelp: useCallback(() => setHelpOpen((v) => !v), []),
  });

  const result = current?.result;
  const showResult = screen === "result" && result && input;

  // Each screen gets its own title, so a screen reader announces where the user is.
  useEffect(() => {
    const viewLabel = view === "runsheet" ? "Run sheet" : (VIEWS.find((v) => v.id === view)?.label ?? "");
    document.title = unknownPath
      ? "Page not found - Gatherly"
      : showResult && input
        ? `${viewLabel} - ${planTitle(input)} - Gatherly`
        : "Gatherly - AI Event Planner";
  }, [unknownPath, showResult, input, view]);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <TopBar
        theme={theme}
        onTheme={toggleTheme}
        savedCount={saved.length}
        savedOpen={savedOpen}
        onSaved={() => setSavedOpen((v) => !v)}
        canShare={!!current}
        onShare={() => void copyShare()}
        onHome={() => setScreen("form")}
        onHelp={() => setHelpOpen((v) => !v)}
      />
      {savedOpen && (
        <SavedPlans
          plans={saved}
          onOpen={openSaved}
          onRemove={(id) => setSaved(removeSaved(id))}
          onClose={() => setSavedOpen(false)}
          onNew={() => {
            setSavedOpen(false);
            setScreen("form");
          }}
        />
      )}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} enabled={shortcutsOn} onToggle={setShortcutsOn} />}

      <main id="main" className="wrap page">
        {unknownPath ? (
          <NotFound />
        ) : (
          <>
            {current?.shared && showResult && (
              <p className="banner warn" role="status">
                You are viewing a shared plan. The agent trace is not included in share links, and your edits stay in this browser.
              </p>
            )}

            {current?.example && showResult && (
              <p className="banner" role="status">
                This is a stored example plan. No model was called, so it opened instantly. Generate your own plan from the form.
              </p>
            )}

            {showResult && (
              <ResultShell
                result={result}
                input={input}
                original={current.original}
                events={result.trace}
                view={view}
                onView={setView}
                onPlanChange={changePlan}
                onNew={() => setScreen("form")}
              />
            )}

            <div hidden={!!showResult} className="home">
              <Hero onExample={openExample} />
              <PlannerForm disabled={status === "running"} onSubmit={run} />
              <section className="work" aria-label="Progress">
                {status === "running" && <LiveLog events={events} running />}
                {status === "error" && (
                  <div className="card error-panel" role="alert">
                    <h2 className="h3">
                      <AlertCircle size={16} strokeWidth={1.5} aria-hidden="true" /> The plan did not finish
                    </h2>
                    <p>{error}</p>
                    {input && <RetryNotice seconds={retryAfter} onRetry={() => run(input)} />}
                  </div>
                )}
                {status === "done" && result && (
                  <div className="card">
                    <p>Your plan is ready.</p>
                    <button className="btn primary" onClick={() => setScreen("result")}>
                      Open plan
                    </button>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </main>
      <Toasts toasts={toasts} />
    </>
  );
}
