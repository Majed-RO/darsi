import { describe, expect, it } from "vitest";

import { editorOf } from "./editor-terminal.ts";

describe("editorOf", () => {
  it.each([
    [{ TERM_PROGRAM: "vscode" }, "VS Code"],
    [{ TERMINAL_EMULATOR: "JetBrains-JediTerm" }, "a JetBrains IDE"],
    [{ TERM_PROGRAM: "ghostty", TERM: "xterm-256color" }, undefined],
    [{}, undefined],
  ])("%o: %s", (env, editor) => {
    expect(editorOf(env)).toBe(editor);
  });
});
