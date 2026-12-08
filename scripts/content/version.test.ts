import { describe, expect, it } from "vitest";

import { type ContentFile, contentVersion } from "./version.ts";

const file = (path: string, text: string): ContentFile => ({
  path,
  bytes: new TextEncoder().encode(text),
});

const unit = [
  file("unit.ts", "export default {};"),
  file("skills/add/lesson.md", "---\n---\nشرح"),
  file("assets/number-line.svg", "<svg/>"),
];

describe("contentVersion", () => {
  it("is 16 hexadecimal digits", () => {
    expect(contentVersion(unit)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("is the same for the same files, in any order", () => {
    expect(contentVersion(unit)).toBe(contentVersion([...unit].reverse()));
  });

  it("changes when one byte changes", () => {
    const changed = [
      ...unit.slice(0, 2),
      file("assets/number-line.svg", "<svg />"),
    ];
    expect(contentVersion(changed)).not.toBe(contentVersion(unit));
  });

  it("changes when a file is added, removed or renamed", () => {
    const version = contentVersion(unit);
    expect(contentVersion([...unit, file("assets/b.svg", "")])).not.toBe(
      version,
    );
    expect(contentVersion(unit.slice(1))).not.toBe(version);
    const renamed = [...unit.slice(0, 2), file("assets/line.svg", "<svg/>")];
    expect(contentVersion(renamed)).not.toBe(version);
  });

  it("can't be fooled by moving bytes from one file to the next", () => {
    expect(contentVersion([file("a", "xy"), file("b", "")])).not.toBe(
      contentVersion([file("a", "x"), file("b", "y")]),
    );
  });
});
