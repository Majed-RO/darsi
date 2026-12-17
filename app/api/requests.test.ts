import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { readJson } from "./requests";

const ADDRESS = "http://localhost:3000/api/students/check";

/** `duplex` is needed by fetch's Request for a streamed body. */
type StreamedInit = NonNullable<
  ConstructorParameters<typeof NextRequest>[1]
> & {
  duplex: "half";
};

/** A request whose body is the given text, with no declared length. */
function withBody(body: string | ReadableStream<Uint8Array>): NextRequest {
  return new NextRequest(ADDRESS, {
    method: "POST",
    body,
    duplex: "half",
  } as StreamedInit);
}

/**
 * A body that never ends, a kilobyte at a time, counting how much of it was
 * read.
 */
function endlessBody() {
  const chunk = new TextEncoder().encode("1".repeat(1024));
  const read = { bytes: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      read.bytes += chunk.byteLength;
      controller.enqueue(chunk);
    },
    cancel() {
      read.cancelled = true;
    },
  });
  return { stream, read };
}

describe("readJson", () => {
  it("reads a body within the size as JSON", async () => {
    expect(await readJson(withBody('{"version":1}'), 100)).toEqual({
      ok: true,
      json: { version: 1 },
    });
  });

  it("counts the body's bytes, not its characters", async () => {
    // Four Arabic letters, two bytes each, in quotes.
    const body = JSON.stringify("أحمد");
    expect(new TextEncoder().encode(body).length).toBe(10);

    expect(await readJson(withBody(body), 10)).toEqual({
      ok: true,
      json: "أحمد",
    });
    expect(await readJson(withBody(body), 9)).toEqual({
      ok: false,
      status: 413,
    });
  });

  it("refuses a body that isn't JSON, or is empty", async () => {
    for (const body of ["not json", ""]) {
      expect(await readJson(withBody(body), 100)).toEqual({
        ok: false,
        status: 400,
      });
    }
  });

  it("refuses a declared length over the size without reading the body", async () => {
    const { stream, read } = endlessBody();
    const request = new NextRequest(ADDRESS, {
      method: "POST",
      headers: { "content-length": "100000" },
      body: stream,
      duplex: "half",
    } as StreamedInit);

    expect(await readJson(request, 16 * 1024)).toEqual({
      ok: false,
      status: 413,
    });
    expect(read.bytes).toBeLessThanOrEqual(1024);
  });

  it("stops reading a body that declares no length once it passes the size", async () => {
    const { stream, read } = endlessBody();

    expect(await readJson(withBody(stream), 16 * 1024)).toEqual({
      ok: false,
      status: 413,
    });
    expect(read.cancelled).toBe(true);
    // The size, and at most the next few pieces the stream had ready.
    expect(read.bytes).toBeLessThan(32 * 1024);
  });
});
