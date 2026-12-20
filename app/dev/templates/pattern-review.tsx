import { Fragment, type ReactNode } from "react";

import type {
  BookFormat,
  ExercisePattern,
  PatternLibrary,
} from "@/domain/exercise-pattern";
import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";
import { LessonLine } from "@/ui/lesson-content";
import { NumberText } from "@/ui/number-text";

import { Id, Section, Tag } from "./parts";
import { type CheckedTemplate, entryLine, type PurposeMix } from "./review";

// What the template review page shows of the exercise pattern libraries
// (ADR 007): the pattern each template follows, what each skill's questions
// are for, and every pattern of a subject.

const text = ar.dev.templates.patterns;

/**
 * The pattern a template names, and why the build would refuse it. Nothing
 * for a template of a subject without a library.
 */
export function TemplatePattern({
  checked: { template, pattern, problems },
}: {
  checked: CheckedTemplate;
}) {
  return (
    <div className="leading-loose empty:hidden">
      {template.pattern !== undefined && (
        <p>
          <strong className="me-1">{text.pattern}</strong>
          <Id>{template.pattern}</Id>{" "}
          {pattern && (
            <>
              <Tag>{text.purpose[pattern.purpose]}</Tag>
              <br />
              <LessonLine line={entryLine(pattern.archetype)} />
            </>
          )}
        </p>
      )}
      {problems.length > 0 && (
        <div className="text-destructive">
          <strong>{text.refused}</strong>
          <ul
            dir="ltr"
            className="list-disc ps-6 text-start text-sm leading-normal"
          >
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** How many of the templates that follow a pattern serve each purpose. */
export function SkillPurposes({ mix }: { mix: PurposeMix }) {
  return (
    <div className="leading-loose">
      <p>
        <strong className="me-1">{text.purposes}</strong>
        <Joined
          items={mix.counts.map(({ purpose, count }) => (
            <Fragment key={purpose}>
              {text.purpose[purpose]} <NumberText value={count} />
            </Fragment>
          ))}
        />
      </p>
      {mix.directOnlyTop && (
        <p className="text-destructive">{text.directOnlyTop}</p>
      )}
    </div>
  );
}

/**
 * Every pattern of a subject's library, with all its texts, the skills not
 * written yet and the templates that follow it.
 */
export function PatternLibraryReview({
  id,
  name,
  library,
  skillTitleOf,
  misconceptionOf,
  templatesOf,
}: {
  /** The ID of its section on the page. */
  id: string;
  name: string;
  library: PatternLibrary;
  /** A skill's title, or undefined when it isn't written yet. */
  skillTitleOf: (skill: string) => string | undefined;
  /** What to show of a misconception: its title. */
  misconceptionOf: (id: string) => ReactNode;
  templatesOf: (pattern: string) => string[];
}) {
  return (
    <Section
      id={id}
      summary={
        <h2 className="flex flex-1 flex-wrap items-center gap-2 text-xl font-bold">
          {text.library}
          <span className="text-base">
            <Id>{name}</Id>
          </span>
        </h2>
      }
    >
      {library.entries.map((pattern) => (
        <PatternReview
          key={pattern.id}
          pattern={pattern}
          skillTitleOf={skillTitleOf}
          misconceptionOf={misconceptionOf}
          templates={templatesOf(pattern.id)}
        />
      ))}
    </Section>
  );
}

function PatternReview({
  pattern,
  skillTitleOf,
  misconceptionOf,
  templates,
}: {
  pattern: ExercisePattern;
  skillTitleOf: (skill: string) => string | undefined;
  misconceptionOf: (id: string) => ReactNode;
  templates: string[];
}) {
  const { answer, variation } = pattern;
  return (
    <article className="flex flex-col gap-2 rounded-xl border p-4 leading-loose">
      <h3 className="flex flex-wrap items-center gap-2 font-bold">
        <Id>{pattern.id}</Id>
        <Tag>{text.purpose[pattern.purpose]}</Tag>
        <Tag>
          {pattern.reviewed
            ? ar.dev.templates.reviewed
            : ar.dev.templates.notReviewed}
        </Tag>
        <Tag>{text.source[pattern.source]}</Tag>
        {pattern.retired && <Tag>{ar.dev.templates.retired}</Tag>}
      </h3>
      <p className="font-bold">
        <LessonLine line={entryLine(pattern.archetype)} />
      </p>
      <Row title={text.skills}>
        <Joined
          items={pattern.skills.map((skill) => {
            const title = skillTitleOf(skill);
            return title === undefined ? (
              <Fragment key={skill}>
                <Id>{skill}</Id> <Tag>{text.notWritten}</Tag>
              </Fragment>
            ) : (
              title
            );
          })}
        />
      </Row>
      <Row title={text.levels}>
        <Joined
          items={pattern.levels.map((level) => (
            <NumberText key={level} value={level} />
          ))}
        />
      </Row>
      {answer.book.length > 0 && (
        <Row title={text.askedInBook}>{formatNames(answer.book)}</Row>
      )}
      <Row title={text.askedInDarsi}>
        {answer.darsi.length > 0 ? formatNames(answer.darsi) : text.notAsked}
      </Row>
      {pattern.misconceptions.length > 0 && (
        <List
          title={text.misconceptions}
          items={pattern.misconceptions.map(misconceptionOf)}
        />
      )}
      <Row title={text.varies}>
        <LessonLine line={entryLine(variation.varies)} />
      </Row>
      <Row title={text.stays}>
        <LessonLine line={entryLine(variation.stays)} />
      </Row>
      {variation.avoid !== undefined && (
        <Row title={text.avoid}>
          <LessonLine line={entryLine(variation.avoid)} />
        </Row>
      )}
      {pattern.places.map(({ book, lesson, pages }, index) => (
        <Row key={index} title={text.place}>
          <LessonLine line={entryLine(book.title)} />
          {ar.common.separator}
          {gradeName(book.grade)}
          {ar.common.separator}
          <LessonLine line={entryLine(book.edition)} />
          {ar.common.separator}
          {text.lesson} <bdi>{lesson}</bdi>
          {ar.common.separator}
          {text.pages}{" "}
          <Joined
            items={pages.map((page) => (
              <NumberText key={page} value={page} />
            ))}
          />
        </Row>
      ))}
      {templates.length > 0 ? (
        <List
          title={text.templates}
          items={templates.map((template) => (
            <Id key={template}>{template}</Id>
          ))}
        />
      ) : (
        <Row title={text.templates}>{text.noTemplates}</Row>
      )}
    </article>
  );
}

const formatNames = (formats: readonly BookFormat[]) =>
  formats.map((format) => text.format[format]).join(ar.common.separator);

function Row({ title, children }: { title: string; children: ReactNode }) {
  return (
    <p>
      <strong className="me-1">{title}</strong>
      {children}
    </p>
  );
}

/** Several things, each on a line of its own. */
function List({ title, items }: { title: string; items: ReactNode[] }) {
  return (
    <div>
      <strong>{title}</strong>
      <ul className="list-disc ps-6">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Several short things on one line, with the Arabic comma between them. */
function Joined({ items }: { items: ReactNode[] }) {
  return items.map((item, index) => (
    <Fragment key={index}>
      {index > 0 && ar.common.separator}
      {item}
    </Fragment>
  ));
}
