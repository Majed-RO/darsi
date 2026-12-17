import type { NextRequest } from "next/server";

import {
  SYNC_VERSION,
  syncRequestSchema,
  type SyncResponse,
} from "@/domain/sync";
import { STUDENT_SESSION_COOKIE } from "@/server/auth/student-cookie";
import { studentForSession } from "@/server/auth/student-session";
import { receiveAttempts } from "@/server/sync/attempts";

// The student sync (ADR 015): the practice app sends a student's waiting
// answers here, and the server answers with the ones it now has and the
// student's subjects. A Route Handler rather than a Server Action, because a
// phone's offline copy of the app keeps calling one stable address across
// deployments.
//
// - The student comes from the session cookie only, never from the request.
// - Only Darsi's own pages may call it: another site's request is refused.
// - The request must be exactly the payload's format; anything else, or an
//   answer of another student, is refused whole, since the app never sends
//   one.

/** Far more than a batch of answers takes, at about 1 kB each. */
const MAX_BODY_BYTES = 256 * 1024;

export async function POST(request: NextRequest): Promise<Response> {
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return status(403);
  }
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value;
  const student =
    token === undefined ? undefined : await studentForSession(token);
  // No session, or an expired or revoked one, or a deleted student.
  if (!student) return status(401);

  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) {
    return status(413);
  }
  const body = await request.text();
  if (new TextEncoder().encode(body).length > MAX_BODY_BYTES) {
    return status(413);
  }
  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    return status(400);
  }
  const parsed = syncRequestSchema.safeParse(json);
  if (!parsed.success) return status(400);

  const result = await receiveAttempts(student, parsed.data.attempts);
  if (!result.ok) return status(403);
  const answer: SyncResponse = {
    version: SYNC_VERSION,
    stored: result.stored,
    subjects: student.subjects,
  };
  return Response.json(answer);
}

function status(code: number): Response {
  return new Response(null, { status: code });
}
