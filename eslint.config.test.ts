import { ESLint } from "eslint";
import { beforeAll, describe, expect, it } from "vitest";

// Proves that each project lint rule in eslint.config.mjs fires where it
// should and stays quiet where it shouldn't. The files don't exist: ESLint
// lints the code as if it were at that path, using the real configuration.

const eslint = new ESLint();

// The first run loads every plugin in the configuration, which is slow.
beforeAll(async () => {
  await eslint.lintText("", { filePath: "domain/warm-up.ts" });
}, 60_000);

async function errorsFor(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  if (!result) throw new Error(`ESLint returned no result for ${filePath}`);
  return result.messages
    .filter((message) => message.severity === 2)
    .map((message) => `${message.ruleId}: ${message.message}`);
}

async function expectRule(filePath: string, code: string, ruleId: string) {
  const errors = await errorsFor(filePath, code);
  expect(errors.some((error) => error.startsWith(`${ruleId}:`))).toBe(true);
}

async function expectNoProjectRule(filePath: string, code: string) {
  const errors = await errorsFor(filePath, code);
  expect(
    errors.filter(
      (error) =>
        error.includes("ADR 002") ||
        error.includes("ADR 004") ||
        error.startsWith("better-tailwindcss/") ||
        error.startsWith("react/jsx-no-literals:"),
    ),
  ).toEqual([]);
}

describe("domain/ and the content root stay pure", () => {
  const pureFiles = [
    "domain/example.ts",
    "content-sample/math/7/integers/example.ts",
  ];

  describe.each(pureFiles)("in %s", (file) => {
    it.each([
      ["the database", 'import { PrismaClient } from "@prisma/client";'],
      ["Next.js", 'import { redirect } from "next/navigation";'],
      ["React", 'import { useState } from "react";'],
      ["Clerk", 'import { auth } from "@clerk/nextjs/server";'],
      ["an AI client", 'import OpenAI from "openai";'],
      ["a Node built-in", 'import { readFile } from "node:fs/promises";'],
      ["a Node built-in without a prefix", 'import path from "path";'],
      ["server/ by alias", 'import { db } from "@/server/db";'],
      ["client/ by relative path", 'import { store } from "../client/store";'],
      ["ui/", 'import { Button } from "@/ui/button";'],
      ["UI text from messages/", 'import { ar } from "@/messages/ar";'],
    ])("forbids importing %s", async (_, code) => {
      await expectRule(file, code, "no-restricted-imports");
    });

    it.each([
      [
        "a Node built-in",
        'export const load = () => import("node:fs/promises");',
      ],
      [
        "another domain module",
        'export const load = () => import("./attempt");',
      ],
    ])("forbids dynamic imports, even of %s", async (_, code) => {
      await expectRule(file, code, "no-restricted-syntax");
    });

    it.each([
      ["localStorage", 'export const x = localStorage.getItem("k");'],
      ["window", "export const w = window.innerWidth;"],
      ["indexedDB", 'export const r = indexedDB.open("darsi");'],
      ["fetch", 'export const p = fetch("/api/sync");'],
      ["process.env", "export const e = process.env.NODE_ENV;"],
      ["crypto randomness", "export const id = crypto.randomUUID();"],
      ["globalThis", "export const id = globalThis.crypto.randomUUID();"],
      ["global", "export const t = global.setTimeout;"],
    ])("forbids the %s global", async (_, code) => {
      await expectRule(file, code, "no-restricted-globals");
    });

    it.each([
      [
        "Date.now()",
        "export const t = Date.now();",
        "no-restricted-properties",
      ],
      [
        "Math.random()",
        "export const r = Math.random();",
        "no-restricted-properties",
      ],
      ["new Date()", "export const d = new Date();", "no-restricted-syntax"],
      ["Date()", "export const s = Date();", "no-restricted-syntax"],
      [
        "performance.now()",
        "export const t = performance.now();",
        "no-restricted-globals",
      ],
      [
        "globalThis.Date.now()",
        "export const t = globalThis.Date.now();",
        "no-restricted-globals",
      ],
      [
        "Temporal.Now",
        "export const t = Temporal.Now.instant();",
        "no-restricted-properties",
      ],
    ])(
      "forbids reading the clock or randomness with %s",
      async (_, code, ruleId) => {
        await expectRule(file, code, ruleId);
      },
    );

    it("allows dates built from a value passed in", async () => {
      await expectNoProjectRule(
        file,
        "export const at = (now: number) => new Date(now);",
      );
    });
  });

  it("allows domain/ to import other domain modules", async () => {
    await expectNoProjectRule(
      "domain/mastery.ts",
      'import { attempt } from "./attempt";\nexport const x = attempt;',
    );
  });

  it("lets the content root import types from domain/", async () => {
    await expectNoProjectRule(
      "content-sample/math/7/integers/example.ts",
      'import type { ItemTemplate } from "@/domain/item";\nexport type T = ItemTemplate;',
    );
  });

  it("forbids the content root from importing values from domain/", async () => {
    await expectRule(
      "content-sample/math/7/integers/example.ts",
      'import { createRng } from "@/domain/rng";\nexport const r = createRng;',
      "@typescript-eslint/no-restricted-imports",
    );
  });

  it("leaves the same code alone outside the pure folders", async () => {
    await expectNoProjectRule(
      "server/example.ts",
      'import { PrismaClient } from "@prisma/client";\nexport const db = new PrismaClient();\nexport const t = Date.now();',
    );
  });
});

describe("client/ never reaches server/", () => {
  it.each([
    ['import { db } from "@/server/db";'],
    ['import { db } from "../server/db";'],
  ])("forbids %s", async (code) => {
    await expectRule("client/sync.ts", code, "no-restricted-imports");
  });

  it("allows browser APIs and domain/ in client/", async () => {
    await expectNoProjectRule(
      "client/store.ts",
      'import { attempt } from "@/domain/attempt";\nexport const s = { attempt, db: indexedDB.open("darsi") };',
    );
  });
});

describe("the practice app has no Server Actions", () => {
  const practicePage = "app/(student)/(practice)/practice/page.tsx";

  it("forbids a 'use server' file", async () => {
    await expectRule(
      practicePage,
      '"use server";\nexport async function save() {}',
      "no-restricted-syntax",
    );
  });

  it("forbids an inline 'use server' function", async () => {
    await expectRule(
      practicePage,
      'export async function save() {\n  "use server";\n}',
      "no-restricted-syntax",
    );
  });

  it("forbids importing server/", async () => {
    await expectRule(
      practicePage,
      'import { saveAttempt } from "@/server/sync/save";\nexport const s = saveAttempt;',
      "no-restricted-imports",
    );
  });

  it("allows Server Actions in the teacher pages", async () => {
    await expectNoProjectRule(
      "app/(teacher)/classes/actions.ts",
      '"use server";\nexport async function createClass() {}',
    );
  });
});

describe("Clerk stays in the teacher pages", () => {
  const clerkImports = [
    'import { SignIn } from "@clerk/nextjs";',
    'import { auth } from "@clerk/nextjs/server";',
    'import { arSA } from "@clerk/localizations";',
  ];

  describe.each([
    "app/(student)/(practice)/practice/page.tsx",
    "app/(student)/sign-in/page.tsx",
    "app/page.tsx",
    "client/store.ts",
    "ui/example.tsx",
    "server/classes/create-class.ts",
  ])("in %s", (file) => {
    it.each(clerkImports)("forbids %s", async (code) => {
      await expectRule(file, code, "@typescript-eslint/no-restricted-imports");
    });

    it("forbids a dynamic import of Clerk", async () => {
      await expectRule(
        file,
        'export const load = () => import("@clerk/nextjs");',
        "no-restricted-syntax",
      );
    });
  });

  it.each([
    "app/(teacher)/teacher/page.tsx",
    "app/(teacher)/layout.tsx",
    "server/auth/current-teacher.ts",
    "proxy.ts",
    "e2e/teacher-sign-in.spec.ts",
  ])("allows Clerk in %s, statically or dynamically", async (file) => {
    await expectNoProjectRule(
      file,
      `${clerkImports.join("\n")}\nexport const load = () => import("@clerk/nextjs");`,
    );
  });

  it("keeps the practice app's own import rule working beside it", async () => {
    await expectRule(
      "app/(student)/(practice)/practice/page.tsx",
      'import { db } from "@/server/db";\nimport { SignIn } from "@clerk/nextjs";',
      "no-restricted-imports",
    );
  });

  it("refuses both Server Actions and a dynamic Clerk import in the practice app", async () => {
    const errors = await errorsFor(
      "app/(student)/(practice)/practice/page.tsx",
      '"use server";\nexport const load = () => import("@clerk/nextjs");',
    );
    expect(errors.some((error) => error.includes("No Server Actions"))).toBe(
      true,
    );
    expect(errors.some((error) => error.includes("ADR 004"))).toBe(true);
  });
});

describe("UI text comes from messages/ar.ts", () => {
  const files = ["app/page.tsx", "ui/example.tsx"];

  describe.each(files)("in %s", (file) => {
    it.each([
      ["as a child", "export const C = () => <h1>دَرْسي</h1>;"],
      ["in braces", 'export const C = () => <h1>{"دَرْسي"}</h1>;'],
      ["in a template literal", "export const C = () => <h1>{`دَرْسي`}</h1>;"],
    ])("forbids text written %s", async (_, code) => {
      await expectRule(file, code, "react/jsx-no-literals");
    });

    it("allows text from the messages file, spaces and props", async () => {
      await expectNoProjectRule(
        file,
        'import { ar } from "@/messages/ar";\nexport const C = () => <h1 className="font-bold" dir="rtl">{ar.app.name}{" "}{ar.app.name}</h1>;',
      );
    });
  });

  it("leaves code outside app/ and ui/ alone", async () => {
    await expectNoProjectRule(
      "e2e/example.tsx",
      "export const C = () => <h1>دَرْسي</h1>;",
    );
  });
});

describe("Tailwind classes work right to left", () => {
  it.each([
    ["ml-2", "margin"],
    ["pr-4", "padding"],
    ["left-0", "position"],
    ["text-left", "text alignment"],
    ["md:ml-2", "with a variant"],
  ])("forbids the physical class %s (%s)", async (className) => {
    await expectRule(
      "ui/example.tsx",
      `export const C = () => <div className="${className}" />;`,
      "better-tailwindcss/enforce-logical-properties",
    );
  });

  it("checks classes inside cn() too", async () => {
    await expectRule(
      "ui/example.tsx",
      'declare const cn: (...c: string[]) => string;\nexport const C = () => <div className={cn("flex", "mr-2")} />;',
      "better-tailwindcss/enforce-logical-properties",
    );
  });

  it("allows logical classes", async () => {
    await expectNoProjectRule(
      "ui/example.tsx",
      'export const C = () => <div className="ms-2 pe-4 inset-s-0 text-start" />;',
    );
  });

  it("allows top, bottom and size classes, which don't flip", async () => {
    await expectNoProjectRule(
      "ui/example.tsx",
      'export const C = () => <div className="mt-4 pb-2 -top-1 border-b h-12 w-full max-w-md size-8" />;',
    );
  });

  it("allows them with variants too", async () => {
    await expectNoProjectRule(
      "ui/example.tsx",
      'export const C = () => <div className="md:mt-4 hover:w-full [&_svg]:size-4" />;',
    );
  });
});
