// Reads one student's answers for the evaluation report (ADR 022), in a
// read-only transaction, as a database user that can read nothing else about
// them (reader.sql). It refuses a user that could, such as the app's own.

import { Client } from "pg";

import { attemptSchema } from "../../domain/attempt.ts";
import type { StoredAnswer } from "./answers.ts";
import { ReportError } from "./report-error.ts";

export type StudentAnswers = {
  answers: StoredAnswer[];
  /** Stored answers that today's rules can't read, so they're left out. */
  unreadable: number;
};

/** Whether a text is a PostgreSQL address, before anything tries to use it. */
export function isDatabaseAddress(text: string): boolean {
  return (
    URL.canParse(text) &&
    ["postgresql:", "postgres:"].includes(new URL(text).protocol)
  );
}

/**
 * The answers of the student with this sign-in code.
 *
 * @throws {ReportError} if the user may do more than read what's needed, or
 *   no student has the code. An error of the database itself becomes one too,
 *   by its code only: its message can hold the address or the user's name.
 */
export async function readAnswers(
  url: string,
  signInCode: string,
): Promise<StudentAnswers> {
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 15_000,
  });
  // A connection that drops later also emits an error, which would stop the
  // process, and print it, if nothing listened.
  client.on("error", () => {});
  try {
    await client.connect();
    await client.query("BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await client.query("SET TRANSACTION READ ONLY");
    await refuseWiderUser(client);
    const student = await client.query<{ id: string }>(
      'SELECT "id" FROM "Student" WHERE "signInCode" = $1',
      [signInCode],
    );
    const id = student.rows[0]?.id;
    if (id === undefined) {
      throw new ReportError("No student has this sign-in code.");
    }
    const { rows } = await client.query<Row>(ANSWERS, [id]);
    await client.query("COMMIT");
    const answers = rows.flatMap((row) => storedAnswer(row) ?? []);
    return { answers, unreadable: rows.length - answers.length };
  } catch (error) {
    if (error instanceof ReportError) throw error;
    const code = (error as { code?: unknown } | null)?.code;
    throw new ReportError(
      `The database can't be read (${typeof code === "string" ? code : "no code given"}).`,
    );
  } finally {
    await client.end().catch(() => {});
  }
}

/**
 * Refuses a user that may read more of a student than their ID and code, read
 * any table but the two the report needs, or change a row of any table.
 * PostgreSQL's own tables, and those an extension brings, aren't the app's.
 */
async function refuseWiderUser(client: Client): Promise<void> {
  const { rows } = await client.query<{ wider: boolean }>(`
    SELECT EXISTS (
      SELECT FROM pg_attribute
      WHERE attrelid = '"Student"'::regclass AND attnum > 0
        AND NOT attisdropped AND attname NOT IN ('id', 'signInCode')
        AND has_column_privilege(attrelid, attnum, 'SELECT')
    )
    OR EXISTS (
      SELECT FROM pg_class
      WHERE relkind IN ('r', 'p', 'v', 'm', 'f')
        AND relnamespace NOT IN (
          SELECT oid FROM pg_namespace
          WHERE nspname LIKE 'pg\\_%' OR nspname = 'information_schema'
        )
        AND NOT EXISTS (
          SELECT FROM pg_depend
          WHERE classid = 'pg_class'::regclass AND objid = pg_class.oid
            AND deptype = 'e'
        )
        AND (
          has_any_column_privilege(oid, 'INSERT, UPDATE')
          OR has_table_privilege(oid, 'DELETE, TRUNCATE')
          OR (
            oid NOT IN ('"Student"'::regclass, '"Attempt"'::regclass)
            AND has_any_column_privilege(oid, 'SELECT')
          )
        )
    ) AS wider`);
  if (rows[0]?.wider !== false) {
    throw new ReportError(
      "This database user may read more than the report needs, such as names or PINs, or change rows. Use the report's own user (scripts/report/reader.sql).",
    );
  }
}

// The times are stored in UTC without saying so, and `pg` would read them in
// this computer's time zone, so they're asked for as numbers.
const ANSWERS = `
  SELECT "id", "subjectId" IS NOT NULL AS "placed", "kind",
    "contentCurriculum", "contentSubject", "contentGrade", "unit",
    "contentVersion", "skill", "templateId", "templateVersion", "level",
    "seed"::float8 AS "seed", "numbers", "itemKey", "tryNumber",
    "hintsBefore", "answer", "deviceCorrect", "serverCorrect",
    "misconceptionId", "ambiguousMisconceptionIds", "flagged",
    (extract(epoch FROM "answeredAt") * 1000)::float8 AS "answeredAt",
    (extract(epoch FROM "receivedAt") * 1000)::float8 AS "receivedAt"
  FROM "Attempt" WHERE "studentId" = $1`;

type Row = {
  placed: boolean;
  contentCurriculum: string;
  contentSubject: string;
  contentGrade: number;
  deviceCorrect: boolean;
  serverCorrect: boolean | null;
  flagged: boolean;
  answeredAt: number;
  receivedAt: number;
  [column: string]: unknown;
};

/** A row as the rules read it, or undefined if they no longer accept it. */
function storedAnswer({
  placed,
  contentCurriculum: curriculum,
  contentSubject: subject,
  contentGrade: grade,
  deviceCorrect: correct,
  serverCorrect,
  flagged,
  answeredAt,
  receivedAt,
  ...same
}: Row): StoredAnswer | undefined {
  const parsed = attemptSchema.safeParse({
    ...same,
    // The rules want an ID, and the report has no use for the real one.
    studentId: "the-student",
    curriculum,
    subject,
    grade,
    correct,
    answeredAt: new Date(answeredAt).toISOString(),
  });
  if (!parsed.success) return undefined;
  return {
    ...parsed.data,
    serverCorrect,
    flagged,
    placed,
    receivedAt: new Date(receivedAt).toISOString(),
  };
}
