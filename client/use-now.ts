import { useEffect, useState, useSyncExternalStore } from "react";

function everySecond(onChange: () => void): () => void {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}

/**
 * The phone's time, in milliseconds, for a countdown: kept up to date, to the
 * second. It's the second about to end, so a wait of 15 minutes that just
 * began doesn't read as 16. Only for screens drawn on the phone.
 */
export function useNowEachSecond(): number {
  return useSyncExternalStore(
    everySecond,
    () => Math.ceil(Date.now() / 1000) * 1000,
  );
}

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
