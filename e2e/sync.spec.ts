import { expect, type Page, test } from "@playwright/test";

import { SESSION_ENDED_KEY } from "@/client/session-ended";
import { ROUND_LENGTH } from "@/domain/practice-round";
import { ar } from "@/messages/ar";

import { syncLine, waitForOfflineCopy } from "./helpers/offline";
import { MULTIPLY, multiply, signedInStudent } from "./helpers/practice";
import {
  addMath7,
  digitsOf,
  firstSignIn,
  greeting,
  newStudents,
  ownPin,
  readSlip,
  type ShownSlip,
  tap,
} from "./helpers/students";

// Journeys 5 and 6, and journey 2's last step (ADR 015): a student's answers
// wait on the phone and go to the server, each once, when a round ends, when
// the connection returns, or when the student signs in again; a session the
// server ended keeps them waiting until then.

const SYNC = "/api/sync";
const round = ar.practice.round;
const signInText = ar.studentSignIn;

/** The IDs of every answer the page sends to the server, once per sending. */
function watchSent(page: Page): string[] {
  const sent: string[] = [];
  page.on("request", (request) => {
    if (!request.url().endsWith(SYNC)) return;
    const body = request.postDataJSON() as { attempts: { id: string }[] };
    sent.push(...body.attempts.map((attempt) => attempt.id));
  });
  return sent;
}

/** The IDs the server says it has, from every sync's answer. */
function watchStored(page: Page): Set<string> {
  const stored = new Set<string>();
  page.on("response", async (response) => {
    if (!response.url().endsWith(SYNC) || !response.ok()) return;
    const answer = (await response.json()) as { stored: string[] };
    for (const id of answer.stored) stored.add(id);
  });
  return stored;
}

/** The IDs of the answers saved on the phone. */
function savedIds(page: Page): Promise<string[]> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const ids = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const request = db
        .transaction("attempts")
        .objectStore("attempts")
        .getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return ids.map(String);
  });
}

/**
 * From the sign-in page's list of students: a new student types their code
 * and signs in for the first time, choosing a PIN.
 */
async function signInWithCode(
  page: Page,
  slip: ShownSlip,
  name: string,
): Promise<void> {
  await page.getByRole("button", { name: signInText.students.newCode }).click();
  await tap(page, digitsOf(slip));
  await expect(greeting(page, name)).toBeVisible();
  await tap(page, slip.pin);
  await expect(
    page.getByRole("heading", { name: signInText.choose.heading }),
  ).toBeVisible();
  await tap(page, ownPin(slip));
  await tap(page, ownPin(slip));
  await expect(page).toHaveURL(/\/practice$/);
}

/** The phone's current student's ID, as the store keeps it. */
function currentStudentId(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const id = await new Promise<unknown>((resolve, reject) => {
      const request = db
        .transaction("device")
        .objectStore("device")
        .get("currentStudentId");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return String(id);
  });
}

/** Answers one multiplication right, on the round screen. */
async function answerOne(page: Page): Promise<void> {
  await multiply(page, true);
  await expect(page.getByRole("button", { name: round.next })).toBeVisible();
}

test("answers given offline wait on the phone, and are sent once when the connection returns", async ({
  page,
  context,
}) => {
  test.slow();
  const sent = watchSent(page);
  const stored = watchStored(page);
  await signedInStudent(page, "رنا");
  await page.goto(`${MULTIPLY}/practice`);
  await expect(page.getByText(`${round.question}١${round.of}٥`)).toBeVisible();

  // Offline, the practice app opens again, and a whole round works.
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.reload();
  await expect(syncLine(page)).toContainText(ar.sync.offline);
  for (let n = 1; n <= ROUND_LENGTH; n++) {
    await multiply(page, true);
    await page
      .getByRole("button", {
        name: n < ROUND_LENGTH ? round.next : round.finish,
      })
      .click();
  }
  await expect(
    page.getByRole("heading", { name: round.summary.title }),
  ).toBeVisible();
  await expect(syncLine(page)).toContainText(`٥${ar.sync.waiting.few}`);
  expect(sent).toEqual([]);

  // Closed and opened again, still offline, the answers still wait.
  await page.reload();
  await expect(syncLine(page)).toContainText(`٥${ar.sync.waiting.few}`);

  // Back online, they're sent at once, each once, and the server has them.
  await context.setOffline(false);
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  const saved = await savedIds(page);
  expect(saved).toHaveLength(ROUND_LENGTH);
  expect([...sent].sort()).toEqual([...saved].sort());
  expect([...stored].sort()).toEqual([...saved].sort());

  // Opening the app again sends nothing more.
  await page.reload();
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  expect(sent).toHaveLength(ROUND_LENGTH);
});

test("a switched-out student's waiting answers are sent when they sign in again", async ({
  page,
}) => {
  test.slow();
  const sent = watchSent(page);
  const [laila, sara] = await newStudents(page, "ليلى", "سارة");
  await addMath7(page);
  await firstSignIn(page, laila!, "ليلى");

  // Laila answers one question: it waits until her round ends.
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  await expect(syncLine(page)).toContainText(ar.sync.waiting.one);
  const [lailasAnswer] = await savedIds(page);

  // She switches student: the phone keeps her answer, and lists it.
  await page.getByRole("link", { name: ar.practice.student.notYou }).click();
  await expect(
    page.getByRole("heading", { name: signInText.students.heading }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "ليلى" })).toContainText(
    ar.sync.waiting.one,
  );

  // Sara signs in with her code: none of Laila's answers is hers, or sent
  // with hers.
  await signInWithCode(page, sara!, "سارة");
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  expect(sent).toEqual([]);

  // Laila signs in again, and her answer is sent.
  await page.getByRole("link", { name: ar.practice.student.notYou }).click();
  await page.getByRole("button", { name: "ليلى" }).click();
  await expect(greeting(page, "ليلى")).toBeVisible();
  await tap(page, ownPin(laila!));
  await expect(page).toHaveURL(/\/practice$/);
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  expect(sent).toEqual([lailasAnswer]);
});

test("a session the sync found ended never signs out a student who signed in since", async ({
  page,
}) => {
  test.slow();
  const [laila, sara] = await newStudents(page, "ليلى", "سارة");
  await addMath7(page);
  await firstSignIn(page, laila!, "ليلى");
  const lailasId = await currentStudentId(page);

  // Sara signs in after her, which ends Laila's session.
  await page.getByRole("link", { name: ar.practice.student.notYou }).click();
  await signInWithCode(page, sara!, "سارة");

  // A tab still showing Laila, whose sync found her session ended, opens
  // the sign-in page to switch: Sara stays signed in.
  await page.evaluate(
    ([key, id]) => sessionStorage.setItem(key!, id!),
    [SESSION_ENDED_KEY, lailasId],
  );
  await page.goto("/sign-in?switch");
  await expect(page).toHaveURL(/\/practice$/);
  await expect(
    page.getByRole("banner").getByText("سارة", { exact: true }),
  ).toBeVisible();
});

test("after a PIN reset, the old session's sync is refused, and the answers wait until the student signs in again", async ({
  page,
}) => {
  test.slow();
  const sent = watchSent(page);
  const [slip] = await newStudents(page, "يوسف");
  await addMath7(page);
  const classUrl = page.url();
  await firstSignIn(page, slip!, "يوسف");
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  await expect(syncLine(page)).toContainText(ar.sync.waiting.one);

  // The teacher resets Yusuf's PIN, which ends his session.
  await page.goto(classUrl);
  await page
    .getByRole("list", { name: ar.teacher.students.title })
    .getByRole("link", { name: /يوسف/ })
    .click();
  await page.getByRole("button", { name: ar.teacher.student.reset }).click();
  await page.getByRole("button", { name: ar.teacher.student.resetYes }).click();
  const reset = await readSlip(page, "يوسف");

  // Opening the practice app syncs: the server refuses the old session, so
  // the answer stays on the phone, and the sign-in page opens.
  const refused = page.waitForResponse(
    (response) => response.url().endsWith(SYNC) && response.status() === 401,
  );
  await page.goto(MULTIPLY);
  await refused;
  await expect(
    page.getByRole("heading", { name: signInText.students.heading }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "يوسف" })).toContainText(
    ar.sync.waiting.one,
  );

  // Signing in with the new temporary PIN, and choosing a PIN, sends it.
  await page.getByRole("button", { name: "يوسف" }).click();
  await expect(greeting(page, "يوسف")).toBeVisible();
  await tap(page, reset.pin);
  await expect(
    page.getByRole("heading", { name: signInText.choose.heading }),
  ).toBeVisible();
  await tap(page, ownPin(reset));
  await tap(page, ownPin(reset));
  await expect(page).toHaveURL(/\/practice$/);
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  expect(new Set(sent).size).toBe(1);
});
