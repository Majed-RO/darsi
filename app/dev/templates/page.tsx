import misconceptionsJson from "@content/misconceptions.json";
import patternsJson from "@content/patterns.json";
import { skillTemplates } from "@content/templates";
import unitsJson from "@content/units.json";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";

import { type Line, type UnitBundle, unitBundleSchema } from "@/domain/content";
import { patternLibrariesSchema } from "@/domain/exercise-pattern";
import type { ItemText } from "@/domain/item";
import { findEntry } from "@/domain/library";
import {
  type MisconceptionLibrary,
  misconceptionLibrariesSchema,
  reviewSkills,
} from "@/domain/misconception-library";
import { ar } from "@/messages/ar";
import { ItemTextView, LessonBlocks, LessonLine } from "@/ui/lesson-content";
import { Loading } from "@/ui/loading";
import { MathText } from "@/ui/math-text";
import { NumberText } from "@/ui/number-text";

import { Contents, CONTENTS_ID, libraryName, ToContents } from "./contents";
import { OpenFromHash } from "./open-from-hash";
import { Id, Section, Tag } from "./parts";
import {
  PatternLibraryReview,
  SkillPurposes,
  TemplatePattern,
} from "./pattern-review";
import {
  builtSkillTitle,
  type CheckedSkill,
  checkedSkills,
  type CheckedTemplate,
  entryLine,
  type Example,
  example,
  exampleSeeds,
  firstSeed,
  librarySectionId,
  nextFirstSeed,
  purposeMix,
  type ShownAnswer,
  skillPartId,
  skillSectionId,
  skillTitle,
  templatePartId,
  templatesFollowing,
  templatesOfSkill,
} from "./review";

export const metadata: Metadata = { title: ar.dev.templates.title };

const text = ar.dev.templates;

const units = z.array(unitBundleSchema).parse(unitsJson);

const libraries = misconceptionLibrariesSchema.parse(misconceptionsJson);

const patternLibraries = patternLibrariesSchema.parse(patternsJson);

/** What the page shows beside a misconception: its library entry's. */
type ShownEntry = { title: Line; review: string[] };

type SearchParams = PageProps<"/dev/templates">["searchParams"];

// The template review page (ADR 007): every built skill's lesson and item
// templates, with a few items of each and all their texts, drawn as a student
// sees them, then each subject's misconception library and exercise pattern
// library. It opens on a table of contents, and each skill and library is a
// section that opens on demand; the address's `#` names the open one, so the
// reviewer's place survives a reload. Only `pnpm dev` serves it; every
// production build, previews included, answers 404. Editing a templates.ts
// shows here at once, since the page imports the content's own files; a
// library's edit shows after `pnpm content:build`.
export default function TemplatesPage({
  searchParams,
}: PageProps<"/dev/templates">) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6 lg:max-w-6xl">
      <h1 className="text-2xl font-bold">{text.title}</h1>
      <p className="text-muted-foreground">{text.devOnly}</p>
      <Suspense fallback={<Loading />}>
        <Review searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Review({ searchParams }: { searchParams: SearchParams }) {
  const first = firstSeed((await searchParams).from);
  const seeds = exampleSeeds(first);
  const nextFirst = nextFirstSeed(first);
  const skills = checkedSkills(skillTemplates, units, patternLibraries);
  return (
    <>
      <OpenFromHash contentsId={CONTENTS_ID} />
      <ToContents />
      <p className="flex flex-wrap items-center gap-3">
        <span>
          {text.seeds} <NumberText value={first} />
        </span>
        {/*
         * A full page load, like each skill's: `OpenFromHash` adds the open
         * section after `#`, so it opens again after it.
         */}
        <a
          href={`?from=${nextFirst}`}
          data-keep-place
          className="underline underline-offset-4"
        >
          {text.otherExamples}
        </a>
      </p>
      {/* On a wide screen, the contents stay in a column beside the rest. */}
      <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start lg:gap-8">
        <Contents
          units={units}
          skills={skills}
          misconceptionLibraries={libraries}
          patternLibraries={patternLibraries}
        />
        <div className="flex min-w-0 flex-col gap-6">
          <Sections skills={skills} seeds={seeds} nextFirst={nextFirst} />
        </div>
      </div>
    </>
  );
}

/** Every unit's skills, then the subjects' libraries, each a section. */
function Sections({
  skills,
  seeds,
  nextFirst,
}: {
  skills: readonly CheckedSkill[];
  seeds: number[];
  nextFirst: number;
}) {
  return (
    <>
      {units.map((unit) => (
        <UnitReview
          key={unitKey(unit)}
          unit={unit}
          skills={skills}
          seeds={seeds}
          nextFirst={nextFirst}
        />
      ))}
      {libraries.map((library) => (
        <LibraryReview key={libraryName(library)} library={library} />
      ))}
      {patternLibraries.map((library) => (
        <PatternLibraryReview
          key={libraryName(library)}
          id={librarySectionId("patterns", library)}
          name={libraryName(library)}
          library={library}
          skillTitleOf={(skill) => builtSkillTitle(units, library, skill)}
          misconceptionOf={(id) => {
            const entry = findEntry(libraries, library, id);
            return entry ? <LessonLine line={entryLine(entry.title)} /> : id;
          }}
          templatesOf={(pattern) =>
            templatesFollowing(skills, library, pattern)
          }
        />
      ))}
    </>
  );
}

const unitKey = (unit: UnitBundle) =>
  `${unit.curriculum}/${unit.subject}/${unit.grade}/${unit.unit}`;

/**
 * Below the sticky summary of the open section: what a link inside a section
 * lands on keeps this much room above it, while the page scrolls to it on its
 * own. `OpenFromHash` then measures the summary, which a long title makes
 * taller, and keeps room for all of it.
 */
const BELOW_SUMMARY = "scroll-mt-20";

function UnitReview({
  unit,
  skills,
  seeds,
  nextFirst,
}: {
  unit: UnitBundle;
  skills: readonly CheckedSkill[];
  seeds: number[];
  /** The first seed of the next examples. */
  nextFirst: number;
}) {
  const titleOf = (skill: string) => skillTitle(units, unit, skill);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        {unit.title}
        {!unit.published && <Tag>{ar.practice.subject.draft}</Tag>}
      </h2>
      {unit.skills.map((skill, index) => {
        const templates = templatesOfSkill(skills, unit, skill.id);
        const refused = templates.filter(
          ({ problems }) => problems.length > 0,
        ).length;
        const id = skillSectionId(unit, skill.id);
        const previous = unit.skills[index - 1];
        const next = unit.skills[index + 1];
        const entryOf = (id: string): ShownEntry | undefined => {
          const entry = findEntry(libraries, unit, id);
          return (
            entry && {
              title: entryLine(entry.title),
              review: reviewSkills(entry, skill.id).map(titleOf),
            }
          );
        };
        const mix = purposeMix(templates);
        return (
          <Section
            key={skill.id}
            id={id}
            summary={
              <>
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-medium">
                  <NumberText value={index + 1} />
                </span>
                <h3 className="flex-1 text-lg font-bold">{skill.title}</h3>
                <Tag>
                  {text.templateCount} <NumberText value={templates.length} />
                </Tag>
                {refused > 0 && (
                  <span className="shrink-0 text-sm text-destructive">
                    {text.refusedCount} <NumberText value={refused} />
                  </span>
                )}
              </>
            }
          >
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="text-muted-foreground">{text.inThisSkill}</span>
              <a
                href={`#${skillPartId(id, "lesson")}`}
                className="underline underline-offset-4"
              >
                {text.lesson}
              </a>
              {skill.anotherWay && (
                <a
                  href={`#${skillPartId(id, "another-way")}`}
                  className="underline underline-offset-4"
                >
                  {text.anotherWay}
                </a>
              )}
              {templates.map(({ template }) => (
                <a
                  key={template.id}
                  href={`#${templatePartId(id, template.id)}`}
                  className="underline underline-offset-4"
                >
                  <Id>{template.id}</Id>
                </a>
              ))}
            </p>
            {mix && <SkillPurposes mix={mix} />}
            <details id={skillPartId(id, "lesson")} className={BELOW_SUMMARY}>
              <summary className="cursor-pointer font-medium">
                {text.lesson}
              </summary>
              <div className="mt-2 flex flex-col gap-3 leading-loose">
                <p className="rounded-lg bg-muted p-3">
                  <strong className="me-1">
                    {ar.practice.lesson.objective}
                  </strong>
                  <LessonLine line={skill.lesson.objective} />
                </p>
                <LessonBlocks blocks={skill.lesson.body} />
                <Part title={ar.practice.lesson.check}>
                  <p>
                    <LessonLine line={skill.lesson.check.question} />
                  </p>
                  <p>
                    <strong className="me-1">{text.answer}</strong>
                    <LessonLine line={skill.lesson.check.answer} />
                  </p>
                </Part>
              </div>
            </details>
            {skill.anotherWay && (
              <details
                id={skillPartId(id, "another-way")}
                className={BELOW_SUMMARY}
              >
                <summary className="cursor-pointer font-medium">
                  {text.anotherWay}
                </summary>
                <div className="mt-2 flex flex-col gap-3 leading-loose">
                  <LessonBlocks blocks={skill.anotherWay} />
                </div>
              </details>
            )}
            {templates.map((checked) => (
              <TemplateReview
                key={checked.template.id}
                id={templatePartId(id, checked.template.id)}
                checked={checked}
                seeds={seeds}
                entryOf={entryOf}
              />
            ))}
            <div className="flex flex-col gap-1 border-t pt-3 text-sm">
              {/* A full page load, so the section opens again after it. */}
              <a
                href={`?from=${nextFirst}#${id}`}
                className="underline underline-offset-4"
              >
                {text.otherExamples}
              </a>
              {previous && (
                <SkillLink
                  label={text.previousSkill}
                  id={skillSectionId(unit, previous.id)}
                  title={previous.title}
                />
              )}
              {next && (
                <SkillLink
                  label={text.nextSkill}
                  id={skillSectionId(unit, next.id)}
                  title={next.title}
                />
              )}
            </div>
          </Section>
        );
      })}
    </section>
  );
}

function SkillLink({
  label,
  id,
  title,
}: {
  label: string;
  id: string;
  title: string;
}) {
  return (
    <p>
      <span className="me-1 text-muted-foreground">{label}</span>
      <a href={`#${id}`} className="underline underline-offset-4">
        {title}
      </a>
    </p>
  );
}

function TemplateReview({
  id,
  checked,
  seeds,
  entryOf,
}: {
  id: string;
  checked: CheckedTemplate;
  seeds: number[];
  entryOf: (id: string) => ShownEntry | undefined;
}) {
  const { template } = checked;
  return (
    <article
      id={id}
      className={`flex flex-col gap-3 rounded-lg bg-muted/40 p-3 ${BELOW_SUMMARY}`}
    >
      <h4 className="flex flex-wrap items-center gap-2 font-bold">
        <bdi dir="ltr">
          <code>{template.id}</code>
        </bdi>
        <Tag>
          {text.level} <NumberText value={template.level} />
        </Tag>
        <Tag>{template.reviewed ? text.reviewed : text.notReviewed}</Tag>
      </h4>
      <TemplatePattern checked={checked} />
      {seeds.map((seed) => (
        <ExampleReview
          key={seed}
          example={example(template, seed)}
          entryOf={entryOf}
        />
      ))}
    </article>
  );
}

function ExampleReview({
  example,
  entryOf,
}: {
  example: Example;
  entryOf: (id: string) => ShownEntry | undefined;
}) {
  // Only the misconceptions whose message a student can see on this item are
  // shown as feedback; the others are listed apart, with the reason.
  const misconceptions = example.ok ? example.misconceptions : [];
  const shown = misconceptions.filter((m) => m.shows.kind === "message");
  const notShown = misconceptions.filter((m) => m.shows.kind !== "message");
  return (
    <div className="flex flex-col gap-2 border-t pt-3 leading-loose">
      <p className="text-sm text-muted-foreground">
        {text.example} <NumberText value={example.seed} />
      </p>
      {example.ok ? (
        <>
          <div>
            <strong className="me-1">{text.question}</strong>
            <ItemTextView text={example.question} />
          </div>
          {example.options && (
            <div>
              <strong>{text.options}</strong>
              <ul className="list-disc ps-6">
                {example.options.map((option, index) => (
                  <li key={index}>
                    <LessonLine line={option.text} />
                    {option.correct && (
                      <span className="ms-2">{text.correct}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p>
            <strong className="me-1">{text.answer}</strong>
            <AnswerText answer={example.answer} />
          </p>
          {shown.length > 0 && (
            <Part title={text.misconceptions}>
              <ul className="flex list-disc flex-col gap-1 ps-6">
                {shown.map((m) => {
                  const entry = entryOf(m.id);
                  return (
                    <li key={m.id}>
                      <bdi dir="ltr">
                        <code>{m.id}</code>
                      </bdi>
                      {entry && (
                        <strong className="ms-2">
                          <LessonLine line={entry.title} />
                        </strong>
                      )}
                      <br />
                      {text.wrongAnswer} <AnswerText answer={m.answer} />
                      <br />
                      <ItemTextView text={m.message} />
                      {entry && entry.review.length > 0 && (
                        <>
                          <br />
                          {text.suggestsReview}{" "}
                          {entry.review.join(ar.common.separator)}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Part>
          )}
          {notShown.length > 0 && (
            <div className="text-sm text-muted-foreground">
              <strong>{text.notShown}</strong>
              <ul className="flex list-disc flex-col gap-1 ps-6">
                {notShown.map((m) => (
                  <li key={m.id}>
                    <Id>{m.id}</Id>
                    <span className="ms-2">
                      {m.shows.kind === "shared" ? (
                        <>
                          {text.wrongAnswer} <AnswerText answer={m.answer} />
                          {ar.common.separator}
                          {text.notShownBecause.shared}{" "}
                          {m.shows.with.join(ar.common.separator)}
                        </>
                      ) : (
                        text.notShownBecause.rightAnswer
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Part title={text.hints}>
            <Steps texts={example.hints} />
          </Part>
          <Part title={text.solution}>
            <Steps texts={example.solution} />
          </Part>
        </>
      ) : (
        <p className="text-destructive">
          {text.broken}{" "}
          <bdi dir="ltr">
            <code>{example.problem}</code>
          </bdi>
        </p>
      )}
    </div>
  );
}

/** Every entry of a subject's misconception library, with all its texts. */
function LibraryReview({ library }: { library: MisconceptionLibrary }) {
  return (
    <Section
      id={librarySectionId("misconceptions", library)}
      summary={
        <h2 className="flex flex-1 flex-wrap items-center gap-2 text-xl font-bold">
          {text.library}
          <span className="text-base">
            <Id>{libraryName(library)}</Id>
          </span>
        </h2>
      }
    >
      {library.entries.map((entry) => (
        <article
          key={entry.id}
          className="flex flex-col gap-2 rounded-xl border p-4 leading-loose"
        >
          <h3 className="flex flex-wrap items-center gap-2 font-bold">
            <bdi dir="ltr">
              <code>{entry.id}</code>
            </bdi>
            <Tag>{entry.reviewed ? text.reviewed : text.notReviewed}</Tag>
            <Tag>{text.source[entry.source]}</Tag>
            {entry.retired && <Tag>{text.retired}</Tag>}
          </h3>
          <p className="font-bold">
            <LessonLine line={entryLine(entry.title)} />
          </p>
          <p>
            <strong className="me-1">{text.belief}</strong>
            <LessonLine line={entryLine(entry.belief)} />
          </p>
          {entry.review.length > 0 && (
            <p>
              {text.suggestsReview}{" "}
              {entry.review
                .map((skill) => skillTitle(units, library, skill))
                .join(ar.common.separator)}
            </p>
          )}
        </article>
      ))}
    </Section>
  );
}

function AnswerText({ answer }: { answer: ShownAnswer }) {
  switch (answer.kind) {
    case "number":
      return <NumberText value={answer.value} />;
    case "compare":
      return (
        <MathText tokens={[{ type: "operator", operator: answer.sign }]} />
      );
    case "true-false":
      return answer.value ? text.true : text.false;
    case "choice":
      return <LessonLine line={answer.option} />;
  }
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <strong>{title}</strong>
      {children}
    </div>
  );
}

function Steps({ texts }: { texts: readonly ItemText[] }) {
  return (
    <ol className="flex list-[arabic-indic] flex-col gap-1 ps-6">
      {texts.map((text, index) => (
        <li key={index}>
          <ItemTextView text={text} />
        </li>
      ))}
    </ol>
  );
}
