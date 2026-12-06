import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  cleanStudentName,
  parseStudentName,
  STUDENT_NAME_MAX_LENGTH,
  studentNameKey,
} from "./student-name";

/**
 * Text like a typed name: Arabic and Latin letters, marks, spaces, digits,
 * and Korean letter parts, which Unicode joins into syllables.
 */
const typedName = fc.string({
  unit: fc.oneof(
    fc.constantFrom(..."ابتثجحخدذرزسشصضطظعغفقكلمنهويءأإآٱىئؤةیکـ"),
    fc.constantFrom("ᄀ", "ᅡ", "ᆨ"),
    fc.constantFrom("َ", "ُ", "ِ", "ّ", "ْ"),
    fc.constantFrom(" ", " ", "\t", "‏", "⁦", ".", "-"),
    fc.constantFrom(..."AbZ٢2۲"),
    fc.string({ unit: "binary", minLength: 1, maxLength: 1 }),
  ),
});

describe("cleanStudentName", () => {
  it("trims spaces and makes runs of spaces one", () => {
    expect(cleanStudentName("  عبد   الله \t")).toBe("عبد الله");
  });

  it("removes invisible characters", () => {
    expect(cleanStudentName("‏أحمد⁦ م⁩")).toBe("أحمد م");
  });

  it("keeps the spelling, vowel marks and tatweel as typed", () => {
    expect(cleanStudentName("مُحَمَّد")).toBe("مُحَمَّد");
    expect(cleanStudentName("هدى")).toBe("هدى");
    expect(cleanStudentName("فاطمة")).toBe("فاطمة");
    expect(cleanStudentName("سـامي")).toBe("سـامي");
  });

  it("turns Arabic presentation forms into plain letters", () => {
    // ﻻ is the lam-alef ligature, as some PDFs and old keyboards give it.
    expect(cleanStudentName("ﻻرا")).toBe("لارا");
  });

  it("is idempotent", () => {
    fc.assert(
      fc.property(typedName, (name) => {
        const clean = cleanStudentName(name);
        expect(cleanStudentName(clean)).toBe(clean);
      }),
    );
  });
});

describe("parseStudentName", () => {
  it("gives the cleaned name and its key", () => {
    expect(parseStudentName("  أحمد   م. ")).toEqual({
      ok: true,
      name: "أحمد م.",
      key: studentNameKey("أحمد م."),
    });
  });

  it.each(["", "   ", "َّ", "ـــ", "...", "‏"])(
    "refuses %j as empty",
    (typed) => {
      expect(parseStudentName(typed)).toEqual({ ok: false, error: "empty" });
    },
  );

  it("accepts a name of the longest length, once cleaned", () => {
    const longest = "س".repeat(STUDENT_NAME_MAX_LENGTH);
    expect(parseStudentName(`  ${longest}  `)).toMatchObject({
      ok: true,
      name: longest,
    });
  });

  it("refuses a longer name", () => {
    expect(parseStudentName("س".repeat(STUDENT_NAME_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: "too-long",
    });
  });
});

describe("studentNameKey", () => {
  it.each([
    ["أحمد", "احمد", "alef with hamza above"],
    ["إبراهيم", "ابراهيم", "alef with hamza below"],
    ["آدم", "ادم", "alef with madda"],
    ["ٱمنة", "امنة", "alef wasla"],
    ["هدى", "هدي", "alef maqsura"],
    ["فائز", "فايز", "yeh with hamza"],
    ["رؤى", "روي", "waw with hamza"],
    ["فاطمة", "فاطمه", "teh marbuta"],
    ["مُحَمَّد", "محمد", "vowel marks and shadda"],
    ["سـامـي", "سامي", "tatweel"],
    ["عبد الله", "عبدالله", "a space inside the name"],
    ["أحمد م.", "احمد م", "punctuation"],
    ["سامی", "سامي", "Persian yeh"],
    ["کريم", "كريم", "Persian keheh"],
    ["أحمد ٢", "احمد 2", "the digits' script"],
    ["Adam", "ADAM", "Latin letter case"],
    ["‏ليلى‎", "ليلي", "invisible marks"],
    ["أحمد", "احمد", "a hamza typed as a separate mark"],
    ["ﻻرا", "لارا", "the lam-alef ligature"],
    // Removing the space leaves two letter parts that Unicode joins into one
    // syllable.
    ["ᄀ ᅡ", "가", "letters joined once a space is removed"],
  ])("%s and %s are the same name (%s)", (first, second) => {
    expect(studentNameKey(first)).toBe(studentNameKey(second));
  });

  it.each([
    ["أحمد", "محمد"],
    ["علا", "علاء"],
    ["ريم", "ريما"],
    ["سامي", "سامر"],
    ["أحمد م", "أحمد ع"],
    ["أحمد 1", "أحمد 2"],
  ])("%s and %s are different names", (first, second) => {
    expect(studentNameKey(first)).not.toBe(studentNameKey(second));
  });

  it.each(["", "   ", "َّ", "ـــ", "...", "‏"])(
    "is empty for %j, which isn't a name",
    (name) => {
      expect(studentNameKey(name)).toBe("");
    },
  );

  it("is idempotent", () => {
    fc.assert(
      fc.property(typedName, (name) => {
        const key = studentNameKey(name);
        expect(studentNameKey(key)).toBe(key);
      }),
    );
  });

  it("gives a name the same key before and after cleaning", () => {
    fc.assert(
      fc.property(typedName, (name) => {
        expect(studentNameKey(cleanStudentName(name))).toBe(
          studentNameKey(name),
        );
      }),
    );
  });
});
