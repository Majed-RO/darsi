/**
 * The editor whose terminal this is, if it's one we can tell: VS Code and the
 * editors built on it, or a JetBrains IDE. Others look like any terminal.
 */
export function editorOf(
  env: Readonly<Record<string, string | undefined>>,
): string | undefined {
  if (env.TERM_PROGRAM === "vscode") return "VS Code";
  if (env.TERMINAL_EMULATOR === "JetBrains-JediTerm") return "a JetBrains IDE";
  return undefined;
}
