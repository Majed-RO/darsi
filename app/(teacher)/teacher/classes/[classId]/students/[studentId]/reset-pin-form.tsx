"use client";

import { useActionState, useLayoutEffect, useState } from "react";

import { ar } from "@/messages/ar";
import { BusyButton } from "@/ui/busy-button";
import { Button } from "@/ui/button";

import { catchConnectionLoss } from "../../../../connection";
import { ConnectionLost } from "../../../../connection-lost";
import type { ResetPinFormState } from "../../../../student-forms";
import { StudentSlip, useSlipOnce } from "../../../../student-slip";

const text = ar.teacher.student;

/**
 * Resets the student's PIN, after the teacher confirms: the student's own PIN
 * stops working. The answer's slip, with the new temporary PIN, takes the
 * form's place until the teacher taps "Done".
 */
export function ResetPinForm({
  action,
}: {
  action: () => Promise<ResetPinFormState>;
}) {
  const [state, formAction, pending] = useActionState(
    catchConnectionLoss<ResetPinFormState, []>(action, () => ({})),
    {},
  );
  const [slip, done] = useSlipOnce(state.slip);
  const [confirming, setConfirming] = useState(false);
  // A question left open isn't kept for the next visit to the page.
  useLayoutEffect(() => () => setConfirming(false), []);

  if (slip) {
    return (
      <StudentSlip
        slip={slip}
        onDone={() => {
          done();
          setConfirming(false);
        }}
      />
    );
  }
  if (!confirming) {
    return (
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => setConfirming(true)}
        className="self-start"
      >
        {text.reset}
      </Button>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p>{text.resetConfirm}</p>
      <div className="flex gap-2">
        <BusyButton type="submit" size="lg" busy={pending}>
          {text.resetYes}
        </BusyButton>
        <Button
          type="button"
          variant="ghost"
          size="lg"
          onClick={() => setConfirming(false)}
        >
          {text.cancel}
        </Button>
      </div>
      <ConnectionLost state={state} pending={pending} />
    </form>
  );
}
