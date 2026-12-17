import type { NextRequest } from "next/server";

import {
  STUDENTS_CHECK_VERSION,
  studentsCheckRequestSchema,
  type StudentsCheckResponse,
} from "@/domain/students-check";
import { existingStudents } from "@/server/auth/students-check";

import { fromDarsi, readJson, status } from "../../requests";

// The students check (ADR 015): the phone sends each student stored on it,
// as their ID with their sign-in code, and the server answers which of them
// still exist; the phone removes everything of the others. No session is
// needed: a deleted student has none, and a switched-out student isn't
// signed in. Only Darsi's own pages may call it, and the answer holds IDs
// only, never a name.

/** Far more than the most students a request asks about take. */
const MAX_BODY_BYTES = 16 * 1024;

export async function POST(request: NextRequest): Promise<Response> {
  if (!fromDarsi(request)) return status(403);
  const body = await readJson(request, MAX_BODY_BYTES);
  if (!body.ok) return status(body.status);
  const parsed = studentsCheckRequestSchema.safeParse(body.json);
  if (!parsed.success) return status(400);

  const answer: StudentsCheckResponse = {
    version: STUDENTS_CHECK_VERSION,
    existing: await existingStudents(parsed.data.students),
  };
  return Response.json(answer);
}
