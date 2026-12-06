"use client";

import { useFormStatus } from "react-dom";

import { ar } from "@/messages/ar";
import { Button } from "@/ui/button";

/**
 * The delete form's button, disabled while the deletion runs. It's solid red:
 * the "destructive" style's red text on a pale red background is below the
 * contrast small text needs. The page's background color as text gives
 * enough contrast in both themes (white on the light theme's darker red,
 * near-black on the dark theme's lighter red).
 */
export function DeleteStudentButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      size="lg"
      disabled={pending}
      className="bg-destructive text-background hover:bg-destructive/90"
    >
      {ar.teacher.deleteStudent.confirm}
    </Button>
  );
}
