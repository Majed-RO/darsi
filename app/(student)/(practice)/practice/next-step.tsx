import type { UnitBundle } from "@/domain/content";
import type { Suggestion } from "@/domain/learning-path";
import { hashOf } from "@/domain/practice-address";
import { ar } from "@/messages/ar";

const text = ar.practice.nextStep;

/**
 * The one thing to do next in a unit, and why (domain/learning-path.ts): its
 * starting point, the skill being practised, or the next one. A suggestion,
 * never a lock: every skill stays open in the list.
 */
export function NextStep({
  unit,
  suggestion,
}: {
  unit: UnitBundle;
  suggestion: Suggestion | undefined;
}) {
  if (suggestion === undefined) return <p>{text.allKnown}</p>;

  const place = {
    curriculum: unit.curriculum,
    subject: unit.subject,
    grade: unit.grade,
  };
  if (suggestion.kind === "starting-point") {
    const { title, card } = ar.practice.startingPoint;
    return (
      <Card
        href={hashOf({ kind: "starting-point", place, unit: unit.unit })}
        title={suggestion.begun ? card.begun : title}
        about={card.about}
      />
    );
  }

  const titleOf = (id: string) =>
    unit.skills.find((skill) => skill.id === id)?.title ?? "";
  const onSkill = { place, unit: unit.unit, skill: suggestion.skill };
  if (suggestion.kind === "continue") {
    return (
      <Card
        // Straight to its questions: the student was practising them.
        href={hashOf({ kind: "practice", ...onSkill })}
        label={text.continue}
        title={titleOf(suggestion.skill)}
      />
    );
  }
  return (
    <Card
      href={hashOf({ kind: "lesson", ...onSkill })}
      label={text.next}
      title={titleOf(suggestion.skill)}
      about={
        suggestion.reason === "needed"
          ? `${text.reason.needed.before}${titleOf(suggestion.neededFor)}${text.reason.needed.after}`
          : text.reason[suggestion.reason]
      }
    />
  );
}

function Card({
  href,
  label,
  title,
  about,
}: {
  href: string;
  label?: string;
  title: string;
  about?: string;
}) {
  return (
    <a
      href={href}
      className="flex flex-col gap-1 rounded-xl border-2 border-primary p-4 hover:bg-muted"
    >
      {label && <span className="text-sm">{label}</span>}
      <span className="font-bold">{title}</span>
      {about && <span className="text-sm text-muted-foreground">{about}</span>}
    </a>
  );
}
