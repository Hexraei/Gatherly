import { useEffect } from "react";
import { fromHash, type SharedPlan } from "../lib/share";

/** Opens a plan from a `#plan=` share link once on load. `?print=1` also asks for the print dialog. */
export function useSharedPlan(onLoad: (plan: SharedPlan, print: boolean) => void) {
  useEffect(() => {
    void fromHash(window.location.hash).then((s) => {
      if (s) onLoad(s, new URLSearchParams(window.location.search).get("print") === "1");
    });
  }, [onLoad]);
}
