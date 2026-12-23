"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import type { UnitBundle } from "@/domain/content";
import {
  MASTERY_RIGHT,
  MASTERY_WINDOW,
  type UnitProgress,
} from "@/domain/mastery";
import { hashOf } from "@/domain/practice-address";
import { ar } from "@/messages/ar";
import { NumberText } from "@/ui/number-text";
import { type SkillState, SkillStateIcon } from "@/ui/skill-state-icon";

import { Tag } from "./screen-parts";

// A unit's skills with where the student is in each. The state is an icon at
// the start of the row, always in the same place, so the column can be read
// at a glance; tapping it says what it means, inside the row.

const states = ar.practice.skillState;

/** The states in the order the explanation lists them. */
const STATES: readonly SkillState[] = [
  "not-started",
  "practising",
  "mastered",
  "passed",
  "assumed",
];

export function SkillList({
  unit,
  skills,
}: {
  unit: UnitBundle;
  skills: UnitProgress["skills"];
}) {
  /** The skill whose state is explained: one at a time. */
  const [open, setOpen] = useState<string>();
  return (
    <ol className="flex flex-col gap-2">
      {unit.skills.map((skill) => (
        <SkillRow
          key={skill.id}
          unit={unit}
          skill={skill}
          state={skills.get(skill.id)?.state ?? "not-started"}
          open={open === skill.id}
          onToggle={() => setOpen(open === skill.id ? undefined : skill.id)}
        />
      ))}
    </ol>
  );
}

function SkillRow({
  unit,
  skill,
  state,
  open,
  onToggle,
}: {
  unit: UnitBundle;
  skill: UnitBundle["skills"][number];
  state: SkillState;
  open: boolean;
  onToggle: () => void;
}) {
  const { curriculum, subject, grade } = unit;
  const id = `state-${unit.unit}-${skill.id}`;
  return (
    <li className="rounded-lg border">
      <div className="flex items-stretch">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          // The state in words, for whoever can't see the icon.
          aria-label={states[state].title}
          onClick={onToggle}
          className="flex w-12 shrink-0 cursor-pointer items-center justify-center rounded-s-lg outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <SkillStateIcon state={state} />
        </button>
        <a
          href={hashOf({
            kind: "lesson",
            place: { curriculum, subject, grade },
            unit: unit.unit,
            skill: skill.id,
          })}
          className="flex min-h-12 flex-1 items-center justify-between gap-3 rounded-e-lg py-3 ps-1 pe-3 hover:bg-muted"
        >
          {skill.title}
          {skill.kind === "prerequisite" && (
            <Tag>{ar.practice.subject.earlierGrade}</Tag>
          )}
        </a>
      </div>
      {open && (
        <div id={id} className="border-t p-3 text-sm leading-relaxed">
          <StateText state={state} />
          <p className="mt-2 text-xs text-muted-foreground">
            {ar.practice.openLesson}
          </p>
        </div>
      )}
    </li>
  );
}

function StateText({ state }: { state: SkillState }) {
  const { title, text } = states[state];
  return (
    <>
      <p className="font-bold">{title}</p>
      <p>{text}</p>
    </>
  );
}

/** What the five icons mean, and when a skill is mastered; opens on a tap. */
export function IconsExplained() {
  const { title, rule } = ar.practice.icons;
  return (
    <details className="group text-sm">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1 underline underline-offset-4 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground group-open:rotate-180"
        />
      </summary>
      <div className="mt-3 flex flex-col gap-3 rounded-lg bg-muted p-3 leading-relaxed">
        <ul className="flex flex-col gap-3">
          {STATES.map((state) => (
            <li key={state} className="flex gap-3">
              <SkillStateIcon state={state} />
              <div>
                <StateText state={state} />
              </div>
            </li>
          ))}
        </ul>
        <p className="border-t pt-3">
          {rule.before} <NumberText value={MASTERY_RIGHT} /> {rule.ofLast}{" "}
          <NumberText value={MASTERY_WINDOW} /> {rule.after}
        </p>
      </div>
    </details>
  );
}
