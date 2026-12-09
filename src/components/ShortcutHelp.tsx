import { useEffect, useRef } from "react";

const ROWS: [string, string][] = [
  ["1 to 6", "Switch view: Plan, Timeline, Budget, Checklist, Risks, Agent trace"],
  ["g then s", "Copy the share link"],
  ["?", "Show or hide this list"],
  ["Esc", "Close a popover"],
];

export default function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div ref={ref} tabIndex={-1} className="popover shortcuts" role="dialog" aria-label="Keyboard shortcuts">
      <h2 className="popover-title">Keyboard shortcuts</h2>
      <dl>
        {ROWS.map(([k, d]) => (
          <div key={k}>
            <dt className="mono">{k}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
      <button className="btn" onClick={onClose}>Close</button>
    </div>
  );
}
