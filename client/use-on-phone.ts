import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * Something about this phone or browser that doesn't change while a page is
 * open, such as whether Darsi was opened from its icon. `whenBuilt` stands
 * for it in the built page, which is the same for everyone, so that page and
 * the first drawing in the browser agree.
 */
export function useOnPhone<T extends string | boolean | undefined>(
  read: () => T,
  whenBuilt: T,
): T {
  return useSyncExternalStore(never, read, () => whenBuilt);
}
