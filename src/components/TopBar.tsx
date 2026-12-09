import { FolderClock, Keyboard, Link2, Moon, Sun } from "lucide-react";
import type { Theme } from "../lib/theme";

export default function TopBar({
  theme,
  onTheme,
  savedCount,
  savedOpen,
  onSaved,
  canShare,
  onShare,
  onHome,
  onHelp,
}: {
  theme: Theme;
  onTheme: () => void;
  savedCount: number;
  savedOpen: boolean;
  onSaved: () => void;
  canShare: boolean;
  onShare: () => void;
  onHome: () => void;
  onHelp: () => void;
}) {
  return (
    <header className="topbar">
      <div className="topbar-in wrap">
        <a
          className="wordmark"
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onHome();
          }}
          aria-label="Gatherly home"
        >
          <span className="mark" aria-hidden="true" />
          Gatherly
        </a>
        <div className="topbar-actions">
          <button className="btn ghost" onClick={onTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}>
            {theme === "dark" ? (
              <Sun size={16} strokeWidth={1.5} aria-hidden="true" />
            ) : (
              <Moon size={16} strokeWidth={1.5} aria-hidden="true" />
            )}
            <span className="label-wide">{theme === "dark" ? "Light" : "Dark"}</span>
          </button>
          <button className="btn ghost" onClick={onHelp} aria-haspopup="dialog" aria-label="Keyboard shortcuts">
            <Keyboard size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="label-wide">Shortcuts</span>
          </button>
          <button
            className="btn ghost"
            onClick={onSaved}
            aria-expanded={savedOpen}
            aria-haspopup="dialog"
            id="saved-trigger"
            aria-label={savedCount > 0 ? `Saved plans, ${savedCount} saved` : "Saved plans"}
          >
            <FolderClock size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="label-wide">Saved plans</span>
            {savedCount > 0 && (
              <span className="count mono" aria-hidden="true">
                {savedCount}
              </span>
            )}
          </button>
          <button
            className="btn"
            onClick={onShare}
            disabled={!canShare}
            aria-label="Share plan link"
            title={canShare ? undefined : "Generate a plan first"}
          >
            <Link2 size={16} strokeWidth={1.5} aria-hidden="true" />
            <span className="label-wide">Share</span>
          </button>
        </div>
      </div>
    </header>
  );
}
