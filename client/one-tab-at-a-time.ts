// Work that must not overlap between Darsi's tabs on one phone, such as two
// sign-ins: the server keeps one session per phone, and the phone one current
// student, so the sign-in that finishes last on the server must also be the
// last to write the current student.

/**
 * Runs `work` once no other tab (or this one) is running work under the same
 * name, through the browser's Web Locks. A browser without them runs it at
 * once.
 */
export function oneTabAtATime<T>(
  name: string,
  work: () => Promise<T>,
): Promise<T> {
  const locks = globalThis.navigator?.locks;
  if (!locks) return work();
  return locks.request(name, work);
}
