-- What the evaluation report's own database user may read (ADR 022): enough to
-- find a student by their sign-in code and to read their answers, and never a
-- name or a PIN. It may write nothing.
--
-- Create the user first, with a password of its own, kept in no file:
--   CREATE ROLE report_reader LOGIN PASSWORD '…';
GRANT USAGE ON SCHEMA public TO report_reader;

GRANT SELECT ("id", "signInCode") ON "Student" TO report_reader;

GRANT SELECT (
  "id", "studentId", "subjectId", "kind",
  "contentCurriculum", "contentSubject", "contentGrade", "unit",
  "contentVersion", "skill", "templateId", "templateVersion", "level", "seed",
  "numbers", "itemKey", "tryNumber", "hintsBefore", "answer",
  "deviceCorrect", "serverCorrect", "misconceptionId",
  "ambiguousMisconceptionIds", "flagged", "answeredAt", "receivedAt"
) ON "Attempt" TO report_reader;
