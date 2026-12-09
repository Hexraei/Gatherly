import { useCallback, useEffect, useRef } from "react";

/** A setTimeout that replaces any pending one and is cancelled when the component unmounts. */
export function useTimeout() {
  const id = useRef<number>();
  const clear = useCallback(() => window.clearTimeout(id.current), []);
  useEffect(() => clear, [clear]);
  return useCallback(
    (fn: () => void, ms: number) => {
      clear();
      id.current = window.setTimeout(fn, ms);
    },
    [clear],
  );
}
