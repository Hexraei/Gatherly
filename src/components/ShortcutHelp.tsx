import { useRef } from "react";
import { useDialog } from "../hooks/useDialog";

const ROWS: [string, string][] = [
  ["1 to 6", "Switch view: Plan, Timeline, Budget, Checklist, Risks, Agent trace"],
  ["g then s", "Copy the share link"],
  ["?", "Show or hide this list (also the Shortcuts button in the top bar)"],
  ["Esc", "Close a popover"],
];

export default function ShortcutHelp({
  onClose,
  enabled,
  onToggle,
}: {
  onClose: () => void;
  enabled: boolean;
  onToggle: (on: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, onClose);
  return (
    <div ref={ref} tabIndex={-1} className="popover shortcuts" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
      <h2 className="popover-title">Keyboard shortcuts</h2>
      <label className="check-row">
        <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
        <span>Single-key shortcuts on</span>
      </label>
      <dl>
        {ROWS.map(([k, d]) => (
          <div key={k}>
            <dt className="mono">{k}</dt>
            <dd>{d}</dd>
          </div>
        ))}
      </dl>
      <button className="btn" onClick={onClose}>
        Close
      </button>
    </div>
  );
}
