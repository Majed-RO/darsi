"use client";

import { useActionState } from "react";

import { ar } from "@/messages/ar";
import { BusyButton } from "@/ui/busy-button";
import { Label } from "@/ui/label";
import { NativeSelect, NativeSelectOption } from "@/ui/native-select";

import type { AddSubjectFormState } from "../../class-forms";
import { catchConnectionLoss, formText } from "../../connection";
import { ConnectionLost } from "../../connection-lost";

const text = ar.teacher.class;

export type ContentChoice = { value: string; label: string };

/**
 * Adds a subject to the class, chosen from the content the class doesn't
 * have yet. The action has the class's ID bound to it by the page.
 */
export function AddSubjectForm({
  action,
  choices,
}: {
  action: (
    previous: AddSubjectFormState,
    formData: FormData,
  ) => Promise<AddSubjectFormState>;
  choices: ContentChoice[];
}) {
  const [state, formAction, pending] = useActionState(
    // A dropped connection keeps the subject chosen.
    catchConnectionLoss<AddSubjectFormState, [FormData]>(
      action,
      (_, formData) => ({ content: formText(formData, "content") }),
    ),
    {},
  );

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="subject-content">{text.subjectLabel}</Label>
        <NativeSelect
          id="subject-content"
          name="content"
          required
          className="w-full"
          // A select takes its default only when it first appears, and the
          // form's reset returns to that; a new key builds it again with the
          // choice kept (none after an answer from the server).
          key={state.content ?? ""}
          defaultValue={state.content ?? ""}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "subject-content-error" : undefined}
        >
          <NativeSelectOption value="" disabled>
            {text.subjectPlaceholder}
          </NativeSelectOption>
          {choices.map(({ value, label }) => (
            <NativeSelectOption key={value} value={value}>
              {label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {state.error && (
          <p id="subject-content-error" className="text-sm text-destructive">
            {text.errors[state.error]}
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
