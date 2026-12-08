// Where a Vercel build gets its content (ADR 007). The real content lives in
// a private repository; a build downloads it with a read-only token into
// CONTENT_DIR, before `pnpm build` reads it. Without the token, production
// stops, and a preview goes on with the sample content (scripts/content/
// settings.ts says so in the build log).

import { isAbsolute, relative, resolve } from "node:path";

/** The content repository, unless CONTENT_REPO names another. */
export const DEFAULT_CONTENT_REPO = "Majed-RO/darsi-content";
export const DEFAULT_CONTENT_REF = "main";

export type ContentSourceEnv = {
  [name: string]: string | undefined;
  CONTENT_DIR?: string;
  /** A GitHub token that can read the content repository, and nothing else. */
  CONTENT_REPO_TOKEN?: string;
  /** "owner/name", for a fork with its own content. */
  CONTENT_REPO?: string;
  /** The branch to build from. */
  CONTENT_REF?: string;
  VERCEL_ENV?: string;
};

export type ContentSourcePlan =
  | { kind: "skip"; reason: string }
  | { kind: "fail"; reason: string }
  | { kind: "fetch"; repo: string; ref: string; dir: string; token: string };

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const REF = /^[A-Za-z0-9_./-]+$/;

/**
 * What to do. `projectRoot` is the folder the build runs in: CONTENT_DIR must
 * be a folder inside it, because it's emptied before the download.
 */
export function contentSourcePlan(
  env: ContentSourceEnv,
  projectRoot: string,
): ContentSourcePlan {
  const dir = env.CONTENT_DIR?.trim();
  const token = env.CONTENT_REPO_TOKEN?.trim();

  if (!dir) {
    return { kind: "skip", reason: "CONTENT_DIR isn't set." };
  }
  if (!token) {
    return env.VERCEL_ENV === "production"
      ? {
          kind: "fail",
          reason:
            "CONTENT_REPO_TOKEN isn't set, so the content can't be fetched.",
        }
      : { kind: "skip", reason: "CONTENT_REPO_TOKEN isn't set." };
  }

  const inside = relative(projectRoot, resolve(projectRoot, dir));
  if (
    inside === "" ||
    inside.startsWith("..") ||
    isAbsolute(inside) ||
    inside === "content-sample" ||
    inside.startsWith("content-sample/")
  ) {
    return {
      kind: "fail",
      reason: `CONTENT_DIR (${dir}) must be a folder inside the project, other than the sample.`,
    };
  }

  const repo = env.CONTENT_REPO?.trim() || DEFAULT_CONTENT_REPO;
  const ref = env.CONTENT_REF?.trim() || DEFAULT_CONTENT_REF;
  if (!REPO.test(repo)) {
    return {
      kind: "fail",
      reason: `CONTENT_REPO (${repo}) must be "owner/name".`,
    };
  }
  if (!REF.test(ref) || ref.includes("..")) {
    return {
      kind: "fail",
      reason: `CONTENT_REF (${ref}) isn't a branch name.`,
    };
  }
  return { kind: "fetch", repo, ref, dir: inside, token };
}

/** What a failed GitHub request most likely means, for the build log. */
export function githubProblem(
  status: number,
  repo: string,
  ref: string,
): string {
  switch (status) {
    case 401:
      return "GitHub refused the token: it's wrong, expired or deleted. Make a new one and replace CONTENT_REPO_TOKEN.";
    case 403:
      return "GitHub refused the request: the token may lack read access to the repository's contents, or a rate limit was hit.";
    case 404:
    case 422:
      return `GitHub found nothing at ${repo} (${ref}): the token can't see that repository, or it has no such branch yet.`;
    default:
      return `GitHub answered ${status}.`;
  }
}
