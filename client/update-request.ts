// What a practice page asks a downloaded version of the practice app: to take
// over now, if no other practice page is open. Shared by the page
// (client/update.ts) and the service worker, so it uses neither's globals.
//
// The page is always the older of the two: the message and its answer must
// keep their form, or phones would wait until every page is closed again.

const PRACTICE_PATH = "/practice";

const USE_UPDATE = "use-update";

export type UpdateRequest = {
  type: typeof USE_UPDATE;
  /** When the page stops waiting, in milliseconds since 1970. */
  until?: number;
};

/** Sent with a port, on which the answer comes back. */
export function updateRequest(until: number): UpdateRequest {
  return { type: USE_UPDATE, until };
}

/** The worker's answer: whether it's taking over. */
export type UpdateAnswer = boolean;

/**
 * Whether the page that asked has stopped waiting, and opened on the version
 * it has.
 */
export function isTooLate({ until }: UpdateRequest, now: number): boolean {
  return until !== undefined && now >= until;
}

export function isUpdateRequest(data: unknown): data is UpdateRequest {
  return (
    typeof data === "object" &&
    data !== null &&
    "type" in data &&
    data.type === USE_UPDATE
  );
}

/**
 * Whether the practice app is open in a page other than the one asking, which
 * could be in the middle of a round. The sign-in and teacher pages don't
 * count: they never use the phone's copy.
 */
export function isOpenElsewhere(
  pages: readonly { id: string; url: string }[],
  askingId: string,
): boolean {
  return pages.some(
    ({ id, url }) => id !== askingId && new URL(url).pathname === PRACTICE_PATH,
  );
}
