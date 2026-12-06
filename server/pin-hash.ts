import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Students' PINs are stored only as hashes: scrypt, built into Node, with a
// random salt for each hash. A hash keeps PINs out of sight in the database,
// its backups and its logs. It can't make a 4-digit PIN strong: someone who
// holds a hash can try all 10,000 PINs. What protects a PIN at sign-in is the
// lockout after wrong tries.
//
// A stored hash names its parameters ("scrypt$N$r$p$salt$hash"), so they can
// change later without breaking the hashes already stored.

const ALGORITHM = "scrypt";
/** Node's defaults: about 16 MB of memory and a few tens of ms per hash. */
const COST = 16_384;
const BLOCK_SIZE = 8;
const PARALLELISM = 1;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

function derive(
  pin: string,
  salt: Buffer,
  params: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(pin, salt, KEY_BYTES, params, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

/** A new hash of `pin`, with its own random salt. */
export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(pin, salt, {
    N: COST,
    r: BLOCK_SIZE,
    p: PARALLELISM,
  });
  return [
    ALGORITHM,
    COST,
    BLOCK_SIZE,
    PARALLELISM,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/**
 * Whether `pin` is the PIN `stored` was made from. The comparison takes the
 * same time whatever the result.
 *
 * @throws {Error} if `stored` isn't a hash made by `hashPin`; that's a bug or
 * a damaged row, not a wrong PIN.
 */
export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [algorithm, n, r, p, salt, key, ...rest] = stored.split("$");
  const params = { N: Number(n), r: Number(r), p: Number(p) };
  if (
    algorithm !== ALGORITHM ||
    rest.length > 0 ||
    !Object.values(params).every((value) => Number.isSafeInteger(value)) ||
    !salt ||
    !key
  ) {
    throw new Error("Not a PIN hash");
  }
  const expected = Buffer.from(key, "base64");
  const actual = await derive(pin, Buffer.from(salt, "base64"), params);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
