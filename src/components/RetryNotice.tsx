import { useEffect, useState } from "react";
import { RotateCw } from "lucide-react";

// Retry button that stays disabled while a rate-limit countdown runs.
export default function RetryNotice({ seconds, onRetry }: { seconds?: number; onRetry: () => void }) {
  const [left, setLeft] = useState(seconds ?? 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [left]);

  return (
    <>
      {left > 0 && (
        <p className="muted">
          You can try again in {left} second{left === 1 ? "" : "s"}.
        </p>
      )}
      <button className="btn" onClick={onRetry} disabled={left > 0}>
        <RotateCw size={16} aria-hidden="true" /> Try again
      </button>
    </>
  );
}
