/**
 * Play a whole lesson through the real UI, answering every exercise
 * correctly, then check the completion screen and the progress it wrote.
 *
 * The content split changed where exercises, audio text and the achievement
 * course-structure come from, and all three converge in the player — so this
 * drives it end to end rather than asserting on renders.
 *
 * Exercises are answered by index: the session plays them in authored order
 * and every answer here is correct, so screen N is lesson.exercises[N].
 */
import { BASE, OUT, launch, reporter, requireServer, sleep } from "./browser.mjs";

const LESSON = process.env.LESSON ?? "greetings-1";
const UNIT = process.env.UNIT ?? "greetings";

await requireServer();
const { check, finish } = reporter();

const unit = await (await fetch(`${BASE}/content/units/${UNIT}.json`)).json();
const lesson = unit.lessons.find((l) => l.id === LESSON);
if (!lesson) throw new Error(`no lesson ${LESSON} in unit ${UNIT}`);
console.log(`playing ${LESSON}: ${lesson.exercises.map((e) => e.type).join(", ")}\n`);

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 780, height: 1000, deviceScaleFactor: 1.5 });

const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.goto(`${BASE}/lesson/${LESSON}`, { waitUntil: "networkidle0" });

/**
 * Click the element whose text is `text`. Choice and pair buttons carry a
 * keyboard-hint span, so their text *contains* the label; word chips must
 * match exactly or "ka" would hit "kamusta".
 */
const clickByText = (selector, text, mode = "exact") =>
  page.evaluate(
    (sel, t, m) => {
      const want = t.trim().toLowerCase();
      const el = [...document.querySelectorAll(sel)].find((b) => {
        const got = b.innerText.trim().toLowerCase();
        return m === "exact" ? got === want : got.includes(want);
      });
      if (!el) return false;
      el.click();
      return true;
    },
    selector,
    text,
    mode,
  );

const played = [];
let graded = 0;

for (const ex of lesson.exercises) {
  await page.waitForSelector(".exercise-card", { timeout: 8000 });
  played.push(ex.type);

  if (ex.type === "choice") {
    if (!(await clickByText(".choice-btn", ex.answer, "contains")))
      throw new Error(`choice: no button for "${ex.answer}" (${ex.id})`);
  } else if (ex.type === "translate_taps" || ex.type === "listen") {
    for (const word of ex.answer.replace(/[.,!?¡¿;:]/g, "").split(/\s+/).filter(Boolean)) {
      if (!(await clickByText(".word-bank .word-chip:not(.used)", word)))
        throw new Error(`taps: no chip for "${word}" (${ex.id})`);
      await sleep(50);
    }
  } else if (ex.type === "fill_blank") {
    if (ex.options) {
      if (!(await clickByText(".word-bank .word-chip", ex.answer)))
        throw new Error(`fill: no option "${ex.answer}" (${ex.id})`);
    } else {
      await page.click(".blank-input");
      await page.type(".blank-input", ex.answer);
    }
  } else if (ex.type === "match_pairs") {
    for (const pair of ex.pairs) {
      await clickByText(".pairs-grid .pair-btn", pair.left, "contains");
      await sleep(80);
      await clickByText(".pairs-grid .pair-btn", pair.right, "contains");
      await sleep(120);
    }
    await sleep(400);
    continue; // MatchView advances itself; it has no Check button
  }

  await sleep(120);
  const checked = await page.evaluate(() => {
    const btn = [...document.querySelectorAll(".player-footer button")].find(
      (b) => !b.disabled && /check/i.test(b.innerText),
    );
    if (!btn) return false;
    btn.click();
    return true;
  });
  if (!checked) throw new Error(`no enabled Check button after answering ${ex.id}`);

  await page.waitForSelector(".player-footer.correct, .player-footer.wrong", { timeout: 6000 });
  const verdict = await page.evaluate(() =>
    document.querySelector(".player-footer.correct") ? "correct" : "wrong",
  );
  if (verdict !== "correct") throw new Error(`${ex.id} (${ex.type}) graded wrong`);
  graded++;
  if (graded === 1) await page.screenshot({ path: `${OUT}/04-lesson-feedback.png` });

  await page.evaluate(() => {
    [...document.querySelectorAll(".player-footer button")]
      .find((b) => /continue/i.test(b.innerText))
      ?.click();
  });
  await sleep(200);
}

check("every exercise in the lesson was played", played.length === lesson.exercises.length, played.join(", "));
check(
  "every checked answer graded correct",
  graded === played.filter((t) => t !== "match_pairs").length,
  `${graded} graded`,
);

await page.waitForSelector(".center-card", { timeout: 8000 });
const summary = await page.$eval(".center-card", (el) => el.innerText);
check("the lesson reaches a completion screen", /Lesson complete|Perfect lesson/.test(summary), summary.split("\n")[1]);
check("the completion screen awards XP", /\+\d+ XP/.test(summary), (summary.match(/\+\d+ XP[^\n]*/) ?? [""])[0]);
check("a flawless run counts as perfect", /Perfect lesson/.test(summary));
await page.screenshot({ path: `${OUT}/09-lesson-complete.png` });

const outbox = await page.evaluate(() => JSON.parse(localStorage.getItem("aral.outbox") ?? "[]"));
const completed = outbox.filter((e) => e.type === "lesson_completed" && e.lessonId === LESSON);
check("a lesson_completed event is written to the outbox", completed.length > 0);
// the completion effect can re-run; /sync rejects duplicates but the outbox
// should not be producing them in the first place
check("it is recorded exactly once", completed.length === 1, `${completed.length} events`);
check(
  "every outbox event id is a v4 UUID",
  outbox.every((e) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(e.id)),
  `${outbox.length} events`,
);

await page.goto(BASE, { waitUntil: "networkidle0" });
const card = await page.$eval(".unit-card", (el) => el.innerText.replace(/\n/g, " "));
check("the map reflects the completed lesson", /1\/\d/.test(card), card.slice(0, 50));

check("no console errors during the playthrough", errors.length === 0, errors[0] ?? "");

await browser.close();
finish();
