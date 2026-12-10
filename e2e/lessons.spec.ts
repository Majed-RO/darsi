import { expect, type Page, test } from "@playwright/test";

import { ar } from "@/messages/ar";
import { gradeName } from "@/messages/grades";

import { expectNoSeriousA11yProblems } from "./helpers/axe";
import { storeStudent, waitForOfflineCopy } from "./helpers/offline";
import { addMath7, firstSignIn, newStudents } from "./helpers/students";

// Journey 3's start: a student finds their class's subject in the practice
// app, its units and skills, and reads a lesson, which the phone keeps for
// offline use. The lessons are the sample's (content-sample/).

const text = ar.practice;
const MATH_7 = { curriculum: "palestine", subject: "math", grade: 7 };

function screenTitle(page: Page) {
  return page.getByRole("heading", { level: 1 });
}

test("a student opens their subject, its units and a lesson, which also opens offline", async ({
  page,
  context,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "سلمى");
  await addMath7(page);
  await firstSignIn(page, slip!, "سلمى");

  // The first screen: the subjects of the student's class.
  await expect(screenTitle(page)).toHaveText(text.subjects.title);
  const subject = page.getByRole("link", { name: /الرياضيات/ });
  await expect(subject).toContainText(gradeName(7));
  await expectNoSeriousA11yProblems(page);

  // The subject: its units in teaching order, each with its skills.
  await subject.click();
  await expect(page).toHaveURL(/\/practice#palestine\/math\/grade-7$/);
  await expect(screenTitle(page)).toHaveText(
    ["الرياضيات", gradeName(7)].join(ar.common.separator),
  );
  const units = page.getByRole("heading", { level: 2 });
  await expect(units).toHaveText([
    "ترتيب العمليات",
    `عرض تجريبي: الأعداد السالبة${text.subject.draft}`,
  ]);
  await expect(
    page.getByRole("link", { name: "ضرب عددين صغيرين" }),
  ).toContainText(text.subject.review);
  await expectNoSeriousA11yProblems(page);

  // A lesson, read from the top, with its quick check's answer on request.
  await page.getByRole("link", { name: "ترتيب العمليات مع الأقواس" }).click();
  await expect(screenTitle(page)).toHaveText("ترتيب العمليات مع الأقواس");
  await expect(screenTitle(page)).toBeFocused();
  await expect(page.getByText(text.lesson.objective)).toBeVisible();
  const check = page.getByRole("region", { name: text.lesson.check });
  const answer = check.getByText("٢٠", { exact: true });
  await expect(answer).toBeHidden();
  await check.getByText(text.lesson.showAnswer).click();
  await expect(answer).toBeVisible();
  await expectNoSeriousA11yProblems(page);

  // The phone's back button goes back up, screen by screen.
  await page.goBack();
  await expect(units.first()).toHaveText("ترتيب العمليات");
  await page.goForward();
  await expect(screenTitle(page)).toHaveText("ترتيب العمليات مع الأقواس");

  // Offline, the lesson opens from the phone.
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expect(screenTitle(page)).toHaveText("ترتيب العمليات مع الأقواس");
  await context.setOffline(false);
});

test.describe("on a phone that knows its student", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/practice");
  });

  test("a class without subjects says none was added yet", async ({ page }) => {
    await storeStudent(page, []);
    await page.reload();

    await expect(screenTitle(page)).toHaveText(text.subjects.title);
    await expect(page.getByText(text.subjects.none)).toBeVisible();
  });

  test("another class's subject, or an unknown address, opens the student's subjects", async ({
    page,
  }) => {
    await storeStudent(page, [MATH_7]);
    for (const hash of ["#palestine/science/grade-7", "#palestine/math"]) {
      await page.goto(`/practice${hash}`);
      await page.reload();
      await expect(screenTitle(page)).toHaveText(text.subjects.title);
    }
    // A lesson the content doesn't have opens its subject.
    await page.goto(
      "/practice#palestine/math/grade-7/order-of-operations/gone",
    );
    await page.reload();
    await expect(page.getByRole("heading", { level: 2 }).first()).toHaveText(
      "ترتيب العمليات",
    );
  });

  test("a phone that signed in before subjects were sent asks to sign in again", async ({
    page,
  }) => {
    await storeStudent(page, undefined);
    await page.reload();

    await expect(page.getByText(text.subjects.signInAgain)).toBeVisible();
    await expect(
      page.getByRole("main").getByRole("link", { name: text.subjects.signIn }),
    ).toHaveAttribute("href", "/sign-in?switch");
  });
});
