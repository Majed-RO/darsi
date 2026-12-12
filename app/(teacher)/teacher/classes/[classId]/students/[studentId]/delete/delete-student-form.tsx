"use client";

import Link from "next/link";
import { useActionState } from "react";

import { ar } from "@/messages/ar";
import { BusyButton } from "@/ui/busy-button";

import {
  catchConnectionLoss,
  type ConnectionState,
} from "../../../../../connection";
import { ConnectionLost } from "../../../../../connection-lost";

const text = ar.teacher.deleteStudent;

/**
 * Deletes the student when the teacher confirms; the action then opens the
 * class page. The button is solid red: the "destructive" style's red text on
 * a pale red background is below the contrast small text needs. The page's
 * background color as text gives enough contrast in both themes (white on the
 * light theme's darker red, near-black on the dark theme's lighter red).
 */
export function DeleteStudentForm({
  action,
  cancelHref,
}: {
  action: () => Promise<void>;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState(
    catchConnectionLoss<ConnectionState, []>(async () => {
      await action();
      return {};
    }),
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <div className="flex gap-2">
        <BusyButton
          type="submit"
          size="lg"
          busy={pending}
          className="bg-destructive text-background hover:bg-destructive/90"
        >
          {text.confirm}
        </BusyButton>
        <Link
          href={cancelHref}
          className="inline-flex h-9 items-center px-2.5 text-sm font-medium underline-offset-4 hover:underline"
        >
          {text.cancel}
        </Link>
      </div>
      <ConnectionLost state={state} pending={pending} />
    </form>
  );
}
