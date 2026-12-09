import { useEffect, useRef } from "react";

const typing = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));

/** 1 to `views` switch views, g then s shares, ? toggles the shortcut list. Ignored while typing or with a modifier held. */
export function useShortcuts({
  enabled,
  inResult,
  views,
  canShare,
  onView,
  onShare,
  onHelp,
}: {
  /** Off means no single-key shortcut fires (WCAG 2.1.4). */
  enabled: boolean;
  inResult: boolean;
  views: number;
  canShare: boolean;
  onView: (index: number) => void;
  onShare: () => void;
  onHelp: () => void;
}) {
  const gPressed = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "?") return onHelp();
      if (inResult && /^[1-9]$/.test(e.key) && Number(e.key) <= views) return onView(Number(e.key) - 1);
      if (e.key === "g") {
        gPressed.current = true;
        window.setTimeout(() => (gPressed.current = false), 1200);
      } else if (e.key === "s" && gPressed.current && canShare) {
        gPressed.current = false;
        onShare();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled, inResult, views, canShare, onView, onShare, onHelp]);
}
