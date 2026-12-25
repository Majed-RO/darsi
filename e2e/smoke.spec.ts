import { expect, test } from "@playwright/test";

import { ar } from "@/messages/ar";

import { expectNoSeriousA11yProblems } from "./helpers/axe";

// The teacher pages need a Clerk session: e2e/teacher-sign-in.spec.ts. On a
// new phone, the sign-in page asks for the code (e2e/student-sign-in.spec.ts).
const pages = [
  { path: "/", heading: ar.app.name },
  { path: "/sign-in", heading: ar.studentSignIn.code.heading },
  { path: "/practice", heading: ar.practice.title },
];

for (const { path, heading } of pages) {
  test(`${path} loads in Arabic, right to left, with no serious accessibility problems`, async ({
    page,
  }) => {
    await page.goto(path);

    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expectNoSeriousA11yProblems(page);
  });
}

// The template review page is for `pnpm dev` only (ADR 007); the E2E tests
// run on a production build, like every deployment.
test("the template review page doesn't exist in a production build", async ({
  page,
}) => {
  const response = await page.goto("/dev/templates");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    ar.notFound.title,
  );
});

test("the home page leads to the student and teacher pages", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveTitle(ar.app.name);

  await page.getByRole("link", { name: ar.home.studentEntrance }).click();
  await expect(page).toHaveURL("/sign-in");

  await page.goto("/");
  await page.getByRole("link", { name: ar.home.teacherEntrance }).click();
  // Signed out, the teacher pages start at their sign-in page.
  await expect(page).toHaveURL(/^[^?]*\/teacher\/sign-in(\?|$)/);
});

test("search engines are asked not to list anything", async ({ request }) => {
  for (const path of [
    ...pages.map((page) => page.path),
    "/teacher/sign-in",
    "/manifest.webmanifest",
    "/no-such-page",
  ]) {
    const response = await request.get(path);
    expect(response.headers()["x-robots-tag"], path).toBe("noindex");
  }
});

test("the web app manifest and its icons are served", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBe(true);

  const manifest = (await response.json()) as {
    lang: string;
    dir: string;
    start_url: string;
    icons: { src: string }[];
  };
  expect(manifest).toMatchObject({
    lang: "ar",
    dir: "rtl",
    start_url: "/practice",
  });
  for (const { src } of manifest.icons) {
    expect((await request.get(src)).ok(), src).toBe(true);
  }
});
