import { createHash, randomBytes } from "node:crypto";

// A student session's token: 32 random bytes, kept by the phone in a cookie.
// The database stores only its SHA-256 hash, so reading the sessions table
// gives nobody a way to sign in. A fast hash is enough here, unlike for a
// PIN: a 256-bit random token can't be guessed by trying them all.

const TOKEN_BYTES = 32;

/** A new random token, as it goes in the cookie (base64url, 43 characters). */
export function newSessionToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** The token's hash, as stored: 64 hex characters. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
