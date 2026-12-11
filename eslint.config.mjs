import { builtinModules } from "node:module";

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import betterTailwindcss from "eslint-plugin-better-tailwindcss";

// The project's layer rules, explained in docs/adr/002. Each rule has a test
// in eslint.config.test.ts that proves it fires, so change both together.

// Pure code: the shared rules, and the content root (the sample content here).
const PURE_FILES = ["domain/**", "content-sample/**"];
const CONTENT_FILES = ["content-sample/**/*.{ts,tsx}"];
const CLIENT_FILES = ["client/**"];
const PRACTICE_APP_FILES = ["app/(student)/(practice)/**"];
// Where Clerk may be imported: the teacher pages, the teacher check, the
// proxy that runs Clerk on the teacher pages, and the E2E tests that sign in.
const CLERK_FILES = [
  "app/(teacher)/**",
  "server/auth/**",
  "proxy.ts",
  "e2e/**",
];

const CLERK =
  "Clerk is loaded only on the teacher pages: import it in app/(teacher)/, server/auth/ or proxy.ts (ADR 004).";

// The import rules only check `import … from`, so a dynamic import() is
// refused separately.
const clerkDynamicImport = {
  selector: "ImportExpression[source.value=/^@clerk/]",
  message: CLERK,
};

/** A regex that matches an import of our own layers, by alias or relative path. */
const layer = (...names) => `^(@/|(\\.{1,2}/)+)(${names.join("|")})(/|$)`;

const PURE = "domain/ and the content root must stay pure (ADR 002)";

const pureImports = [
  {
    regex: "^(@prisma/|prisma$|@/prisma(/|$))",
    message: `${PURE}: no database access.`,
  },
  {
    regex: "^(next|react|react-dom)(/|$)",
    message: `${PURE}: no framework code.`,
  },
  {
    regex: "^@clerk/",
    message: `${PURE}: no authentication code.`,
  },
  {
    regex: "^(openai|ai|@ai-sdk|@anthropic-ai|@openrouter)(/|$)",
    message: `${PURE}: no AI clients.`,
  },
  {
    regex: `^(node:.*|${builtinModules.join("|")})$`,
    message: `${PURE}: no Node.js built-in modules.`,
  },
  {
    regex: layer("server", "client", "app", "ui"),
    message: `${PURE}: it may not import the other layers.`,
  },
  {
    regex: layer("messages"),
    message: `${PURE}: no UI text. Return a code and let the UI choose the words (ADR 010).`,
  },
];

const pureGlobals = [
  ...[
    "window",
    "document",
    "navigator",
    "location",
    "localStorage",
    "sessionStorage",
    "indexedDB",
    "caches",
    "fetch",
    "XMLHttpRequest",
    "self",
  ].map((name) => ({
    name,
    message: `${PURE}: no browser APIs. Pass what you need in as an argument.`,
  })),
  {
    name: "process",
    message: `${PURE}: read settings outside and pass them in.`,
  },
  {
    name: "crypto",
    message: `${PURE}: use the seeded random generator that is passed in.`,
  },
  {
    name: "performance",
    message: `${PURE}: time is passed in as an argument (\`now\`).`,
  },
  // Reaching a global through the global object (globalThis.Date.now(),
  // globalThis.crypto) would get around every other rule here.
  ...["globalThis", "global"].map((name) => ({
    name,
    message: `${PURE}: no access to the global object.`,
  })),
];

const readsTheClock = `${PURE}: time is passed in as an argument (\`now\`).`;

const SERVER = layer("server");

export default defineConfig([
  ...nextVitals,
  ...nextTs,

  {
    name: "darsi/pure",
    files: PURE_FILES,
    rules: {
      "no-restricted-imports": ["error", { patterns: pureImports }],
      "no-restricted-globals": ["error", ...pureGlobals],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: readsTheClock },
        { object: "Temporal", property: "Now", message: readsTheClock },
        {
          object: "Math",
          property: "random",
          message: `${PURE}: use the seeded random generator that is passed in.`,
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: readsTheClock,
        },
        {
          selector: "CallExpression[callee.name='Date'][arguments.length=0]",
          message: readsTheClock,
        },
        {
          // no-restricted-imports checks only static imports. Pure code has
          // no reason to load a module later, so every import() is refused.
          selector: "ImportExpression",
          message: `${PURE}: no dynamic imports. Import what you need statically.`,
        },
      ],
    },
  },

  {
    name: "darsi/content",
    files: CONTENT_FILES,
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: layer("domain"),
              allowTypeImports: true,
              message:
                "The content root may import only types from domain/ (ADR 002).",
            },
          ],
        },
      ],
    },
  },

  {
    name: "darsi/client",
    files: CLIENT_FILES,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: SERVER,
              message:
                "client/ runs in the browser and may not import server/ (ADR 002).",
            },
          ],
        },
      ],
    },
  },

  {
    // Clerk is loaded only on the teacher pages (ADR 004), so the student
    // pages and the practice app, which phones cache, never download it.
    //
    // When two configs set the same rule for a file, the later one replaces
    // the earlier one's options. So the static imports use
    // @typescript-eslint's copy of no-restricted-imports, leaving the client
    // and practice-app rules alone. Dynamic imports need no-restricted-syntax,
    // which the practice-app config sets again after this one, so that config
    // repeats clerkDynamicImport. Pure files are skipped: their own rules
    // already refuse Clerk and every dynamic import.
    name: "darsi/clerk",
    files: ["**/*.{ts,tsx}"],
    ignores: [...CLERK_FILES, ...PURE_FILES],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        { patterns: [{ regex: "^@clerk/", message: CLERK }] },
      ],
      "no-restricted-syntax": ["error", clerkDynamicImport],
    },
  },

  {
    name: "darsi/practice-app",
    files: PRACTICE_APP_FILES,
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: SERVER,
              message:
                "The practice app talks to the server only through the sync endpoint (ADR 002).",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "ExpressionStatement[directive='use server']",
          message:
            "No Server Actions in the practice app: a copy cached on a phone would break after the next deployment (ADR 002).",
        },
        // Set again here, because this config replaces darsi/clerk's options.
        clerkDynamicImport,
      ],
    },
  },

  {
    // All UI text lives in messages/ar.ts (ADR 010). This refuses text written
    // straight into JSX, as a child (<h1>دَرْسي</h1>) or in braces
    // (<h1>{"دَرْسي"}</h1>). Props aren't checked, so class names and hrefs
    // pass. Text in props (aria-label, alt) or inside an expression
    // ({ok ? "نعم" : "لا"}) isn't caught either, and is left to review.
    name: "darsi/ui-text",
    files: ["app/**/*.tsx", "ui/**/*.tsx"],
    rules: {
      "react/jsx-no-literals": [
        "error",
        { noStrings: true, ignoreProps: true },
      ],
    },
  },

  {
    name: "darsi/right-to-left",
    files: ["**/*.{ts,tsx}"],
    plugins: { "better-tailwindcss": betterTailwindcss },
    settings: { "better-tailwindcss": { entryPoint: "app/globals.css" } },
    rules: {
      // ms-*, pe-*, inset-s-*, text-start... instead of ml-*, pr-*, left-*, text-left.
      // Only left and right flip in a right-to-left page, so the rule's
      // top/bottom and size suggestions (mt-4 → mbs-4, w-full → inline-full,
      // size-8 → block-8 inline-8) are switched off. The rule matches the
      // whole class, variants included, so each pattern starts at the
      // beginning or after a variant's colon (md:mt-4).
      "better-tailwindcss/enforce-logical-properties": [
        "error",
        {
          ignore: [
            "(^|:)!?-?(scroll-)?[mp][tb]-",
            "(^|:)!?-?(top|bottom)-",
            "(^|:)!?border-[tb](-|$)",
            "(^|:)!?(min-|max-)?[wh]-",
            "(^|:)!?size-",
          ],
        },
      ],
    },
  },

  // Turns off the formatting rules that Prettier handles. Keep it last.
  prettier,

  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Ours:
    "private/**",
    "coverage/**",
    // Generated by `serwist build` from client/service-worker/sw.ts.
    "public/sw.js",
    // Generated by `pnpm content:build` (ADR 007).
    ".content/**",
    ".content-test/**",
  ]),
]);
