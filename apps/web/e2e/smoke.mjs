/**
 * Route-level smoke checks for the split-content web app (PERF-01).
 *
 * The point of these is what a unit test cannot see: that each screen fetches
 * only the content chunks it actually needs. Before the split every route
 * shipped the whole 60 MB course inside its JS bundle, and nothing failed —
 * it was just enormous. So the size and request-count assertions here are the
 * real regression guard, not the render assertions.
 *
 * Run against a built app; see e2e/browser.mjs for how to start one.
 */
import { BASE, OUT, launch, reporter, requireServer, sleep } from "./browser.mjs";

const uuid = (n) => `${String(n).padStart(8, "0")}-0000-4000-8000-${String(n).padStart(12, "0")}`;

await requireServer();
const { check, finish } = reporter();
const browser = await launch();

/**
 * A page that records what it fetched. `seedEvents` primes guest progress in
 * localStorage, which is why none of this needs the API or a database.
 */
async function newPage(seedEvents) {
  const page = await browser.newPage();
  await page.setViewport({ width: 780, height: 1000, deviceScaleFactor: 1.5 });

  const transfers = [];
  page.on("response", async (res) => {
    const url = res.url();
    if (!url.includes("/content/") && !url.includes("/_next/static/")) return;
    let len = Number(res.headers()["content-length"] ?? 0);
    if (!len) {
      try {
        len = (await res.buffer()).length;
      } catch {
        // body already gone; the size just does not count toward the totals
      }
    }
    transfers.push({ url: url.replace(BASE, ""), status: res.status(), len });
  });

  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  // seed on the origin before loading the screen under test
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  if (seedEvents) {
    await page.evaluate(
      (events) => localStorage.setItem("aral.outbox", JSON.stringify(events)),
      seedEvents,
    );
  }
  return { page, transfers, errors };
}

const chunksOf = (transfers) =>
  transfers.filter((t) => t.url.startsWith("/content/")).map((t) => t.url.split("?")[0]);

const completion = (n, lessonId) => ({
  id: uuid(n),
  type: "lesson_completed",
  lessonId,
  occurredAt: Date.now() - (100 - n) * 60_000,
  perfect: true,
  xp: 10,
});

/* ---------------- course map, fresh guest ---------------- */
{
  const { page, transfers, errors } = await newPage(null);
  await page.goto(BASE, { waitUntil: "networkidle0" });

  const hero = await page.$eval(".hero", (el) => el.innerText).catch(() => "");
  check("course map renders a start-here hero", /start here|jump back in/i.test(hero), hero.split("\n")[0]);

  const tabs = await page.$$eval(".section-tab", (els) => els.length);
  check("every section gets a tab", tabs === 8, `${tabs} tabs`);

  const cards = await page.$$(".unit-card");
  check("the unit list is windowed, not 4945 cards", cards.length > 0 && cards.length <= 45, `${cards.length} cards`);

  const jsBytes = transfers.filter((t) => t.url.includes("/_next/static/")).reduce((n, t) => n + t.len, 0);
  const contentBytes = transfers.filter((t) => t.url.startsWith("/content/")).reduce((n, t) => n + t.len, 0);
  check("first load stays under 1 MB of JS", jsBytes < 1_000_000, `${(jsBytes / 1024).toFixed(0)} KB`);
  check("first load stays under 400 KB of content", contentBytes < 400_000, `${(contentBytes / 1024).toFixed(0)} KB`);
  check("the map fetches index + one section + one unit", chunksOf(transfers).length === 3, chunksOf(transfers).join(", "));

  await page.screenshot({ path: `${OUT}/01-course-map.png` });
  check("no console errors on the course map", errors.length === 0, errors[0] ?? "");
  await page.close();
}

/* ---------------- opening a unit is one more request ---------------- */
{
  const { page, transfers, errors } = await newPage(null);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  const before = transfers.filter((t) => t.url.includes("/content/units/")).length;

  // the first card is auto-opened as the current unit, so open the second
  await page.evaluate(() => document.querySelectorAll(".unit-card > summary")[1].click());
  await page.waitForFunction(
    () => document.querySelectorAll(".unit-card")[1].querySelectorAll(".lesson-row").length > 0,
    { timeout: 10_000 },
  );

  const after = transfers.filter((t) => t.url.includes("/content/units/")).length;
  check("opening a unit fetches exactly one more unit chunk", after === before + 1, `${before} -> ${after}`);

  const rows = await page.$$eval(".unit-card:nth-of-type(2) .lesson-row", (els) => els.length);
  check("the opened unit lists its lessons", rows > 0, `${rows} rows`);

  await page.screenshot({ path: `${OUT}/02-unit-open.png` });
  check("no console errors opening a unit", errors.length === 0, errors[0] ?? "");
  await page.close();
}

/* ---------------- lesson deep link ---------------- */
{
  const { page, transfers, errors } = await newPage(null);
  await page.goto(`${BASE}/lesson/greetings-1`, { waitUntil: "networkidle0" });

  check("a lesson deep link renders an exercise", !!(await page.$(".exercise-card")));
  check(
    "the lesson route fetches at most index + lessonmap + section + unit",
    chunksOf(transfers).length <= 4,
    chunksOf(transfers).join(", "),
  );

  await page.screenshot({ path: `${OUT}/03-lesson.png` });
  check("no console errors in a lesson", errors.length === 0, errors[0] ?? "");
  await page.close();
}

/* ---------------- unlock still gates deep links ---------------- */
{
  const { page } = await newPage(null);
  await page.goto(`${BASE}/lesson/formal-register-1`, { waitUntil: "networkidle0" });
  const body = await page.$eval("main", (el) => el.innerText);
  check("a far-ahead lesson is locked for a new guest", /Finish earlier lessons first/.test(body));
  await page.close();
}

{
  const { page } = await newPage(null);
  await page.goto(`${BASE}/lesson/does-not-exist-xyz`, { waitUntil: "networkidle0" });
  const body = await page.$eval("main", (el) => el.innerText);
  check("an unknown lesson id reports not found", /Lesson not found/.test(body));
  await page.close();
}

/* ---------------- seeded progress: a finished unit ---------------- */
{
  const unit = await (await fetch(`${BASE}/content/units/greetings.json`)).json();
  const events = unit.lessons.map((l, i) => completion(i + 1, l.id));

  const { page, errors } = await newPage(events);
  await page.goto(BASE, { waitUntil: "networkidle0" });

  const card = await page.$eval(".unit-card", (el) => el.innerText.replace(/\n/g, " "));
  const n = unit.lessons.length;
  check("a completed unit shows as done", /★ done/.test(card) && new RegExp(`${n}/${n}`).test(card), card.slice(0, 60));

  const hero = await page.$eval(".hero", (el) => el.innerText.replace(/\n/g, " "));
  check("the hero advances to the next unit", /jump back in/i.test(hero), hero.slice(0, 80));
  await page.screenshot({ path: `${OUT}/05-unit-complete.png` });

  // the unit-completion achievement must survive being computed from stubs
  await page.goto(`${BASE}/stats`, { waitUntil: "networkidle0" });
  const stats = await page.$eval("main", (el) => el.innerText);
  check("stats awards the unit-complete achievement", /Yugto Tapos/.test(stats));
  await page.screenshot({ path: `${OUT}/06-stats.png` });
  check("no console errors on stats", errors.length === 0, errors[0] ?? "");
  await page.close();
}

/* ---------------- phrasebook ---------------- */
{
  const { page, transfers, errors } = await newPage(null);
  await page.goto(`${BASE}/words`, { waitUntil: "networkidle0" });

  const rows = await page.$$eval(".word-row", (els) => els.length);
  check("the phrasebook lists vocab", rows > 100, `${rows} words`);
  check("the phrasebook fetches only vocab.json", chunksOf(transfers).every((u) => u.includes("vocab")), chunksOf(transfers).join(", "));

  await page.type(".search-input", "salamat");
  await sleep(300);
  const filtered = await page.$$eval(".word-row", (els) => els.length);
  check("phrasebook search filters", filtered > 0 && filtered < rows, `${filtered} matches`);

  await page.screenshot({ path: `${OUT}/07-phrasebook.png` });
  check("no console errors on the phrasebook", errors.length === 0, errors[0] ?? "");
  await page.close();
}

/* ---------------- section switching ---------------- */
{
  const { page, transfers, errors } = await newPage(null);
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.querySelectorAll(".section-tab")[4].click());
  await page.waitForFunction(() => document.querySelectorAll(".unit-card").length > 0, { timeout: 10_000 });

  const sections = transfers
    .filter((t) => t.url.includes("/content/sections/"))
    .map((t) => t.url.split("/").pop().split("?")[0]);
  check("switching section fetches that section's chunk", sections.length >= 2, sections.join(", "));

  await page.screenshot({ path: `${OUT}/08-section-switch.png` });
  check("no console errors switching sections", errors.length === 0, errors[0] ?? "");
  await page.close();
}

await browser.close();
finish();
