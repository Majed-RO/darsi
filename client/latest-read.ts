// Reads something for the screen again after every change, and shows only
// the newest result. Reads can overlap and finish out of order: without this,
// a slow read started before a change could overwrite a newer one, and show,
// for example, the previous student's count after a switch.

export interface LatestRead {
  /** Starts a new read; its result replaces those of older reads. */
  refresh: () => void;
  /** Stops showing results, including those of reads still running. */
  stop: () => void;
}

/**
 * Calls `read` on every `refresh()` and passes only the latest read's result
 * to `show`. A failed read shows `undefined`, meaning unknown, so a value
 * that may be out of date never stays on screen.
 */
export function latestRead<T>(
  read: () => Promise<T>,
  show: (value: T | undefined) => void,
): LatestRead {
  let latest = 0;
  let stopped = false;

  return {
    refresh: () => {
      const request = ++latest;
      const isLatest = () => !stopped && request === latest;
      read().then(
        (value) => {
          if (isLatest()) show(value);
        },
        () => {
          if (isLatest()) show(undefined);
        },
      );
    },
    stop: () => {
      stopped = true;
    },
  };
}
