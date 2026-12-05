import { ar } from "./ar";

/** The number of school grades, from the first to the twelfth. */
export const GRADE_COUNT = ar.grades.length;

/** A grade's name as schools say it: 7 is "الصف السابع". */
export function gradeName(grade: number): string {
  const name = Number.isInteger(grade) ? ar.grades[grade - 1] : undefined;
  if (name === undefined) throw new RangeError(`There is no grade ${grade}.`);
  return name;
}
