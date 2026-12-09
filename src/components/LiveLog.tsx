import { useEffect, useRef, useState } from "react";
import type { TraceEvent } from "../lib/api";
import { agentSummary, AGENTS, secs } from "../lib/trace";

function Elapsed() {
  const start = useRef(performance.now());
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setMs(performance.now() - start.current), 500);
    return () => window.clearInterval(t);
  }, []);
  return (
    <span className="mono elapsed" aria-hidden="true">
      {secs(ms)}
    </span>
  );
}

export default function LiveLog({ events, running }: { events: TraceEvent[]; running: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const steps = agentSummary(events, running);

  // Bring the log into view when a run starts.
  useEffect(() => {
    box.current?.closest("section")?.scrollIntoView({ block: "start" });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [events.length]);

  return (
    <section className="card livelog" aria-labelledby="livelog-heading" aria-busy={running}>
      <div className="livelog-head">
        <h2 id="livelog-heading" className="h3">
          The agents at work
        </h2>
        {running && <Elapsed />}
      </div>

      <ol className="steps" aria-label="Agents">
        {steps.map(({ key, name, ms, state }) => {
          const Icon = AGENTS[key].icon;
          return (
            <li key={key} className={`step is-${state}`}>
              <span className="dot" aria-hidden="true" />
              <Icon size={16} strokeWidth={1.5} aria-hidden="true" />
              <span className="step-name">{name}</span>
              <span className="mono step-dur">
                {state === "pending" ? <span className="faint">waiting</span> : secs(ms)}
                <span className="sr-only">{state === "running" ? ", working" : state === "done" ? ", done" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <div ref={box} className="logbox" role="log" aria-label="Agent log" tabIndex={0}>
        {events.length === 0 && (
          <>
            <p className="mono faint">Starting the agents...</p>
            <div className="skeleton" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </>
        )}
        {events.map((e, i) => {
          const isLast = i === events.length - 1;
          const failed = e.kind === "error";
          const state = failed ? "failed" : isLast && running ? "running" : "done";
          const who = AGENTS[e.agent]?.name ?? e.agent;
          const named = e.message.startsWith(who);
          return (
            <div key={i} className="logline">
              <span className="mono faint logt">+{secs(e.t)}</span>
              <span className={`dot is-${state}`} aria-hidden="true" />
              <p className="logmsg mono">
                {named ? (
                  <>
                    <span className="logwho">{who}</span>
                    {e.message.slice(who.length)}
                  </>
                ) : (
                  <>
                    <span className="logwho">{who} </span>
                    {e.message}
                  </>
                )}
                {e.issues?.map((x, j) => (
                  <span key={j} className="logissue">
                    <strong className={`sev-${x.severity}`}>{x.severity}</strong> {x.area}: {x.evidence}
                  </span>
                ))}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
