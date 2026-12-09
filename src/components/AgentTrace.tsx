import type { TraceEvent } from "../lib/api";

const AGENT_LABEL: Record<string, string> = {
  mastermind: "Mastermind",
  workhorse: "Workhorse",
  devils_advocate: "Devil's Advocate",
  system: "System",
};

const AGENT_CLASS: Record<string, string> = {
  mastermind: "agent-m",
  workhorse: "agent-w",
  devils_advocate: "agent-d",
  system: "agent-s",
};

export default function AgentTrace({ events, running }: { events: TraceEvent[]; running: boolean }) {
  if (events.length === 0 && running) return <p className="trace-empty">Waking the agents...</p>;
  return (
    <ol className="trace">
      {events.map((e, i) => (
        <li key={i} className={`trace-item ${AGENT_CLASS[e.agent] ?? ""}`}>
          <span className="trace-agent">{AGENT_LABEL[e.agent] ?? e.agent}</span>
          <span className="trace-msg">
            {e.message}
            {e.issues && e.issues.length > 0 && (
              <ul className="issue-list">
                {e.issues.map((iss, j) => (
                  <li key={j} className={`sev-${iss.severity}`}>
                    <strong>[{iss.severity}]</strong> {iss.evidence} <em>Fix: {iss.suggestedFix}</em>
                  </li>
                ))}
              </ul>
            )}
          </span>
        </li>
      ))}
      {running && <li className="trace-item trace-pending" aria-hidden="true"><span className="trace-agent">...</span></li>}
    </ol>
  );
}
