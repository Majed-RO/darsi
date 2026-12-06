"use client";

import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { formatSignInCode } from "@/domain/sign-in-code";
import { ar } from "@/messages/ar";
import { studentSignInLink } from "@/server/auth/routes";
import type { Slip } from "@/server/students/students";
import { Button } from "@/ui/button";
import { CodeText } from "@/ui/code-text";
import { QrCode } from "@/ui/qr-code";

const text = ar.teacher.slip;

/**
 * Shows a slip from a form's answer until the teacher taps "Done", and never
 * again: not when the teacher comes back to the page either. Next.js keeps a
 * page the teacher leaves, hidden, with its state. The effect below runs when
 * the page is shown and when it's hidden, before the screen is drawn: a slip
 * on screen when the teacher leaves, or one that arrived while the page was
 * hidden (a reset still running when the teacher left), is never shown.
 */
export function useSlipOnce(
  slip: Slip | undefined,
): [shown: Slip | undefined, done: () => void] {
  const [hidden, setHidden] = useState<Slip>();
  const latest = useRef(slip);
  useLayoutEffect(() => {
    latest.current = slip;
  });
  useLayoutEffect(() => {
    // Declared after the effect above, so it reads the newest slip.
    setHidden(latest.current);
    return () => setHidden(latest.current);
  }, []);
  return [slip !== hidden ? slip : undefined, () => setHidden(slip)];
}

// The page's origin, read in the browser. The slip appears only after a form
// answer, in the browser, so the server's empty value is never shown.
const noSubscription = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => "";

/**
 * What the teacher hands to the student: the first name, the sign-in code,
 * the temporary PIN, and the code again as a QR code and a link that open the
 * PIN screen. Codes and PINs use Western digits (ADR 011).
 */
export function StudentSlip({
  slip,
  onDone,
}: {
  slip: Slip;
  onDone: () => void;
}) {
  const origin = useSyncExternalStore(
    noSubscription,
    browserOrigin,
    serverOrigin,
  );
  const link = studentSignInLink(origin, slip.signInCode);

  return (
    <section
      aria-labelledby="slip-title"
      className="flex flex-col gap-4 rounded-lg border-2 p-4"
    >
      <h2 id="slip-title" className="text-xl font-bold">
        {text.title}
      </h2>
      <p className="text-2xl font-bold">
        <bdi>{slip.displayName}</bdi>
      </p>
      <dl className="grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-2">
        <dt className="text-muted-foreground">{text.code}</dt>
        <dd>
          <CodeText
            value={formatSignInCode(slip.signInCode)}
            className="text-2xl font-bold"
          />
        </dd>
        <dt className="text-muted-foreground">{text.pin}</dt>
        <dd>
          <CodeText value={slip.temporaryPin} className="text-2xl font-bold" />
        </dd>
      </dl>
      <p>{text.scan}</p>
      <QrCode
        value={link}
        label={text.qrLabel}
        className="size-48 self-center"
      />
      <p className="text-sm break-all" dir="ltr">
        {link}
      </p>
      <p className="font-medium">{text.once}</p>
      <Button type="button" size="lg" onClick={onDone} className="self-start">
        {text.done}
      </Button>
    </section>
  );
}
