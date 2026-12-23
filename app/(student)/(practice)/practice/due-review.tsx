import { History } from "lucide-react";

import type { UnitBundle } from "@/domain/content";
import { type DueReview, REVIEW_LENGTH } from "@/domain/mastery";
import { hashOf } from "@/domain/practice-address";
import { ar } from "@/messages/ar";

const text = ar.practice.review;

/**
 * The review that's due in a unit (domain/mastery.ts), as a small line that
 * opens it: an invitation beside the next step, never instead of it.
 */
export function DueReviewLink({
  unit,
  due,
}: {
  unit: UnitBundle;
  due: DueReview;
}) {
  const { before, after } = due.left < REVIEW_LENGTH ? text.oneLeft : text.due;
  const place = {
    curriculum: unit.curriculum,
    subject: unit.subject,
    grade: unit.grade,
  };
  return (
    <a
      href={hashOf({
        kind: "review",
        place,
        unit: unit.unit,
        skill: due.skill,
      })}
      className="flex min-h-12 items-center gap-3 rounded-xl border px-4 py-2 text-sm hover:bg-muted"
    >
      <History
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground"
      />
      <span>
        {before}
        {unit.skills.find((skill) => skill.id === due.skill)?.title}
        {after}
      </span>
    </a>
  );
}
