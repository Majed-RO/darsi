-- CreateTable
CREATE TABLE "Attempt" (
    "id" UUID NOT NULL,
    "studentId" TEXT NOT NULL,
    "subjectId" TEXT,
    "kind" TEXT NOT NULL,
    "contentCurriculum" TEXT NOT NULL,
    "contentSubject" TEXT NOT NULL,
    "contentGrade" INTEGER NOT NULL,
    "unit" TEXT NOT NULL,
    "contentVersion" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "templateVersion" INTEGER NOT NULL,
    "level" INTEGER NOT NULL,
    "seed" BIGINT NOT NULL,
    "numbers" JSONB NOT NULL,
    "itemKey" UUID NOT NULL,
    "tryNumber" INTEGER NOT NULL,
    "hintsBefore" INTEGER NOT NULL,
    "answer" TEXT NOT NULL,
    "deviceCorrect" BOOLEAN NOT NULL,
    "serverCorrect" BOOLEAN,
    "misconceptionId" TEXT,
    "ambiguousMisconceptionIds" TEXT[],
    "flagged" BOOLEAN NOT NULL,
    "answeredAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Attempt_studentId_skill_answeredAt_idx" ON "Attempt"("studentId", "skill", "answeredAt");

-- CreateIndex
CREATE INDEX "Attempt_studentId_receivedAt_idx" ON "Attempt"("studentId", "receivedAt");

-- CreateIndex
CREATE INDEX "Attempt_subjectId_idx" ON "Attempt"("subjectId");

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Written by hand: Prisma's schema can't express check constraints or
-- triggers. Each one has a test (server/sync/attempts.int.test.ts).

-- The values domain/attempt.ts allows, so a row can't say what an answer
-- can't be.
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_kind_check" CHECK ("kind" IN ('diagnostic', 'practice', 'suggested-review', 'review'));
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_contentGrade_check" CHECK ("contentGrade" BETWEEN 1 AND 12);
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_contentVersion_check" CHECK ("contentVersion" ~ '^[0-9a-f]{16}$');
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_templateVersion_check" CHECK ("templateVersion" >= 1);
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_level_check" CHECK ("level" BETWEEN 1 AND 3);
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_seed_check" CHECK ("seed" BETWEEN 0 AND 4294967295);
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_tryNumber_check" CHECK ("tryNumber" IN (1, 2));
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_hintsBefore_check" CHECK ("hintsBefore" BETWEEN 0 AND 2);
-- Prisma leaves a list column nullable; an attempt always has its list.
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_ambiguousMisconceptionIds_check" CHECK ("ambiguousMisconceptionIds" IS NOT NULL);
-- Only a wrong answer attributed to no misconception lists the two or more
-- it matched.
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_ambiguous_check" CHECK (cardinality("ambiguousMisconceptionIds") = 0 OR (NOT "deviceCorrect" AND "misconceptionId" IS NULL AND cardinality("ambiguousMisconceptionIds") >= 2));
-- An answer the server couldn't check again is always flagged.
ALTER TABLE "Attempt" ADD CONSTRAINT "Attempt_unchecked_check" CHECK ("serverCorrect" IS NOT NULL OR "flagged");

-- A stored answer never changes. Deleting its student (DELETE) is allowed.
CREATE FUNCTION "Attempt_refuse_update"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'an attempt is never changed once stored';
END;
$$;
CREATE TRIGGER "Attempt_no_update" BEFORE UPDATE ON "Attempt" FOR EACH ROW EXECUTE FUNCTION "Attempt_refuse_update"();
