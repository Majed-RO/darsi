-- CreateTable
CREATE TABLE "Student" (
    "id" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "signInCode" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "pinIsTemporary" BOOLEAN NOT NULL DEFAULT true,
    "replacedTempPinHash" TEXT,
    "failedPinAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Student_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Student_signInCode_key" ON "Student"("signInCode");

-- CreateIndex
CREATE UNIQUE INDEX "Student_classId_nameKey_key" ON "Student"("classId", "nameKey");

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Written by hand: Prisma's schema can't express check constraints, so it
-- neither creates nor compares them. Each one has a test
-- (server/students/constraints.int.test.ts).

-- A sign-in code is exactly 8 Western digits.
ALTER TABLE "Student" ADD CONSTRAINT "Student_signInCode_check" CHECK ("signInCode" ~ '^[0-9]{8}$');
-- An empty key would let names that aren't names clash with each other.
ALTER TABLE "Student" ADD CONSTRAINT "Student_nameKey_check" CHECK ("nameKey" <> '');
ALTER TABLE "Student" ADD CONSTRAINT "Student_failedPinAttempts_check" CHECK ("failedPinAttempts" >= 0);
