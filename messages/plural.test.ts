import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { arabicPluralForm } from "./plural";

describe("arabicPluralForm", () => {
  it.each([
    [0, "zero"],
    [1, "one"],
    [2, "two"],
    [3, "few"],
    [10, "few"],
    [11, "many"],
    [99, "many"],
    [100, "other"],
    [101, "other"],
    [102, "other"],
    [103, "few"],
    [111, "many"],
    [1000, "other"],
  ] as const)("uses the %s form for %i", (n, form) => {
    expect(arabicPluralForm(n)).toBe(form);
  });

  it("agrees with the CLDR rules in Node's ICU for every count", () => {
    const cldr = new Intl.PluralRules("ar");
    fc.assert(
      fc.property(fc.nat({ max: 1_000_000 }), (n) => {
        expect(arabicPluralForm(n)).toBe(cldr.select(n));
      }),
    );
  });
});
