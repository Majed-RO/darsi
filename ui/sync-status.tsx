import { CircleCheck, CloudUpload, WifiOff } from "lucide-react";

import { ar } from "@/messages/ar";
import { arabicPluralForm } from "@/messages/plural";

import { NumberText } from "./number-text";

interface SyncStatusProps {
  /** Whether the phone has a network. */
  online: boolean;
  /** The current student's answers waiting to be sent; `undefined` if unknown. */
  waiting: number | undefined;
}

/**
 * The sync state, always on screen in the practice app: whether the phone is
 * offline, and how many answers are waiting to be sent. For example, offline
 * with three answers: "لا يوجد اتصال بالإنترنت" and "٣ إجابات بانتظار الإرسال".
 */
export function SyncStatus({ online, waiting }: SyncStatusProps) {
  return (
    // role="status": screen readers announce a change without moving focus.
    <p
      role="status"
      // One under the other, so that both fit beside the student's name.
      className="flex min-h-6 flex-col justify-center gap-1 text-sm text-muted-foreground"
    >
      {!online && (
        <span className="inline-flex items-center gap-1.5">
          <WifiOff aria-hidden="true" className="size-4" />
          {ar.sync.offline}
        </span>
      )}
      {waiting !== undefined && waiting > 0 && (
        <span className="inline-flex items-center gap-1.5">
          <CloudUpload aria-hidden="true" className="size-4" />
          <WaitingAnswers count={waiting} />
        </span>
      )}
      {online && waiting === 0 && (
        <span className="inline-flex items-center gap-1.5">
          <CircleCheck aria-hidden="true" className="size-4" />
          {ar.sync.allSent}
        </span>
      )}
    </p>
  );
}

/** "٣ إجابات بانتظار الإرسال": also on the sign-in page's list of students. */
export function WaitingAnswers({ count }: { count: number }) {
  const form = arabicPluralForm(count);
  // "إجابة واحدة" and "إجابتان" already say the number.
  const showNumber = form !== "one" && form !== "two";
  return (
    <span className="inline-flex gap-1">
      {showNumber && <NumberText value={count} />}
      {ar.sync.waiting[form]}
    </span>
  );
}
