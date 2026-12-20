import { ArrowUp } from "lucide-react";

import type { UnitBundle } from "@/domain/content";
import { ar } from "@/messages/ar";
import { NumberText } from "@/ui/number-text";

import { Id, Tag } from "./parts";
import {
  type CheckedSkill,
  librarySectionId,
  skillSectionId,
  type SubjectPlace,
  templatesOfSkill,
} from "./review";

// The template review page's table of contents: every unit's skills, each
// with how many templates it has, and the subjects' libraries, each a link
// to its section, which `OpenFromHash` opens.

const text = ar.dev.templates;

/** The ID of the table of contents, which the way back to it names. */
export const CONTENTS_ID = "contents";

/**
 * A link of the contents. `OpenFromHash` marks the open section's link as
 * the current location, which shows it highlighted.
 */
const CURRENT_LINK =
  "rounded-sm underline-offset-4 hover:underline aria-[current=location]:bg-muted aria-[current=location]:font-bold";

export function Contents({
  units,
  skills,
  misconceptionLibraries,
  patternLibraries,
}: {
  units: readonly UnitBundle[];
  skills: readonly CheckedSkill[];
  misconceptionLibraries: readonly SubjectPlace[];
  patternLibraries: readonly SubjectPlace[];
}) {
  return (
    <nav
      id={CONTENTS_ID}
      aria-labelledby={`${CONTENTS_ID}-title`}
      className="flex scroll-mt-2 flex-col gap-4 rounded-xl border p-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
    >
      <h2 id={`${CONTENTS_ID}-title`} className="text-xl font-bold">
        {text.contents}
      </h2>
      {units.map((unit) => (
        <section
          key={`${unit.curriculum}/${unit.subject}/${unit.grade}/${unit.unit}`}
          className="flex flex-col gap-2"
        >
          <h3 className="flex items-center gap-2 font-bold">
            {unit.title}
            {!unit.published && <Tag>{ar.practice.subject.draft}</Tag>}
          </h3>
          <ol className="flex list-[arabic-indic] flex-col gap-1 ps-6">
            {unit.skills.map((skill) => {
              const templates = templatesOfSkill(skills, unit, skill.id);
              const refused = templates.filter(
                ({ problems }) => problems.length > 0,
              ).length;
              return (
                <li key={skill.id}>
                  <a
                    href={`#${skillSectionId(unit, skill.id)}`}
                    className={CURRENT_LINK}
                  >
                    {skill.title}
                  </a>
                  <span className="ms-2 text-sm whitespace-nowrap text-muted-foreground">
                    {text.templateCount} <NumberText value={templates.length} />
                  </span>
                  {refused > 0 && (
                    <span className="ms-2 text-sm whitespace-nowrap text-destructive">
                      {text.refusedCount} <NumberText value={refused} />
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      <ul className="flex flex-col gap-1">
        {misconceptionLibraries.map((library) => (
          <LibraryLink
            key={`misconceptions/${libraryName(library)}`}
            id={librarySectionId("misconceptions", library)}
            title={text.library}
            name={libraryName(library)}
          />
        ))}
        {patternLibraries.map((library) => (
          <LibraryLink
            key={`patterns/${libraryName(library)}`}
            id={librarySectionId("patterns", library)}
            title={text.patterns.library}
            name={libraryName(library)}
          />
        ))}
      </ul>
    </nav>
  );
}

export const libraryName = (library: SubjectPlace) =>
  `${library.curriculum}/${library.subject}`;

function LibraryLink({
  id,
  title,
  name,
}: {
  id: string;
  title: string;
  name: string;
}) {
  return (
    <li className="flex flex-wrap items-center gap-2 font-bold">
      <a href={`#${id}`} className={CURRENT_LINK}>
        {title}
      </a>
      <span className="text-sm font-normal">
        <Id>{name}</Id>
      </span>
    </li>
  );
}

/**
 * The way back to the contents, always at the bottom of the screen, on the
 * reading side: Next.js's development badge takes the other corner. A wide
 * screen keeps the contents in view, so it needs none.
 */
export function ToContents() {
  return (
    <a
      href={`#${CONTENTS_ID}`}
      aria-label={text.toContents}
      title={text.toContents}
      className="fixed start-4 bottom-4 z-20 flex size-11 items-center justify-center rounded-full border bg-background shadow-md lg:hidden"
    >
      <ArrowUp aria-hidden="true" className="size-5" />
    </a>
  );
}
