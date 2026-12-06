"use client";

import { useFormStatus } from "react-dom";

import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

/** The delete form's button, disabled while the deletion runs. */
export function DeleteStudentButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="destructive" size="lg" disabled={pending}>
      {ar.teacher.deleteStudent.confirm}
    </Button>
  );
}
