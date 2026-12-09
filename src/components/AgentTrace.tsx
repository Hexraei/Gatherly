import { AlertOctagon, AlertTriangle, ClipboardList, Hammer, Info, Scale, Undo2, type LucideIcon } from "lucide-react";
import type { Issue, TraceEvent } from "../lib/api";
import LoopSummary from "./LoopSummary";

type AgentKey = "mastermind" | "workhorse" | "devils_advocate";

const AGENTS: { key: AgentKey; name: string; role: string; Icon: LucideIcon }[] = [
  { key: "mastermind", name: "Mastermind", role: "Breaks the event into steps", Icon: ClipboardList },
  { key: "workhorse", name: "Workhorse", role: "Drafts and fixes each step", Icon: Hammer },
  { key: "devils_advocate", name: "Devil's Advocate", role: "Hunts for what is wrong", Icon: Scale },
];

const SEVERITY: Record<Issue["severity"], { label: string; Icon: LucideIcon }> = {
  critical: { label: "Critical", Icon: AlertOctagon },
  major: { label: "Major", Icon: AlertTriangle },
  minor: { label: "Minor", Icon: Info },
};

function agentMeta(agent: string) {
  return AGENTS.find((a) => a.key === agent);
}

function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function traceStats(events: TraceEvent[]) {
  const caught = events.filter((e) => e.kind === "issues").reduce((n, e) => n + (e.issues?.length ?? 0), 0);
  const rounds = events.filter((e) => e.kind === "rework").length;
  return { caught, rounds };
}

function IssueCard({ issue }: { issue: Issue }) {
  const { label, Icon } = SEVERITY[issue.severity] ?? SEVERITY.minor;
  return (
    <li className={`flag flag-${issue.severity}`}>
      <p className="flag-head">
        <Icon size={16} aria-hidden="true" />
        <strong>{label}</strong>
        <span className="flag-area">{issue.area}</span>
      </p>
      <p className="flag-evidence">{issue.evidence}</p>
      <p className="flag-fix">
        <span>Suggested fix</span> {issue.suggestedFix}
      </p>
    </li>
  );
}

function TraceRow({ e }: { e: TraceEvent }) {
  const meta = agentMeta(e.agent);
  const Icon = e.kind === "rework" ? Undo2 : (meta?.Icon ?? Info);
  const hasIssues = !!e.issues?.length;
  const hasFindings = !!e.findings?.length;
  return (
    <li className={`trace-row agent-${e.agent} kind-${e.kind}`}>
      <span className="trace-icon" aria-hidden="true">
        <Icon size={16} />
      </span>
      <div className="trace-main">
        <p className="trace-line">
          <strong className="trace-who">{meta?.name ?? "System"}</strong>
          {e.kind === "seeded_errors" && <span className="tag">Demo mistakes seeded</span>}
          {e.kind === "rework" && <span className="tag">Sent back for fixes</span>}
          {e.kind === "fallback" && <span className="tag">Offline planner</span>}
          <time className="trace-time">{seconds(e.t)}</time>
        </p>
        <p className="trace-msg">{e.message}</p>
        {hasFindings && (
          <ul className="finding-list" aria-label="Automatic checks">
            {e.findings!.map((f, i) => (
              <li key={i}>
                <span className="finding-code">{f.code}</span> {f.message}
              </li>
            ))}
          </ul>
        )}
        {hasIssues && (
          <ul className="flag-list" aria-label={`${e.issues!.length} issues raised`}>
            {e.issues!.map((iss, i) => (
              <IssueCard key={i} issue={iss} />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export default function AgentTrace({ events, running }: { events: TraceEvent[]; running: boolean }) {
  if (events.length === 0 && !running) {
    return <p className="muted">No agent trace for this plan. Plans opened from a share link do not carry one.</p>;
  }
  const last = events[events.length - 1];
  const active = running ? last?.agent : undefined;
  const { caught, rounds } = traceStats(events);

  // Group by round so the review and fix loop reads as stages.
  const groups: { round: number; items: TraceEvent[] }[] = [];
  for (const e of events) {
    const round = e.round ?? 0;
    const g = groups[groups.length - 1];
    if (g && g.round === round) g.items.push(e);
    else groups.push({ round, items: [e] });
  }

  return (
    <div className="trace">
      <ul className="roster" aria-label="The three agents">
        {AGENTS.map(({ key, name, role, Icon }) => {
          const working = active === key;
          const flagged = key === "devils_advocate" && caught > 0;
          return (
            <li key={key} className={`roster-card agent-${key}${working ? " is-working" : ""}`}>
              <Icon size={20} aria-hidden="true" />
              <div>
                <p className="roster-name">{name}</p>
                <p className="roster-role">{role}</p>
              </div>
              <p className="roster-status">
                {working ? "Working" : flagged ? `${caught} flagged` : running ? "Waiting" : "Done"}
              </p>
            </li>
          );
        })}
      </ul>

      <LoopSummary events={events} running={running} />

      {/* One short announcement per event instead of re-reading the whole log. */}
      <p className="sr-only" role="status" aria-live="polite">
        {last ? `${agentMeta(last.agent)?.name ?? "System"}: ${last.message}` : ""}
      </p>

      {events.length === 0 && running && <p className="trace-empty">Starting the agents...</p>}

      {groups.map((g, gi) => (
        <section key={gi} className="trace-group" aria-label={g.round === 0 ? "First draft" : `Fix round ${g.round}`}>
          <h3 className="trace-group-title">{g.round === 0 ? "First draft and review" : `Fix round ${g.round}`}</h3>
          <ol className="trace-log">
            {g.items.map((e, i) => (
              <TraceRow key={i} e={e} />
            ))}
          </ol>
        </section>
      ))}

      {!running && events.length > 0 && (
        <p className="trace-summary">
          {caught === 0
            ? "The Devil's Advocate found nothing to send back."
            : `The Devil's Advocate raised ${caught} issue${caught === 1 ? "" : "s"}; the Workhorse reworked the plan ${rounds} time${rounds === 1 ? "" : "s"}.`}
        </p>
      )}
    </div>
  );
}
