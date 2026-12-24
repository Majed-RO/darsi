import { useEffect, useState } from "react";

/**
 * The phone's time, in milliseconds, for what depends on the day: read when
 * the screen opens, and again each time the student comes back to it, since
 * an app left open may be opened again days later.
 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
  return now;
}
