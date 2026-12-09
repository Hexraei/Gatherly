import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Bot, ChevronDown, ChevronRight, Copy, Info } from "lucide-react";
import { useTimeout } from "../hooks/useTimeout";
import type { PlanInputPayload, TraceEvent } from "../lib/api";
import { AGENTS, buildTree, visibleRows, secs, type TNode } from "../lib/trace";
import FixLoop from "./FixLoop";
import RiskCard from "./RiskCard";

function allNodes(n: TNode): TNode[] {
  return [n, ...n.children.flatMap(allNodes)];
}

/** What went into and came out of a node, using only data the stream carries. */
function io(node: TNode, tree: TNode, input: PlanInputPayload) {
  const events = allNodes(node).flatMap((n) => (n.event ? [n.event] : []));
  const round = node.round ?? 0;
  const prevReview = tree.children
    .flatMap(allNodes)
    .flatMap((n) => (n.event?.kind === "issues" && (n.event.round ?? 0) === round - 1 ? [n.event] : []))[0];
  const validation = events.find((e) => e.kind === "validation");
  let inp: unknown;
  if (node.type === "run") inp = input;
  else if (node.agent === "mastermind") inp = input;
  else if (node.agent === "workhorse" && prevReview) inp = { issuesFromReview: prevReview.issues };
  else if (node.agent === "devils_advocate" && validation) inp = { automaticChecks: validation.findings };
  const out =
    node.type === "event"
      ? node.event
      : events.map((e) => ({
          kind: e.kind,
          message: e.message,
          ...(e.issues?.length ? { issues: e.issues } : {}),
          ...(e.findings?.length ? { findings: e.findings } : {}),
        }));
  return { input: inp, output: out };
}

function CodeBox({ title, value }: { title: string; value: unknown }) {
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState(false);
  const later = useTimeout();
  const text = JSON.stringify(value, null, 2);
  return (
    <div className="codebox">
      <div className="codebox-head">
        <button type="button" className="phase-toggle small-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? (
            <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <ChevronRight size={16} strokeWidth={1.5} aria-hidden="true" />
          )}{" "}
          {title}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Copy ${title.toLowerCase()}`}
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => {
                setCopied(true);
                later(() => setCopied(false), 1500);
              },
              () => undefined,
            )
          }
        >
          <Copy size={16} strokeWidth={1.5} aria-hidden="true" />
        </button>
        {copied && (
          <span className="small muted" role="status">
            Copied
          </span>
        )}
      </div>
      {open && (
        <pre className="code mono" tabIndex={0} role="region" aria-label={`${title} as JSON`}>
          {text}
        </pre>
      )}
    </div>
  );
}

function Detail({ node, tree, input }: { node: TNode; tree: TNode; input: PlanInputPayload }) {
  const [tab, setTab] = useState<"preview" | "meta">("preview");
  const { input: inp, output } = io(node, tree, input);
  const e: TraceEvent | undefined = node.event;
  const leaves = allNodes(node).flatMap((n) => (n.event ? [n.event] : []));
  return (
    <div className="detail card">
      <h3 className="detail-title">{node.type === "event" ? e?.message : node.label}</h3>
      <div className="seg" role="group" aria-label="Detail tab">
        <button type="button" aria-pressed={tab === "preview"} onClick={() => setTab("preview")}>
          Preview
        </button>
        <button type="button" aria-pressed={tab === "meta"} onClick={() => setTab("meta")}>
          Metadata
        </button>
      </div>
      {tab === "preview" ? (
        <div className="stack">
          {node.type === "event" && e ? (
            <p>{e.message}</p>
          ) : (
            <p className="muted">
              {leaves.length} event{leaves.length === 1 ? "" : "s"} in {secs(node.ms)}.
            </p>
          )}
          {leaves.flatMap((x) => x.issues ?? []).length > 0 && (
            <ul className="risk-list">
              {leaves
                .flatMap((x) => x.issues ?? [])
                .map((x, i) => (
                  <RiskCard key={i} risk={x} />
                ))}
            </ul>
          )}
          {inp !== undefined && <CodeBox title="Input" value={inp} />}
          <CodeBox title="Output" value={output} />
        </div>
      ) : (
        <dl className="meta mono">
          <div>
            <dt>Type</dt>
            <dd>{node.type}</dd>
          </div>
          {node.agent && (
            <div>
              <dt>Agent</dt>
              <dd>{node.agent}</dd>
            </div>
          )}
          {e && (
            <div>
              <dt>Kind</dt>
              <dd>{e.kind}</dd>
            </div>
          )}
          {node.round !== undefined && (
            <div>
              <dt>Round</dt>
              <dd>{node.round}</dd>
            </div>
          )}
          <div>
            <dt>Started</dt>
            <dd>+{secs(node.start)}</dd>
          </div>
          <div>
            <dt>Duration</dt>
            <dd>{secs(node.ms)}</dd>
          </div>
          {node.type !== "event" && (
            <div>
              <dt>Events</dt>
              <dd>{leaves.length}</dd>
            </div>
          )}
        </dl>
      )}
    </div>
  );
}

export default function TraceView({ events, input, rounds }: { events: TraceEvent[]; input: PlanInputPayload; rounds: number }) {
  const tree = useMemo(() => buildTree(events), [events]);
  const [open, setOpen] = useState<Set<string>>(() => new Set(["run", ...tree.children.map((r) => r.id)]));
  const [selected, setSelected] = useState("run");
  const [mode, setMode] = useState<"tree" | "timeline">("tree");
  const refs = useRef<Record<string, HTMLElement | null>>({});

  if (events.length === 0)
    return <p className="muted card">No agent trace for this plan. Plans opened from a share link do not carry one.</p>;

  const rows = visibleRows(tree, open);
  const byId = new Map(allNodes(tree).map((n) => [n.id, n]));
  const node = byId.get(selected) ?? tree;
  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const focusRow = (id: string) => {
    setSelected(id);
    refs.current[id]?.focus();
  };

  function onKey(e: KeyboardEvent, i: number) {
    const { node: n, parent } = rows[i];
    const expandable = n.children.length > 0;
    if (e.key === "ArrowDown" && rows[i + 1]) focusRow(rows[i + 1].node.id);
    else if (e.key === "ArrowUp" && rows[i - 1]) focusRow(rows[i - 1].node.id);
    else if (e.key === "Home") focusRow(rows[0].node.id);
    else if (e.key === "End") focusRow(rows[rows.length - 1].node.id);
    else if (e.key === "ArrowRight") {
      if (expandable && !open.has(n.id)) toggle(n.id);
      else if (expandable && rows[i + 1]) focusRow(rows[i + 1].node.id);
    } else if (e.key === "ArrowLeft") {
      if (expandable && open.has(n.id)) toggle(n.id);
      else if (parent) focusRow(parent.id);
    } else if (e.key === "Enter" || e.key === " ") {
      setSelected(n.id);
      if (expandable) toggle(n.id);
    } else return;
    e.preventDefault();
  }

  const total = tree.ms || 1;
  const spans = tree.children.flatMap((r) => r.children);

  return (
    <div className="stack">
      <FixLoop events={events} />

      <div className="tracehead">
        <p className="mono">
          <span className="muted">Total</span> {secs(tree.ms)}
        </p>
        <p className="mono">
          <span className="muted">Rounds</span> {rounds}
        </p>
        <p className="mono">
          <span className="muted">Events</span> {events.length}
        </p>
        <div className="seg" role="group" aria-label="Trace layout">
          <button type="button" aria-pressed={mode === "tree"} onClick={() => setMode("tree")}>
            Tree
          </button>
          <button type="button" aria-pressed={mode === "timeline"} onClick={() => setMode("timeline")}>
            Timeline
          </button>
        </div>
      </div>

      <div className={`tracegrid${mode === "timeline" ? " is-timeline" : ""}`}>
        {mode === "tree" ? (
          <div className="tree card" role="tree" aria-label="Agent trace">
            {rows.map(({ node: n, level }, i) => {
              const Icon = n.agent ? (AGENTS[n.agent]?.icon ?? Info) : n.type === "run" ? Bot : Info;
              const expandable = n.children.length > 0;
              return (
                <div
                  key={n.id}
                  ref={(el) => {
                    refs.current[n.id] = el;
                  }}
                  role="treeitem"
                  aria-level={level}
                  aria-selected={selected === n.id}
                  aria-expanded={expandable ? open.has(n.id) : undefined}
                  tabIndex={selected === n.id ? 0 : -1}
                  className={`trow${selected === n.id ? " is-selected" : ""}`}
                  style={{ paddingLeft: 8 + (level - 1) * 16 }}
                  onClick={() => {
                    setSelected(n.id);
                    if (expandable) toggle(n.id);
                  }}
                  onKeyDown={(e) => onKey(e, i)}
                >
                  <span className="tchev" aria-hidden="true">
                    {expandable ? (
                      open.has(n.id) ? (
                        <ChevronDown size={16} strokeWidth={1.5} />
                      ) : (
                        <ChevronRight size={16} strokeWidth={1.5} />
                      )
                    ) : null}
                  </span>
                  <Icon size={16} strokeWidth={1.5} aria-hidden="true" style={{ color: n.agent ? AGENTS[n.agent].color : undefined }} />
                  <span className="tlabel">{n.label}</span>
                  <span className="mono tdur">{secs(n.ms)}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card waterfall">
            <div className="wf-axis mono faint" aria-hidden="true">
              <span>0s</span>
              <span>{secs(total / 2)}</span>
              <span>{secs(total)}</span>
            </div>
            <ul>
              {spans.map((s) => {
                const left = (s.start / total) * 100;
                const width = Math.max((s.ms / total) * 100, 0.8);
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`wf-row${selected === s.id ? " is-selected" : ""}`}
                      onClick={() => setSelected(s.id)}
                      aria-pressed={selected === s.id}
                    >
                      <span className="wf-label">
                        {s.label}
                        <span className="faint mono"> {s.round === 0 ? "draft" : `fix ${s.round}`}</span>
                      </span>
                      <span className="wf-track" aria-hidden="true">
                        <span
                          className="wf-bar"
                          style={{
                            left: `${left}%`,
                            width: `${Math.min(width, 100 - left)}%`,
                            background: AGENTS[s.agent ?? "system"]?.color,
                          }}
                        />
                      </span>
                      <span className="mono wf-dur">{secs(s.ms)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        <Detail key={node.id} node={node} tree={tree} input={input} />
      </div>
    </div>
  );
}
