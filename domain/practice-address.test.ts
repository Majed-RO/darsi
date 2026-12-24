import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ID_MAX_LENGTH, ID_PATTERN, MAX_GRADE, MIN_GRADE } from "./content";
import {
  hashOf,
  isInfoPage,
  type PracticeScreen,
  screenFromHash,
} from "./practice-address";

const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

describe("screenFromHash", () => {
  it("opens the student's subjects without a hash", () => {
    expect(screenFromHash("")).toEqual({ kind: "subjects" });
    expect(screenFromHash("#")).toEqual({ kind: "subjects" });
  });

  it.each(["guide", "install", "about", "contact"])(
    "opens the page about Darsi at #%s",
    (kind) => {
      expect(screenFromHash(`#${kind}`)).toEqual({ kind });
    },
  );

  it("opens a subject", () => {
    expect(screenFromHash("#palestine/math/grade-7")).toEqual({
      kind: "subject",
      place: MATH_7,
    });
  });

  it("opens a unit's starting point", () => {
    expect(
      screenFromHash("#palestine/math/grade-7/order-of-operations"),
    ).toEqual({
      kind: "starting-point",
      place: MATH_7,
      unit: "order-of-operations",
    });
  });

  it("opens a skill's lesson", () => {
    expect(
      screenFromHash("#palestine/math/grade-7/order-of-operations/multiply"),
    ).toEqual({
      kind: "lesson",
      place: MATH_7,
      unit: "order-of-operations",
      skill: "multiply",
    });
  });

  it("opens a round of practice on a skill", () => {
    expect(
      screenFromHash(
        "#palestine/math/grade-7/order-of-operations/multiply/practice",
      ),
    ).toEqual({
      kind: "practice",
      place: MATH_7,
      unit: "order-of-operations",
      skill: "multiply",
    });
  });

  it("opens a skill's own review", () => {
    expect(
      screenFromHash(
        "#palestine/math/grade-7/order-of-operations/multiply/review",
      ),
    ).toEqual({
      kind: "review",
      place: MATH_7,
      unit: "order-of-operations",
      skill: "multiply",
    });
  });

  it("opens a skill's lesson as a review suggested by another skill", () => {
    expect(
      screenFromHash(
        "#palestine/math/grade-7/order-of-operations/multiply/review-for/without-brackets",
      ),
    ).toEqual({
      kind: "lesson",
      place: MATH_7,
      unit: "order-of-operations",
      skill: "multiply",
      reviewFor: "without-brackets",
    });
  });

  it("opens a round of a suggested review", () => {
    expect(
      screenFromHash(
        "#palestine/math/grade-7/order-of-operations/multiply/review-for/without-brackets/practice",
      ),
    ).toEqual({
      kind: "practice",
      place: MATH_7,
      unit: "order-of-operations",
      skill: "multiply",
      reviewFor: "without-brackets",
    });
  });

  it.each([
    "#Guide",
    "#guide/more",
    "#palestine",
    "#palestine/math/grade-7/unit/skill/review-for",
    "#palestine/math/grade-7/unit/skill/review-for/",
    "#palestine/math/grade-7/unit/skill/review-for/Other",
    "#palestine/math/grade-7/unit/skill/review-for/other/more",
    "#palestine/math/grade-7/unit/skill/review-for/other/practice/more",
    "#palestine/math/grade-7/unit/skill/practice/review-for/other",
    "#palestine/math/grade-7/unit/practice/practice/practice",
    "#palestine/math/grade-7/unit/skill/practice/",
    "#palestine/math/grade-7/unit/skill/review/",
    "#palestine/math/grade-7/unit/skill/review/practice",
    "#palestine/math/grade-7/unit/skill/review-for/other/review",
    "#palestine/math/grade-7/unit/skill/Practice",
    "#palestine/math/grade-7/unit/Skill/practice",
    "#palestine/math",
    "#palestine/math/grade-7/Order",
    "#palestine/math/grade-7/order-of-operations/",
    "#palestine/math/grade-7/order-of-operations/multiply/more",
    "#palestine/math/7",
    "#palestine/math/grade-13",
    "#palestine/math/grade-07",
    "#Palestine/math/grade-7",
    "#palestine//grade-7",
    "#palestine/math/grade-7/unit/Skill",
    "#palestine/math/grade-7/unit/skill/",
    "#%70alestine/math/grade-7",
    `#${"a".repeat(ID_MAX_LENGTH + 1)}/math/grade-7`,
  ])("opens the student's subjects for %j", (hash) => {
    expect(screenFromHash(hash)).toEqual({ kind: "subjects" });
  });
});

describe("isInfoPage", () => {
  const skill = { place: MATH_7, unit: "u", skill: "s" };

  it.each<PracticeScreen>([
    { kind: "guide" },
    { kind: "install" },
    { kind: "about" },
    { kind: "contact" },
  ])("takes $kind as a page about Darsi itself", (screen) => {
    expect(isInfoPage(screen)).toBe(true);
  });

  it.each<PracticeScreen>([
    { kind: "subjects" },
    { kind: "subject", place: MATH_7 },
    { kind: "starting-point", place: MATH_7, unit: "u" },
    { kind: "lesson", ...skill },
    { kind: "practice", ...skill },
    { kind: "review", ...skill },
  ])("takes $kind as a student's own screen", (screen) => {
    expect(isInfoPage(screen)).toBe(false);
  });
});

describe("hashOf", () => {
  it("gives the addresses the screens are opened by", () => {
    expect(hashOf({ kind: "subjects" })).toBe("#");
    expect(hashOf({ kind: "guide" })).toBe("#guide");
    expect(hashOf({ kind: "subject", place: MATH_7 })).toBe(
      "#palestine/math/grade-7",
    );
    expect(hashOf({ kind: "starting-point", place: MATH_7, unit: "u" })).toBe(
      "#palestine/math/grade-7/u",
    );
    expect(
      hashOf({ kind: "lesson", place: MATH_7, unit: "u", skill: "s" }),
    ).toBe("#palestine/math/grade-7/u/s");
    expect(
      hashOf({ kind: "practice", place: MATH_7, unit: "u", skill: "s" }),
    ).toBe("#palestine/math/grade-7/u/s/practice");
    expect(
      hashOf({ kind: "review", place: MATH_7, unit: "u", skill: "s" }),
    ).toBe("#palestine/math/grade-7/u/s/review");
    const review = { place: MATH_7, unit: "u", skill: "s", reviewFor: "t" };
    expect(hashOf({ kind: "lesson", ...review })).toBe(
      "#palestine/math/grade-7/u/s/review-for/t",
    );
    expect(hashOf({ kind: "practice", ...review })).toBe(
      "#palestine/math/grade-7/u/s/review-for/t/practice",
    );
  });

  const id = fc
    .stringMatching(ID_PATTERN)
    .filter((text) => text.length <= ID_MAX_LENGTH);
  const place = fc.record({
    curriculum: id,
    subject: id,
    grade: fc.integer({ min: MIN_GRADE, max: MAX_GRADE }),
  });
  const screen: fc.Arbitrary<PracticeScreen> = fc.oneof(
    fc.constant({ kind: "subjects" as const }),
    fc.record({
      kind: fc.constantFrom(
        "guide" as const,
        "install" as const,
        "about" as const,
        "contact" as const,
      ),
    }),
    fc.record({ kind: fc.constant("subject" as const), place }),
    fc.record({
      kind: fc.constant("starting-point" as const),
      place,
      unit: id,
    }),
    fc.record(
      {
        kind: fc.constantFrom("lesson" as const, "practice" as const),
        place,
        unit: id,
        skill: id,
        reviewFor: id,
      },
      { requiredKeys: ["kind", "place", "unit", "skill"] },
    ),
    fc.record({
      kind: fc.constant("review" as const),
      place,
      unit: id,
      skill: id,
    }),
  );

  it("gives back the same screen when its address is opened", () => {
    fc.assert(
      fc.property(screen, (s) => {
        expect(screenFromHash(hashOf(s))).toEqual(s);
      }),
    );
  });
});
