// The app lock's copy of a student's PIN (ADR 005): the phone asks for the
// PIN every time Darsi opens, offline too, so it checks the PIN itself
// against a hash it keeps. The hash is made on the phone, from the PIN the
// student just typed to sign in; the server's own hash never leaves the
// server.
//
// PBKDF2 with SHA-256, built into every browser (Web Crypto), with a random
// salt for each hash, stored as "pbkdf2-sha256$iterations$salt$hash" so the
// cost can change later. Like any hash of a 4-digit PIN, it can't stop
// someone who reads the phone's storage from trying all 10,000 PINs; it
// keeps the PIN out of plain sight, and the lock stops casual access on a
// shared phone.

const ALGORITHM = "pbkdf2-sha256";
/** A few hundred milliseconds on a low-end phone, once per check. */
const ITERATIONS = 100_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

async function derive(
  pin: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

/** A new hash of `pin` for the app lock, with its own random salt. */
export async function hashPinForLock(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const key = await derive(pin, salt, ITERATIONS);
  return [ALGORITHM, ITERATIONS, toBase64(salt), toBase64(key)].join("$");
}

/**
 * Whether `pin` is the PIN `stored` was made from.
 *
 * @throws {Error} if `stored` isn't a hash made by `hashPinForLock`.
 */
export async function verifyPinForLock(
  pin: string,
  stored: string,
): Promise<boolean> {
  const [algorithm, iterations, salt, key, ...rest] = stored.split("$");
  const count = Number(iterations);
  if (
    algorithm !== ALGORITHM ||
    rest.length > 0 ||
    !Number.isSafeInteger(count) ||
    count < 1 ||
    !salt ||
    !key
  ) {
    throw new Error("Not an app lock hash");
  }
  const expected = fromBase64(key);
  const actual = await derive(pin, fromBase64(salt), count);
  // Compared in full whatever the first difference, out of habit: the phone
  // checks its own PIN, so timing tells an attacker nothing new.
  let difference = expected.length ^ actual.length;
  for (let i = 0; i < Math.min(expected.length, actual.length); i++) {
    difference |= expected[i]! ^ actual[i]!;
  }
  return difference === 0;
}
