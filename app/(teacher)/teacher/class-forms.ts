// What the class forms send to their Server Actions and get back. Kept apart
// from actions.ts, which may export only async functions, and free of server
// code, since the forms run in the browser.

import type { ConnectionState } from "./connection";

export type NewClassField = "name" | "grade";

export type NewClassFormState = ConnectionState & {
  /** What was typed, so a refused form keeps it. */
  values: { name: string; grade: string };
  /** The fields to fix. */
  errors: NewClassField[];
};

export const EMPTY_NEW_CLASS_FORM: NewClassFormState = {
  values: { name: "", grade: "" },
  errors: [],
};

export type AddSubjectFormState = ConnectionState & {
  error?: "unknown-content" | "already-added";
  /** The choice sent, kept when the connection dropped. */
  content?: string;
};

/**
 * A content curriculum, subject and grade as one choice's value:
 * "palestine/math/7".
 */
export function toContentValue(content: {
  curriculum: string;
  subject: string;
  grade: number;
}): string {
  return `${content.curriculum}/${content.subject}/${content.grade}`;
}

/**
 * Reads a choice's value back, or undefined if it isn't one. Whether the
 * content exists is for the use case to check.
 */
export function fromContentValue(value: string):
  | {
      contentCurriculum: string;
      contentSubject: string;
      contentGrade: number;
    }
  | undefined {
  const match = /^([^/]+)\/([^/]+)\/(\d{1,2})$/.exec(value);
  if (!match?.[1] || !match[2] || !match[3]) return undefined;
  return {
    contentCurriculum: match[1],
    contentSubject: match[2],
    contentGrade: Number(match[3]),
  };
}
