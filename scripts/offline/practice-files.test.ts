import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  checkedWeight,
  kB,
  keepPracticeFiles,
  practiceFiles,
  stylesheetAssets,
} from "./practice-files.ts";

const PAGE = join("server", "app", "(student)", "(practice)", "practice");
const BUILD_MANIFEST = join(PAGE, "page", "build-manifest.json");
const CLIENT_MANIFEST = join(PAGE, "page_client-reference-manifest.js");

/** A client manifest as the build writes it: a script that stores it. */
function clientManifest(lists: unknown): string {
  return `(() => {
const m = ${JSON.stringify(lists)};
(globalThis.__RSC_MANIFEST ??= {})["/(student)/(practice)/practice/page"] = m;
})();`;
}

const LISTS = {
  moduleLoading: { prefix: "" },
  clientModules: {
    "[project]/ui/answer-keypad.tsx": {
      id: 1,
      chunks: ["/_next/static/chunks/page.js", "/_next/static/chunks/lazy.js"],
    },
  },
  entryJSFiles: {
    "[project]/app/layout": ["static/chunks/layout.js"],
    "[project]/app/error": [
      "static/chunks/layout.js",
      "static/chunks/error.js",
    ],
    "[project]/app/(student)/(practice)/practice/page": [
      "static/chunks/layout.js",
      "static/chunks/page.js",
    ],
  },
  entryCSSFiles: {
    "[project]/app/layout": [{ path: "static/chunks/app.css", inlined: false }],
  },
};

/** A small build folder, like `.next`, with the files it names. */
function makeBuild(files: Record<string, string>): string {
  const distDir = mkdtempSync(join(tmpdir(), "darsi-build-"));
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(distDir, file)), { recursive: true });
    writeFileSync(join(distDir, file), text);
  }
  return distDir;
}

const BUILD = {
  [BUILD_MANIFEST]: JSON.stringify({
    polyfillFiles: ["static/chunks/polyfills.js"],
    rootMainFiles: ["static/chunks/runtime.js"],
  }),
  [CLIENT_MANIFEST]: clientManifest(LISTS),
  "static/chunks/runtime.js": "runtime();",
  "static/chunks/polyfills.js": "polyfills();",
  "static/chunks/layout.js": "layout();",
  "static/chunks/error.js": "error();",
  "static/chunks/page.js": "page();",
  "static/chunks/lazy.js": "lazy();",
  "static/chunks/app.css":
    "@font-face{src:url(../media/arabic.woff2)format('woff2')}" +
    "@font-face{src:url(../media/latin.woff2)format('woff2')}",
  "static/media/arabic.woff2": "font",
  "static/media/latin.woff2": "font",
  "static/chunks/teacher.js": 'n({packageName:"@clerk/nextjs"});',
};

const builds: string[] = [];

/** A build folder, removed after the tests. */
function build(files: Record<string, string> = BUILD): string {
  const distDir = makeBuild(files);
  builds.push(distDir);
  return distDir;
}

afterAll(() => {
  for (const distDir of builds) rmSync(distDir, { recursive: true });
});

describe("practiceFiles", () => {
  it("lists the files the practice page loads, without the polyfills", () => {
    expect(practiceFiles(build())).toEqual({
      scripts: [
        "static/chunks/error.js",
        "static/chunks/layout.js",
        "static/chunks/lazy.js",
        "static/chunks/page.js",
        "static/chunks/runtime.js",
      ],
      styles: ["static/chunks/app.css"],
      assets: ["static/media/arabic.woff2", "static/media/latin.woff2"],
    });
  });

  it.each([BUILD_MANIFEST, CLIENT_MANIFEST])(
    "stops the build when %s is missing",
    (missing) => {
      const files = { ...BUILD };
      delete files[missing];
      expect(() => practiceFiles(build(files))).toThrow(
        /Has Next.js changed where its build writes it\?/,
      );
    },
  );

  it("stops the build when a list isn't as expected", () => {
    const distDir = build({
      ...BUILD,
      [BUILD_MANIFEST]: JSON.stringify({ rootMainFiles: [] }),
    });
    expect(() => practiceFiles(distDir)).toThrow(/build-manifest\.json/);
  });

  it("stops the build when the page's own files aren't listed", () => {
    const distDir = build({
      ...BUILD,
      [CLIENT_MANIFEST]: clientManifest({
        ...LISTS,
        entryJSFiles: { "[project]/app/layout": ["static/chunks/layout.js"] },
      }),
    });
    expect(() => practiceFiles(distDir)).toThrow(/own files aren't listed/);
  });

  it("stops the build when the page's stylesheets aren't listed", () => {
    const distDir = build({
      ...BUILD,
      [CLIENT_MANIFEST]: clientManifest({ ...LISTS, entryCSSFiles: {} }),
    });
    expect(() => practiceFiles(distDir)).toThrow(/stylesheets aren't listed/);
  });

  it("runs the client manifest without access to Node.js", () => {
    const distDir = build({
      ...BUILD,
      [CLIENT_MANIFEST]: `process.exit(1);\n${clientManifest(LISTS)}`,
    });
    expect(() => practiceFiles(distDir)).toThrow(/page_client-reference/);
  });
});

describe("stylesheetAssets", () => {
  it("finds the build's files a stylesheet uses", () => {
    const css = [
      "src:url(../media/a.woff2)",
      'src:url("../media/b.woff2")',
      "src:url( '/_next/static/media/c.woff2' )",
    ].join(";");
    expect(stylesheetAssets("static/chunks/app.css", css)).toEqual([
      "static/media/a.woff2",
      "static/media/b.woff2",
      "static/media/c.woff2",
    ]);
  });

  it("leaves out data URLs, other sites and the site's other files", () => {
    const css = [
      "background:url(data:image/png;base64,AAAA)",
      "src:url(https://fonts.example.test/a.woff2)",
      "src:url(//fonts.example.test/b.woff2)",
      "background:url(/icons/icon-192.png)",
      "filter:url(#shadow)",
    ].join(";");
    expect(stylesheetAssets("static/chunks/app.css", css)).toEqual([]);
  });
});

describe("keepPracticeFiles", () => {
  let distDir: string;
  const entry = (file: string) => ({ url: join(distDir, file), revision: "1" });
  const icon = { url: "public/icons/icon-192.png", revision: "1" };

  beforeAll(() => {
    distDir = build();
  });

  it("keeps the practice page's files and the entries from elsewhere", () => {
    const entries = [
      entry("static/chunks/page.js"),
      entry("static/chunks/teacher.js"),
      entry("static/chunks/polyfills.js"),
      icon,
    ];
    expect(
      keepPracticeFiles(entries, distDir, ["static/chunks/page.js"]),
    ).toEqual([entry("static/chunks/page.js"), icon]);
  });

  it("stops the build when a file the page loads isn't in the list", () => {
    expect(() =>
      keepPracticeFiles([entry("static/chunks/page.js")], distDir, [
        "static/chunks/page.js",
        "static/chunks/lazy.js",
      ]),
    ).toThrow(/not found: .*static\/chunks\/lazy\.js/);
  });

  it("stops the build when a file kept holds Clerk's code", () => {
    expect(() =>
      keepPracticeFiles([entry("static/chunks/teacher.js")], distDir, [
        "static/chunks/teacher.js",
      ]),
    ).toThrow(/holds Clerk's code: .*teacher\.js/);
  });
});

describe("checkedWeight", () => {
  it("weighs the scripts compressed", () => {
    const distDir = build();
    const weight = checkedWeight(distDir, [
      "static/chunks/page.js",
      "static/chunks/lazy.js",
    ]);
    expect(weight).toBeGreaterThan(0);
    expect(weight).toBeLessThan(
      "page();".length + "lazy();".length + 2 * 10, // brotli's few bytes
    );
  });

  it("stops the build above the budget", () => {
    const distDir = build();
    expect(() => checkedWeight(distDir, ["static/chunks/page.js"], 1)).toThrow(
      /over its budget: .* kB compressed, 0\.0 kB allowed/,
    );
  });

  it("shows sizes in kB", () => {
    expect(kB(191_550)).toBe("191.6 kB");
    expect(kB(250_000)).toBe("250.0 kB");
  });
});
