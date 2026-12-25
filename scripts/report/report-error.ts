/**
 * Something the person running the script can fix. Its message is printed, so
 * it never holds the database address, a sign-in code or anything a student
 * gave.
 */
export class ReportError extends Error {
  override name = "ReportError";
}
