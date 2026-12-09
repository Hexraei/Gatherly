import { useCallback, useEffect, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "gatherly-theme";

const systemTheme = (): Theme => (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
const current = (): Theme => (document.documentElement.getAttribute("data-theme") as Theme | null) ?? systemTheme();

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(current);
  // Follow the OS setting until the user picks one.
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (!document.documentElement.hasAttribute("data-theme")) setTheme(systemTheme());
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const toggle = useCallback(() => {
    const next: Theme = current() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      // Storage is blocked (private mode, policy), so the choice lasts for this visit only.
    }
    setTheme(next);
  }, []);
  return { theme, toggle };
}
