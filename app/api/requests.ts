import type { NextRequest } from "next/server";

// What the practice app's Route Handlers check first: only Darsi's own pages
// may call them, and a body is read only up to a size, then as JSON.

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
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return { ok: false, status: 413 };
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).length > maxBytes) {
    return { ok: false, status: 413 };
  }
  try {
    return { ok: true, json: JSON.parse(body) };
  } catch {
    return { ok: false, status: 400 };
  }
}

/** An answer with only a status. */
export function status(code: number): Response {
  return new Response(null, { status: code });
}
