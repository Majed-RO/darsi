// Runs in every Vercel build, before `pnpm build` (see package.json's
// vercel-build): downloads the content repository into CONTENT_DIR (ADR 007).
// The token goes only in a request header, never in a URL or the log.

import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { contentSourcePlan, githubProblem } from "./content-source.ts";

const plan = contentSourcePlan(process.env, process.cwd());

if (plan.kind === "skip") {
  console.log(`Content: not fetched. ${plan.reason}`);
  process.exit(0);
}
if (plan.kind === "fail") {
  console.error(`Stopping the build: ${plan.reason}`);
  process.exit(1);
}

const { repo, ref, dir, token } = plan;
const api = `https://api.github.com/repos/${repo}`;
const headers = {
  Authorization: `Bearer ${token}`,
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "darsi-build",
};

/** A GitHub API request; stops the build with an explanation if it fails. */
async function github(path: string, accept: string): Promise<Response> {
  const response = await fetch(`${api}${path}`, {
    headers: { ...headers, Accept: accept },
  });
  if (!response.ok) {
    console.error(
      `Stopping the build: the content couldn't be fetched. ${githubProblem(response.status, repo, ref)}`,
    );
    process.exit(1);
  }
  return response;
}

// The branch's latest commit, so the log says exactly what was built.
const sha = (
  await (
    await github(
      `/commits/${encodeURIComponent(ref)}`,
      "application/vnd.github.sha",
    )
  ).text()
).trim();

// That commit as a tarball. GitHub redirects to a short-lived download link,
// and fetch doesn't send the token to the other host.
const archive = await github(`/tarball/${sha}`, "application/vnd.github+json");
const work = await mkdtemp(join(tmpdir(), "darsi-content-"));
const file = join(work, "content.tar.gz");
await writeFile(file, new Uint8Array(await archive.arrayBuffer()));

await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });
// The archive holds one top folder named after the commit; its contents go
// straight into CONTENT_DIR.
const tar = spawnSync(
  "tar",
  ["-xzf", file, "--strip-components=1", "-C", dir],
  {
    stdio: "inherit",
  },
);
await rm(work, { recursive: true, force: true });
if (tar.status !== 0) {
  console.error(
    "Stopping the build: the content's archive couldn't be unpacked.",
  );
  process.exit(1);
}

console.log(
  `Content: fetched ${repo} at ${sha.slice(0, 12)} (${ref}) into ${dir}.`,
);
