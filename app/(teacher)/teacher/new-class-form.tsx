"use client";

import { useActionState } from "react";

import { ar } from "@/messages/ar";
import { BusyButton } from "@/ui/busy-button";
import { Input } from "@/ui/input";
import { Label } from "@/ui/label";
import { NativeSelect, NativeSelectOption } from "@/ui/native-select";

import { createClassAction } from "./actions";
import { EMPTY_NEW_CLASS_FORM } from "./class-forms";
import { catchConnectionLoss, formText } from "./connection";
import { ConnectionLost } from "./connection-lost";

const text = ar.teacher.classes;

// A dropped connection keeps what was typed and chosen.
const createClass = catchConnectionLoss(createClassAction, (_, formData) => ({
  values: {
    name: formText(formData, "name"),
    grade: formText(formData, "grade"),
  },
  errors: [],
}));

/**
 * The form for a new class: a name and a grade. The server checks it
 * (noValidate) and returns what to fix; a created class opens at once.
 */
export function NewClassForm({ nameMaxLength }: { nameMaxLength: number }) {
  const [state, formAction, pending] = useActionState(
    createClass,
    EMPTY_NEW_CLASS_FORM,
  );
  const nameError = state.errors.includes("name");
  const gradeError = state.errors.includes("grade");

  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="class-name">{text.nameLabel}</Label>
        <Input
          id="class-name"
          name="name"
          required
          autoComplete="off"
          maxLength={nameMaxLength}
          placeholder={text.namePlaceholder}
          // React resets a form after its action; this puts back what was
          // typed when the server refused it.
          defaultValue={state.values.name}
          aria-invalid={nameError || undefined}
          aria-describedby={nameError ? "class-name-error" : undefined}
        />
        {nameError && (
          <p id="class-name-error" className="text-sm text-destructive">
            {text.errors.name}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="class-grade">{text.gradeLabel}</Label>
        <NativeSelect
          id="class-grade"
          name="grade"
          required
          className="w-full"
          // Unlike a text field, a select takes its default only when it
          // first appears, and the form's reset returns to that. A new key
          // builds it again, with the grade the server sent back.
          key={state.values.grade}
          defaultValue={state.values.grade}
          aria-invalid={gradeError || undefined}
          aria-describedby={gradeError ? "class-grade-error" : undefined}
        >
          <NativeSelectOption value="" disabled>
            {text.gradePlaceholder}
          </NativeSelectOption>
          {ar.grades.map((name, index) => (
            <NativeSelectOption key={name} value={index + 1}>
              {name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {gradeError && (
          <p id="class-grade-error" className="text-sm text-destructive">
            {text.errors.grade}
          </p>
        )}
      </div>
      <BusyButton type="submit" size="lg" busy={pending} className="self-start">
        {text.create}
      </BusyButton>
      <ConnectionLost state={state} pending={pending} />
    </form>
  );
}
