import type { NextRequest } from "next/server";

import {
  FIRST_SYNC_VERSION,
  type FirstSyncResponse,
  SYNC_VERSION,
  syncRequestSchema,
  type SyncResponse,
} from "@/domain/sync";
import { STUDENT_SESSION_COOKIE } from "@/server/auth/student-cookie";
import { studentForSession } from "@/server/auth/student-session";
import { pullAttempts, receiveAttempts } from "@/server/sync/attempts";

import { fromDarsi, readJson, status } from "../requests";

// The student sync (ADR 015): the practice app sends a student's waiting
// answers here, and the server answers with the ones it now has, the
// student's subjects, and a page of the student's answers the phone may not
// have yet. A Route Handler rather than a Server Action, because a phone's
// offline copy of the app keeps calling one stable address across
// deployments.
//
// - The student comes from the session cookie only, never from the request.
// - Only Darsi's own pages may call it: another site's request is refused.
// - The request must be exactly one of the payload's formats; anything else,
//   or an answer of another student, is refused whole, since the app never
//   sends one.
// - A request in the first format, from a phone still running the copy of
//   the app made before answers came back, is answered in that format.

/** Far more than a batch of answers takes, at about 1 kB each. */
const MAX_BODY_BYTES = 256 * 1024;

export async function POST(request: NextRequest): Promise<Response> {
  if (!fromDarsi(request)) return status(403);
  const token = request.cookies.get(STUDENT_SESSION_COOKIE)?.value;
  const student =
    token === undefined ? undefined : await studentForSession(token);
  // No session, or an expired or revoked one, or a deleted student.
  if (!student) return status(401);

  const body = await readJson(request, MAX_BODY_BYTES);
  if (!body.ok) return status(body.status);
  const parsed = syncRequestSchema.safeParse(body.json);
  if (!parsed.success) return status(400);

  const result = await receiveAttempts(student, parsed.data.attempts);
  if (!result.ok) return status(403);
  if (parsed.data.version === FIRST_SYNC_VERSION) {
    const answer: FirstSyncResponse = {
      version: FIRST_SYNC_VERSION,
      stored: result.stored,
      subjects: student.subjects,
    };
    return Response.json(answer);
  }
  // Read after the answers are stored, so this page has them too, with the
  // time the server received them.
  const page = await pullAttempts(student, parsed.data.after);
  const answer: SyncResponse = {
    version: SYNC_VERSION,
    studentId: student.studentId,
    stored: result.stored,
    subjects: student.subjects,
    ...page,
  };
  return Response.json(answer);
}
