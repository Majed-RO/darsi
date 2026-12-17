import type { NextRequest } from "next/server";

// What the practice app's Route Handlers check first: only Darsi's own pages
// may call them, and a body is read only up to a size, then as JSON. The
// students check needs no session, so anyone can send it a body: it's read a
// piece at a time and refused once it passes the size, never held whole.

/** Whether the request comes from one of Darsi's own pages. */
export function fromDarsi(request: NextRequest): boolean {
  return request.headers.get("origin") === request.nextUrl.origin;
}

export type JsonBody =
  | { ok: true; json: unknown }
  /** `413` for a body over the size, `400` for one that isn't JSON. */
  | { ok: false; status: 400 | 413 };

/** The request's body as JSON, if it's at most `maxBytes` long. */
export async function readJson(
  request: NextRequest,
  maxBytes: number,
): Promise<JsonBody> {
  // A length the request declares is refused before reading anything; a
  // request may declare none, or a false one, so the reading counts too.
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return { ok: false, status: 413 };
  }
  const body = await readText(request.body, maxBytes);
  if (body === undefined) return { ok: false, status: 413 };
  try {
    return { ok: true, json: JSON.parse(body) };
  } catch {
    return { ok: false, status: 400 };
  }
}

/**
 * A body as text, read a piece at a time: `undefined` as soon as it passes
 * `maxBytes`, and the rest is never read.
 */
async function readText(
  body: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<string | undefined> {
  if (body === null) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** An answer with only a status. */
export function status(code: number): Response {
  return new Response(null, { status: code });
}
