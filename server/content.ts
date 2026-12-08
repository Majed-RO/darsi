import catalogJson from "@content/catalog.json";

import { catalogSchema } from "@/domain/content";

// The content a class's subject can point to (ADR 007, ADR 014): every
// curriculum, subject and grade of the content root, read from the catalog
// that `pnpm content:build` writes. A grade is listed even before it has a
// published unit, so a subject that points to it keeps its title.

/** A subject and grade of the content, with the subject's title. */
export type ContentOption = {
  /** The curriculum's folder in the content root, such as "palestine". */
  curriculum: string;
  /** The subject's folder in the curriculum, such as "math". */
  subject: string;
  grade: number;
  title: string;
};

const catalog = catalogSchema.parse(catalogJson);

export const AVAILABLE_CONTENT: readonly ContentOption[] = catalog.subjects.map(
  ({ curriculum, subject, grade, title }) => ({
    curriculum,
    subject,
    grade,
    title,
  }),
);

/** The content a subject points to, or undefined if it's not available. */
export function findContent(content: {
  contentCurriculum: string;
  contentSubject: string;
  contentGrade: number;
}): ContentOption | undefined {
  return AVAILABLE_CONTENT.find(
    (option) =>
      option.curriculum === content.contentCurriculum &&
      option.subject === content.contentSubject &&
      option.grade === content.contentGrade,
  );
}
