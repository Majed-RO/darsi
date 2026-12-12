"use client";

import { useActionState, useState } from "react";

import { ar } from "@/messages/ar";
import { BusyButton } from "@/ui/busy-button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";

import { catchConnectionLoss, formText } from "../../connection";
import { ConnectionLost } from "../../connection-lost";
import {
  type AddStudentFormState,
  EMPTY_ADD_STUDENT_FORM,
} from "../../student-forms";
import { StudentSlip, useSlipOnce } from "../../student-slip";

const text = ar.teacher.students;

/**
 * Adds a student to the class by first name. The server checks the name and
 * answers with what to fix, or with the new student's slip, which takes the
 * form's place until the teacher taps "Done".
 */
export function AddStudentForm({
  action,
  nameMaxLength,
}: {
  action: (
    previous: AddStudentFormState,
    formData: FormData,
  ) => Promise<AddStudentFormState>;
  nameMaxLength: number;
}) {
  const [state, formAction, pending] = useActionState(
    // A dropped connection keeps the name typed.
    catchConnectionLoss(action, (_, formData) => ({
      name: formText(formData, "name"),
    })),
    EMPTY_ADD_STUDENT_FORM,
  );
  const [slip, done] = useSlipOnce(state.slip);
  // The answer the teacher has edited the name since: its refusal was about
  // the name before the edit, so it's no longer shown. Every answer is a new
  // object, so the next refusal shows again.
  const [editedAnswer, setEditedAnswer] = useState<AddStudentFormState>();

  if (slip) return <StudentSlip slip={slip} onDone={done} />;

  // While the name is being checked again, the last refusal is no longer the
  // answer, so it's hidden until the new one arrives.
  const error = pending || editedAnswer === state ? undefined : state.error;
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="student-name">{text.nameLabel}</Label>
        <Input
          id="student-name"
          name="name"
          required
          autoComplete="off"
          maxLength={nameMaxLength}
          // React resets a form after its action; this puts back what was
          // typed when the server refused it.
          defaultValue={state.name}
          onChange={() => setEditedAnswer(state)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "student-name-error" : "student-name-hint"}
        />
        {error ? (
          <p id="student-name-error" className="text-sm text-destructive">
            {error === "name-taken" ? (
              <>
                {text.nameTaken.before}
                <bdi>{state.takenBy}</bdi>
                {text.nameTaken.after}
              </>
            ) : (
              text.errors[error]
            )}
          </p>
        ) : (
          <p id="student-name-hint" className="text-sm text-muted-foreground">
            {text.nameHint}
          </p>
        )}
      </div>
      <BusyButton type="submit" size="lg" busy={pending} className="self-start">
        {text.add}
      </BusyButton>
      <ConnectionLost state={state} pending={pending} />
    </form>
  );
}
