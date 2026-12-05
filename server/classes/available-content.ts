// TEMPORARY: the content a class's subject can point to.
//
// Content will live in files, in a content root, as subject and grade
// folders that also give each subject its title. Until that content model
// exists, this list stands in for it, with the one subject of Darsi's first
// unit. It's replaced by the list read from the content root, and the title
// moves there too (ADR 014).

/** A subject and grade of the content, with the subject's title. */
export type ContentOption = {
  /** The subject's folder in the content root, such as "math". */
  subject: string;
  grade: number;
  title: string;
};

export const AVAILABLE_CONTENT: readonly ContentOption[] = [
  { subject: "math", grade: 7, title: "الرياضيات" },
];
