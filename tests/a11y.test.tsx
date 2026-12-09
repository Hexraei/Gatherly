// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, renderHook, screen, act } from "@testing-library/react";
import App from "../src/App";
import ShortcutHelp from "../src/components/ShortcutHelp";
import TraceView from "../src/components/TraceView";
import { usePersistedFlag } from "../src/hooks/usePersistedFlag";
import { useShortcuts } from "../src/hooks/useShortcuts";

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("dialogs", () => {
  it("are modal, trap Tab, close on Escape and give focus back", () => {
    const opener = document.createElement("button");
    document.body.appendChild(opener);
    opener.focus();
    const onClose = vi.fn();
    const { unmount } = render(<ShortcutHelp onClose={onClose} enabled onToggle={vi.fn()} />);
    const dialog = screen.getByRole("dialog", { name: /keyboard shortcuts/i });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    const box = screen.getByRole("checkbox");
    const close = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(box);
    close.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe("single-key shortcuts", () => {
  it("do nothing when switched off", () => {
    const p = { enabled: false, inResult: true, views: 6, canShare: true, onView: vi.fn(), onShare: vi.fn(), onHelp: vi.fn() };
    renderHook(() => useShortcuts(p));
    fireEvent.keyDown(document, { key: "2" });
    fireEvent.keyDown(document, { key: "?" });
    expect(p.onView).not.toHaveBeenCalled();
    expect(p.onHelp).not.toHaveBeenCalled();
  });

  it("the preference defaults to on, persists, and survives a reload", () => {
    const { result, unmount } = renderHook(() => usePersistedFlag("k", true));
    expect(result.current[0]).toBe(true);
    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    unmount();
    expect(renderHook(() => usePersistedFlag("k", true)).result.current[0]).toBe(false);
  });

  it("can be turned off from the shortcuts dialog in the app, which then stops the number keys", async () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Open example: Birthday for 40" }));
    await screen.findByRole("navigation", { name: /plan sections/i });
    fireEvent.click(screen.getByRole("button", { name: "Keyboard shortcuts" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /single-key shortcuts on/i }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.keyDown(document, { key: "3" });
    expect(document.title).toMatch(/^Plan - /);
    expect(localStorage.getItem("gatherly-shortcuts")).toBe("0");
  });
});

describe("document title", () => {
  it("names the screen and the view", async () => {
    render(<App />);
    expect(document.title).toBe("Gatherly - AI Event Planner");
    fireEvent.click(screen.getByRole("button", { name: "Open example: Birthday for 40" }));
    await screen.findByRole("navigation", { name: /plan sections/i });
    expect(document.title).toBe("Plan - Birthday for 40 - Gatherly");
    fireEvent.keyDown(document, { key: "3" });
    expect(document.title).toBe("Budget - Birthday for 40 - Gatherly");
  });
  it("says so on a missing page", () => {
    window.history.replaceState(null, "", "/nope");
    render(<App />);
    expect(document.title).toBe("Page not found - Gatherly");
  });
});

describe("trace code blocks", () => {
  it("are labelled regions so a keyboard user knows what they landed on", () => {
    const events = [{ t: 1, agent: "mastermind" as const, kind: "start", message: "go", round: 0 }];
    render(
      <TraceView
        events={events}
        input={{ eventType: "birthday", date: "2030-01-05", budget: 1000, currency: "INR", guests: 5 }}
        rounds={0}
      />,
    );
    expect(screen.getByRole("region", { name: "Output as JSON" })).toBeTruthy();
  });
});
