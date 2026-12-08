import { describe, expect, it } from "vitest";

import {
  contentSourcePlan,
  DEFAULT_CONTENT_REF,
  DEFAULT_CONTENT_REPO,
  githubProblem,
} from "./content-source.ts";

const ROOT = "/vercel/path0";
const fetchEnv = { CONTENT_DIR: "private/content", CONTENT_REPO_TOKEN: "t" };

describe("contentSourcePlan", () => {
  it("skips the download without CONTENT_DIR", () => {
    expect(contentSourcePlan({ CONTENT_REPO_TOKEN: "t" }, ROOT)).toEqual({
      kind: "skip",
      reason: "CONTENT_DIR isn't set.",
    });
  });

  it("fetches the content repository's main branch into CONTENT_DIR", () => {
    expect(contentSourcePlan(fetchEnv, ROOT)).toEqual({
      kind: "fetch",
      repo: DEFAULT_CONTENT_REPO,
      ref: DEFAULT_CONTENT_REF,
      dir: "private/content",
      token: "t",
    });
  });

  it("takes another repository and branch when they're named", () => {
    expect(
      contentSourcePlan(
        {
          ...fetchEnv,
          CONTENT_REPO: "someone/content",
          CONTENT_REF: "draft/a",
        },
        ROOT,
      ),
    ).toMatchObject({ kind: "fetch", repo: "someone/content", ref: "draft/a" });
  });

  it("stops a production build without the token", () => {
    expect(
      contentSourcePlan(
        { CONTENT_DIR: "private/content", VERCEL_ENV: "production" },
        ROOT,
      ),
    ).toEqual({
      kind: "fail",
      reason: "CONTENT_REPO_TOKEN isn't set, so the content can't be fetched.",
    });
  });

  it("lets a preview go on without the token", () => {
    expect(
      contentSourcePlan(
        { CONTENT_DIR: "private/content", VERCEL_ENV: "preview" },
        ROOT,
      ),
    ).toEqual({ kind: "skip", reason: "CONTENT_REPO_TOKEN isn't set." });
  });

  it.each([
    ".",
    "./",
    "..",
    "../content",
    "/tmp/content",
    "content-sample",
    "content-sample/x",
  ])("refuses to empty %j before the download", (CONTENT_DIR) => {
    expect(contentSourcePlan({ ...fetchEnv, CONTENT_DIR }, ROOT)).toMatchObject(
      { kind: "fail" },
    );
  });

  it("refuses a repository or branch that isn't one", () => {
    expect(
      contentSourcePlan({ ...fetchEnv, CONTENT_REPO: "no-owner" }, ROOT),
    ).toMatchObject({ kind: "fail" });
    expect(
      contentSourcePlan({ ...fetchEnv, CONTENT_REF: "main;rm" }, ROOT),
    ).toMatchObject({ kind: "fail" });
    expect(
      contentSourcePlan({ ...fetchEnv, CONTENT_REF: "../x" }, ROOT),
    ).toMatchObject({ kind: "fail" });
  });
});

describe("githubProblem", () => {
  it("explains the usual refusals, without the token", () => {
    expect(githubProblem(401, "a/b", "main")).toMatch(/refused the token/);
    expect(githubProblem(404, "a/b", "main")).toBe(
      "GitHub found nothing at a/b (main): the token can't see that repository, or it has no such branch yet.",
    );
    expect(githubProblem(500, "a/b", "main")).toBe("GitHub answered 500.");
  });
});
