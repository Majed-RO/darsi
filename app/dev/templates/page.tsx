import misconceptionsJson from "@content/misconceptions.json";
import patternsJson from "@content/patterns.json";
import { skillTemplates } from "@content/templates";
import unitsJson from "@content/units.json";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { type ReactNode, Suspense } from "react";
import { z } from "zod";

import {
  type Line,
  samePlace,
  type UnitBundle,
  unitBundleSchema,
} from "@/domain/content";
import {
  type ExercisePattern,
  patternLibrariesSchema,
} from "@/domain/exercise-pattern";
import type { ItemTemplate, ItemText } from "@/domain/item";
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

import { Tag } from "./parts";
import {
  PatternLibraryReview,
  SkillPurposes,
  TemplatePattern,
} from "./pattern-review";
import {
  builtSkillTitle,
  entryLine,
  type Example,
  example,
  exampleSeeds,
  firstSeed,
  nextFirstSeed,
  purposeMix,
  type ShownAnswer,
  skillTitle,
  type SubjectPlace,
  templatesFollowing,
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
// library. Only `pnpm dev` serves it; every production build, previews
// included, answers 404. Editing a templates.ts shows here at once, since the
// page imports the content's own files; a library's edit shows after
// `pnpm content:build`.
export default function TemplatesPage({
  searchParams,
}: PageProps<"/dev/templates">) {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 p-6">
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
  return (
    <>
      <p className="flex flex-wrap items-center gap-3">
        <span>
          {text.seeds} <NumberText value={first} />
        </span>
        <Link
          href={`/dev/templates?from=${nextFirstSeed(first)}`}
          className="underline underline-offset-4"
        >
          {text.otherExamples}
        </Link>
      </p>
      {units.map((unit) => (
        <UnitReview key={unitKey(unit)} unit={unit} seeds={seeds} />
      ))}
      {libraries.map((library) => (
        <LibraryReview key={libraryName(library)} library={library} />
      ))}
      {patternLibraries.map((library) => (
        <PatternLibraryReview
          key={libraryName(library)}
          name={libraryName(library)}
          library={library}
          skillTitleOf={(skill) => builtSkillTitle(units, library, skill)}
          misconceptionOf={(id) => {
            const entry = findEntry(libraries, library, id);
            return entry ? <LessonLine line={entryLine(entry.title)} /> : id;
          }}
          templatesOf={(pattern) =>
            templatesFollowing(skillTemplates, library, pattern)
          }
        />
      ))}
    </>
  );
}

const libraryName = (library: SubjectPlace) =>
  `${library.curriculum}/${library.subject}`;

const unitKey = (unit: UnitBundle) =>
  `${unit.curriculum}/${unit.subject}/${unit.grade}/${unit.unit}`;

function UnitReview({ unit, seeds }: { unit: UnitBundle; seeds: number[] }) {
  const titleOf = (skill: string) => skillTitle(units, unit, skill);
  const patternOf = (id: string) => findEntry(patternLibraries, unit, id);
  return (
    <section className="flex flex-col gap-4">
      <h2 className="flex items-center gap-2 text-xl font-bold">
        {unit.title}
        {!unit.published && <Tag>{ar.practice.subject.draft}</Tag>}
      </h2>
      {unit.skills.map((skill) => {
        const templates =
          skillTemplates.find(
            (entry) =>
              samePlace(entry, unit) &&
              entry.unit === unit.unit &&
              entry.skill === skill.id,
          )?.templates ?? [];
        const entryOf = (id: string): ShownEntry | undefined => {
          const entry = findEntry(libraries, unit, id);
          return (
            entry && {
              title: entryLine(entry.title),
              review: reviewSkills(entry, skill.id).map(titleOf),
            }
          );
        };
        const mix = purposeMix(templates, (id) => patternOf(id)?.purpose);
        return (
          <section
            key={skill.id}
            className="flex flex-col gap-3 rounded-xl border p-4"
          >
            <h3 className="text-lg font-bold">{skill.title}</h3>
            {mix && <SkillPurposes mix={mix} />}
            <details>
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
              <details>
                <summary className="cursor-pointer font-medium">
                  {text.anotherWay}
                </summary>
                <div className="mt-2 flex flex-col gap-3 leading-loose">
                  <LessonBlocks blocks={skill.anotherWay} />
                </div>
              </details>
            )}
            {templates.map((template) => (
              <TemplateReview
                key={template.id}
                template={template}
                seeds={seeds}
                entryOf={entryOf}
                patternOf={patternOf}
              />
            ))}
          </section>
        );
      })}
    </section>
  );
}

function TemplateReview({
  template,
  seeds,
  entryOf,
  patternOf,
}: {
  template: ItemTemplate;
  seeds: number[];
  entryOf: (id: string) => ShownEntry | undefined;
  patternOf: (id: string) => ExercisePattern | undefined;
}) {
  return (
    <article className="flex flex-col gap-3 rounded-lg bg-muted/40 p-3">
      <h4 className="flex flex-wrap items-center gap-2 font-bold">
        <bdi dir="ltr">
          <code>{template.id}</code>
        </bdi>
        <Tag>
          {text.level} <NumberText value={template.level} />
        </Tag>
        <Tag>{template.reviewed ? text.reviewed : text.notReviewed}</Tag>
      </h4>
      {template.pattern !== undefined && (
        <TemplatePattern
          id={template.pattern}
          pattern={patternOf(template.pattern)}
        />
      )}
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
          {example.misconceptions.length > 0 && (
            <Part title={text.misconceptions}>
              <ul className="flex list-disc flex-col gap-1 ps-6">
                {example.misconceptions.map((m) => {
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
    <section className="flex flex-col gap-4">
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">
        {text.library}
        <bdi dir="ltr">
          <code className="text-base">{libraryName(library)}</code>
        </bdi>
      </h2>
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
    </section>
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
