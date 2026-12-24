import { devices, expect, type Page, test } from "@playwright/test";

import { sessionEndedAddress } from "@/client/session-ended";
import { ROUND_LENGTH } from "@/domain/practice-round";
import { ar } from "@/messages/ar";

import { headerName, signOut } from "./helpers/menu";
import { syncLine, waitForOfflineCopy } from "./helpers/offline";
import { MULTIPLY, multiply, signedInStudent } from "./helpers/practice";
import {
  addMath7,
  digitsOf,
  firstSignIn,
  greeting,
  newStudents,
  ownPin,
  practiceOpened,
  readSlip,
  type ShownSlip,
  tap,
} from "./helpers/students";

// Journeys 5, 6 and 7, and journey 2's last step (ADR 015): a student's
// answers wait on the phone and go to the server, each once, when a round
// ends, when the connection returns, or when the student signs in again; a
// session the server ended keeps them waiting until then. Each sync brings
// back the student's answers from their other phones, and a student the
// teacher deleted leaves the phone, waiting answers too, once it's back
// online.

const SYNC = "/api/sync";
const SUBJECT = "/practice#palestine/math/grade-7";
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

/**
 * The IDs the server says it has, from every sync's answer so far. Each
 * answer is read as it arrives, since a reload drops it, and one that can't
 * be read, such as one still arriving when the test ends, counts as empty.
 */
function watchStored(page: Page): () => Promise<string[]> {
  const answers: Promise<string[]>[] = [];
  page.on("response", (response) => {
    if (!response.url().endsWith(SYNC) || !response.ok()) return;
    answers.push(
      response.json().then(
        (answer: { stored: string[] }) => answer.stored,
        () => [],
      ),
    );
  });
  return async () => [...new Set((await Promise.all(answers)).flat())];
}

/** The IDs of the answers saved on the phone. */
function savedIds(page: Page): Promise<string[]> {
  return storeKeys(page, "attempts");
}

/** The keys of one of the phone's stores (client/store.ts), sorted. */
function storeKeys(
  page: Page,
  store: "attempts" | "students",
): Promise<string[]> {
  return page.evaluate(async (store) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("darsi");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).getAllKeys();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return keys.map(String).sort();
  }, store);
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
  await practiceOpened(page);
}

/** The teacher resets a student's PIN, from their class page: the new slip. */
async function resetPin(
  page: Page,
  classUrl: string,
  name: string,
): Promise<ShownSlip> {
  await page.goto(classUrl);
  await page
    .getByRole("list", { name: ar.teacher.students.title })
    .getByRole("link", { name: new RegExp(name) })
    .click();
  await page.getByRole("button", { name: ar.teacher.student.reset }).click();
  await page.getByRole("button", { name: ar.teacher.student.resetYes }).click();
  return readSlip(page, name);
}

/** The teacher deletes students, each deletion ending on their class page. */
async function deleteStudents(
  page: Page,
  classUrl: string,
  names: string[],
): Promise<void> {
  await page.goto(classUrl);
  for (const name of names) {
    await page
      .getByRole("list", { name: ar.teacher.students.title })
      .getByRole("link", { name: new RegExp(name) })
      .click();
    await page
      .getByRole("link", { name: ar.teacher.student.deleteLink })
      .click();
    await page
      .getByRole("button", { name: ar.teacher.deleteStudent.confirm })
      .click();
    await expect(page).toHaveURL(classUrl);
  }
}

/** The skills in this state, by their icons, on the subject's screen. */
function skillIcon(page: Page, state: keyof typeof ar.practice.skillState) {
  return page.getByRole("button", {
    name: ar.practice.skillState[state].title,
  });
}

/** The page's sync finding that the student's session has ended. */
function sessionRefused(page: Page) {
  return page.waitForResponse(
    (response) => response.url().endsWith(SYNC) && response.status() === 401,
  );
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
  expect((await stored()).sort()).toEqual([...saved].sort());

  // Opening the app again syncs once more, and sends nothing.
  const openingSync = page.waitForResponse((r) => r.url().endsWith(SYNC));
  await page.reload();
  await openingSync;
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
  await page.goto(SUBJECT);
  await expect(skillIcon(page, "practising")).toHaveCount(1);

  // She switches student: the phone keeps her answer, and lists it.
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: signInText.students.heading }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "ليلى" })).toContainText(
    ar.sync.waiting.one,
  );

  // Sara signs in with her code: none of Laila's answers is hers, or sent
  // with hers, and nothing of Laila's progress shows.
  await signInWithCode(page, sara!, "سارة");
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  expect(sent).toEqual([]);
  await page.goto(SUBJECT);
  await expect(skillIcon(page, "not-started").first()).toBeVisible();
  await expect(skillIcon(page, "practising")).toHaveCount(0);
  await expect(headerName(page, "ليلى")).toHaveCount(0);

  // Laila signs in again, and her answer is sent.
  await signOut(page);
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
  await signOut(page);
  await signInWithCode(page, sara!, "سارة");

  // A tab still showing Laila, whose sync found her session ended, opens
  // the sign-in page to switch: Sara stays signed in.
  await page.goto(sessionEndedAddress("/sign-in?switch", lailasId));
  await expect(page).toHaveURL(/\/practice$/);
  await expect(headerName(page, "سارة")).toBeVisible();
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
  const reset = await resetPin(page, classUrl, "يوسف");

  // Opening the practice app syncs: the server refuses the old session, so
  // the answer stays on the phone, and the sign-in page opens.
  const refused = sessionRefused(page);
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

test("after a PIN reset, the phone stops taking the old PIN once it's online, with no answer waiting", async ({
  page,
  context,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "يوسف");
  const classUrl = page.url();
  await firstSignIn(page, slip!, "يوسف");
  await resetPin(page, classUrl, "يوسف");

  // Opened again, Darsi finds the session ended while its lock is on screen.
  const opened = await context.newPage();
  const refused = sessionRefused(opened);
  await opened.goto("/practice");
  await refused;
  await expect(
    opened.getByRole("heading", { name: signInText.students.heading }),
  ).toBeVisible();

  // The old PIN has nowhere left to open Darsi: he has to sign in again.
  await opened.goto("/practice");
  await expect(
    opened.getByRole("banner").getByText(ar.practice.student.nobody),
  ).toBeVisible();
  await expect(greeting(opened, "يوسف")).toHaveCount(0);
});

test("a student's answers reach their other phone, and come back from it", async ({
  page,
  browser,
}) => {
  test.slow();
  const [slip] = await newStudents(page, "ليلى");
  await addMath7(page);
  await firstSignIn(page, slip!, "ليلى");
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  // Opened again, the practice app sends her answer.
  await page.reload();
  await expect(syncLine(page)).toHaveText(ar.sync.allSent);
  const fromFirstPhone = await savedIds(page);
  expect(fromFirstPhone).toHaveLength(1);

  // On another phone, she signs in with her code and her own PIN, and its
  // first sync brings her answer.
  const otherPhone = await browser.newContext({
    ...devices["Galaxy S5"],
    baseURL: new URL(page.url()).origin,
    locale: "ar",
    timezoneId: "Asia/Hebron",
  });
  const other = await otherPhone.newPage();
  await other.goto(`/sign-in#${digitsOf(slip!)}`);
  await expect(greeting(other, "ليلى")).toBeVisible();
  await tap(other, ownPin(slip!));
  await expect(other).toHaveURL(/\/practice$/);
  await expect.poll(() => savedIds(other)).toEqual(fromFirstPhone);
  await expect(syncLine(other)).toHaveText(ar.sync.allSent);

  // An answer there reaches the first phone at its next sync.
  await other.goto(`${MULTIPLY}/practice`);
  await answerOne(other);
  await other.reload();
  await expect(syncLine(other)).toHaveText(ar.sync.allSent);
  const fromBoth = await savedIds(other);
  expect(fromBoth).toHaveLength(2);
  await page.reload();
  await expect.poll(() => savedIds(page)).toEqual(fromBoth);
  await otherPhone.close();
});

test("students the teacher deleted leave the phone once it's back online, waiting answers too", async ({
  page,
  context,
}) => {
  test.slow();
  const [mona, khaled] = await newStudents(page, "منى", "خالد");
  await addMath7(page);
  const classUrl = page.url();

  // Each answers a question on the same phone, which waits there.
  await firstSignIn(page, mona!, "منى");
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  await signOut(page);
  await signInWithCode(page, khaled!, "خالد");
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  await expect(syncLine(page)).toContainText(ar.sync.waiting.one);
  await waitForOfflineCopy(page);

  await deleteStudents(page, classUrl, ["منى", "خالد"]);

  // Offline, the phone can't know: everything stays.
  await context.setOffline(true);
  await page.goto(MULTIPLY);
  await expect(headerName(page, "خالد")).toBeVisible();
  expect(await savedIds(page)).toHaveLength(2);
  expect(await storeKeys(page, "students")).toHaveLength(2);

  // Back online, both students leave the phone with their answers, and the
  // sign-in page opens on the code screen, since nobody is left to list.
  await context.setOffline(false);
  await expect(
    page.getByRole("heading", { name: signInText.code.heading }),
  ).toBeVisible();
  await expect.poll(() => storeKeys(page, "students")).toEqual([]);
  expect(await savedIds(page)).toEqual([]);
});

test("students the teacher deleted leave the sign-in page's list when the connection returns", async ({
  page,
  context,
}) => {
  test.slow();
  const [mona, khaled] = await newStudents(page, "منى", "خالد");
  await addMath7(page);
  const classUrl = page.url();
  await firstSignIn(page, mona!, "منى");
  await page.goto(`${MULTIPLY}/practice`);
  await answerOne(page);
  await signOut(page);
  await signInWithCode(page, khaled!, "خالد");
  await signOut(page);
  const names = ["منى", "خالد"].map((name) =>
    page.getByRole("button", { name }),
  );
  for (const name of names) await expect(name).toBeVisible();

  // The phone stays on its list, which the teacher's deletion doesn't reach.
  const teacher = await context.newPage();
  await deleteStudents(teacher, classUrl, ["منى", "خالد"]);
  await teacher.close();
  await context.setOffline(true);
  for (const name of names) await expect(name).toBeVisible();

  await context.setOffline(false);
  await expect(
    page.getByRole("heading", { name: signInText.code.heading }),
  ).toBeVisible();
  await expect.poll(() => storeKeys(page, "students")).toEqual([]);
  expect(await savedIds(page)).toEqual([]);
});
