// The student whose session the sync found ended (ADR 015), passed from the
// practice app to the sign-in page it opens. The sign-in page signs that
// student out, but only if they're still the phone's current student:
// another student may have signed in meanwhile, in another tab, and their
// session isn't the one that ended.
//
// Carried after "#" in the address: the part after "#" never reaches the
// server or its logs, the sign-in page removes it at once, and it needs no
// storage. So a switch the sync asks for always names its student, apart
// from the student's own "Not you?", which names none.

const PREFIX = "#ended=";

/** The sign-in page's switch address, naming whose session ended. */
export function sessionEndedAddress(
  switchAddress: string,
  studentId: string,
): string {
  return `${switchAddress}${PREFIX}${encodeURIComponent(studentId)}`;
}

/** The student a switch address names, if it names one. */
export function endedInHash(hash: string): string | undefined {
  if (!hash.startsWith(PREFIX)) return undefined;
  try {
    return decodeURIComponent(hash.slice(PREFIX.length)) || undefined;
  } catch {
    // A broken address ("#ended=%"): it names nobody.
    return undefined;
  }
}
