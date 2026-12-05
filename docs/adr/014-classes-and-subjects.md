# ADR 014: A class is a group of children; subjects point to content

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

A teacher groups children into classes, and a class learns one or more subjects. The lessons and exercises are files, kept by subject and grade in a content root that doesn't exist yet. Darsi must not assume one subject or grade: adding another should mean adding content, not changing code.

ADR 004 mentions a class code for students' sign-in. That was replaced before it was built: each student gets a personal sign-in code, recorded with the students' sign-in.

## Decision

- **`Class`** belongs to a workspace, and has a name (trimmed, 1 to 40 characters, not unique) and a grade from 1 to 12. It's deleted with its workspace. **A class has no code.**
- **`Subject`** is one subject taught to a class. It points to the content by subject and grade (`contentSubject`, and `contentGrade` from 1 to 12), stored apart from the class's grade so they aren't assumed to match. It has:
  - its teacher (`teacherId`, a user). A user who teaches a subject can't be deleted while the subject exists;
  - a `position`, the order in which a class's subjects are shown. A new subject goes last; two added at the same moment are shown in the order they were added;
  - a unique class and content subject pair: a class has each content subject once.
- **Grades are checked twice:** by the Zod schemas, and by CHECK constraints written by hand at the end of the migration, since Prisma can't express them.
- **The available content is a temporary list** in `server/classes/available-content.ts`: math for grade 7, with its Arabic title. `addSubject` refuses anything else. The list will be read from the content root once it exists. A subject whose content is no longer available keeps its row and is shown as unavailable.
- **Grades are shown by name,** "الصف السابع", from `messages/ar.ts` through `gradeName()` (`messages/grades.ts`), so no digit is written into the texts (ADR 011).
- **Pages:** `/teacher` lists the classes, oldest first, with a form for a new one; `/teacher/classes/[classId]` shows a class's subjects, with a form that offers only the content the class doesn't have yet. The Server Actions (`app/(teacher)/teacher/actions.ts`) call `requireTeacher()`, read the form as untrusted input and call one use case (ADR 006).
- **Forms are checked on the server** (`noValidate`, `useActionState`): a refused form comes back with what was typed and the fields to fix, and a new class opens at once.
- **Next.js keeps a page it leaves,** hidden, with its forms as they were. The new class form is keyed by the newest class, so it starts empty after it creates one.

## Consequences

- Classes and subjects are data: a new subject or grade needs content, and no change to the model.
- Until the content root replaces the temporary list, offering new content means changing that list.
- `prisma migrate diff` doesn't see the CHECK constraints, so the check that the migrations match the schema can't catch one going missing; the constraint tests do.
- Deleting a teacher's account later will first need their subjects handed over or deleted.
- Classes and subjects can't be renamed, reordered or deleted yet.
