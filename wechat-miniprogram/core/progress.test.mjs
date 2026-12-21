import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "progress.js"), "utf8");
const here = path.dirname(fileURLToPath(import.meta.url));
const vendorModule = { exports: {} };
new Function("exports", "module", fs.readFileSync(path.join(here, "vendor/ts-fsrs.js"), "utf8"))(vendorModule.exports, vendorModule);
const srsModule = { exports: {} };
new Function("require", "module", fs.readFileSync(path.join(here, "srs.js"), "utf8"))((id) => {
  if (id === "./vendor/ts-fsrs") return vendorModule.exports;
  throw new Error(`Unexpected import ${id}`);
}, srsModule);
const moduleShim = { exports: {} };
new Function("require", "module", source)((id) => {
  if (id === "./srs") return srsModule.exports;
  throw new Error(`Unexpected import ${id}`);
}, moduleShim);
const {
  applyAnswer,
  addSpeakingRound,
  addTypingRound,
  emptyProgress,
  getCurrentStreak,
  getActivityCalendar,
  getReviewForecast,
  getDueIds,
  getSpeakingStats,
  getTodayAnswers,
  getTodayNewWords,
  sanitizeProgress,
  setDailyGoal,
  setRetention,
  setStudyLevel,
  setActiveSession,
  todayKey,
  toggleFavorite,
  toggleKnown,
} = moduleShim.exports;
const { gradeFor, Rating } = srsModule.exports;

test("maps answer speed to FSRS grades", () => {
  assert.equal(gradeFor(false, 1000, "meaning"), Rating.Again);
  assert.equal(gradeFor(true, 2000, "meaning"), Rating.Good);
  assert.equal(gradeFor(true, 12000, "meaning"), Rating.Hard);
  assert.equal(gradeFor(true, 4000, "spell"), Rating.Easy);
});

test("records answer counts while adding each word to the seen list once", () => {
  const date = new Date(2026, 11, 18, 12);
  const first = applyAnswer(emptyProgress(), "harbour", true, date);
  const second = applyAnswer(first, "harbour", false, date);

  assert.deepEqual(second.seenIds, ["harbour"]);
  assert.deepEqual(second.incorrectIds, ["harbour"]);
  assert.equal(second.answers, 2);
  assert.equal(second.correct, 1);
  assert.deepEqual(second.revlog.map(({ id, g }) => ({ id, g })), [
    { id: "harbour", g: Rating.Good },
    { id: "harbour", g: Rating.Again },
  ]);
  assert.deepEqual(second.days[todayKey(date)], { answers: 2, correct: 1, newWords: 1, seconds: 0 });
  assert.deepEqual(applyAnswer(second, "harbour", true, date).incorrectIds, []);
});

test("tracks newly encountered words and bounded active answer time per day", () => {
  const date = new Date(2026, 11, 18, 12);
  let progress = applyAnswer(emptyProgress(), "harbour", true, date, undefined, 4200);
  progress = applyAnswer(progress, "harbour", false, date, undefined, 800000);
  assert.deepEqual(progress.days[todayKey(date)], { answers: 2, correct: 1, newWords: 1, seconds: 304 });
});

test("sanitizes malformed progress without discarding valid word ids", () => {
  const clean = sanitizeProgress({
    version: 1,
    seenIds: ["harbour", 4, "harbour"],
    answers: -9,
    correct: "bad",
    days: { "2026-12-18": { answers: 3, correct: 1 }, broken: { answers: 9, correct: 9 } },
  });

  assert.deepEqual(clean.seenIds, ["harbour"]);
  assert.equal(clean.answers, 0);
  assert.equal(clean.correct, 0);
  assert.deepEqual(clean.days, { "2026-12-18": { answers: 3, correct: 1, newWords: 0, seconds: 0 } });
  assert.equal(clean.version, 3);
  assert.deepEqual(clean.favoriteIds, []);
  assert.deepEqual(clean.incorrectIds, []);
});

test("uses the local calendar date for daily totals", () => {
  assert.equal(todayKey(new Date(2026, 0, 2, 23, 59)), "2026-01-02");
});

test("stores and sanitizes offline speaking practice rounds", () => {
  const at = Date.now();
  const progress = addSpeakingRound(emptyProgress(), { at, items: 4.8, seconds: 91.9 });
  assert.deepEqual(progress.speaking, [{ at, items: 4, seconds: 91 }]);
  const restored = sanitizeProgress(JSON.parse(JSON.stringify(progress)));
  assert.deepEqual(restored.speaking, progress.speaking);
  assert.deepEqual(sanitizeProgress({ version: 1, seenIds: [], speaking: [{ at: "bad", items: 1, seconds: 2 }] }).speaking, []);
});

test("persists sentence dictation performance", () => {
  const at = Date.now();
  const progress = addTypingRound(emptyProgress(), { at, mode: "dictation", items: 8, wpm: 32, accuracy: 94 });
  assert.deepEqual(progress.typing, [{ at, mode: "dictation", items: 8, wpm: 32, accuracy: 94 }]);
  assert.deepEqual(sanitizeProgress(JSON.parse(JSON.stringify(progress))).typing, progress.typing);
});

test("summarizes speaking practice totals and groups sentences by local day", () => {
  const today = new Date(2026, 11, 19, 12);
  const yesterday = new Date(2026, 11, 18, 22);
  let progress = addSpeakingRound(emptyProgress(), { at: yesterday.getTime(), items: 3, seconds: 65 });
  progress = addSpeakingRound(progress, { at: today.getTime(), items: 2, seconds: 40 });
  const stats = getSpeakingStats(progress, today);

  assert.equal(stats.items, 5);
  assert.equal(stats.seconds, 105);
  assert.deepEqual(stats.week.slice(-2), [
    { key: "2026-12-18", items: 3 },
    { key: "2026-12-19", items: 2 },
  ]);
});

test("migrates version one progress and bounds the daily goal", () => {
  const migrated = sanitizeProgress({ version: 1, seenIds: ["one"], answers: 2, correct: 1, days: {} });
  assert.equal(migrated.version, 3);
  assert.equal(migrated.dailyGoal, 10);
  assert.equal(setDailyGoal(migrated, 100).dailyGoal, 30);
  assert.equal(setDailyGoal(migrated, 1).dailyGoal, 5);
  assert.equal(setStudyLevel(migrated, "B1").startLevel, "B1");
  assert.equal(setStudyLevel(migrated, "unknown").startLevel, "all");
  assert.equal(migrated.retention, 0.9);
  assert.equal(setRetention(migrated, 0.95).retention, 0.95);
  assert.equal(setRetention(migrated, 0.85).retention, 0.85);
  assert.equal(setRetention(migrated, 0.2).retention, 0.7);
});

test("uses FSRS cards to schedule reviews and persists them across reloads", () => {
  const at = new Date(2026, 11, 20, 12).getTime();
  const first = applyAnswer(emptyProgress(), "harbour", true, new Date(at), 4);
  assert.ok(first.cards.harbour);
  assert.equal(first.reviewAt.harbour, first.cards.harbour.due);
  assert.ok(first.cards.harbour.due > at);
  const restored = sanitizeProgress(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(restored.cards.harbour, first.cards.harbour);
  const lapse = applyAnswer(restored, "harbour", false, new Date(at + 30 * 86400000));
  assert.equal(lapse.cards.harbour.lapses, 1);
  assert.equal(lapse.reviewAt.harbour, lapse.cards.harbour.due);
  assert.equal(lapse.revlog.length, 2);
  assert.equal(lapse.revlog[1].g, Rating.Again);
});

test("tracks favorites, today's work, and consecutive study days", () => {
  const firstDay = new Date(2026, 11, 17, 12);
  const secondDay = new Date(2026, 11, 18, 12);
  let progress = applyAnswer(emptyProgress(), "harbour", true, firstDay);
  progress = applyAnswer(progress, "island", false, firstDay);
  progress = applyAnswer(progress, "bridge", true, secondDay);
  progress = toggleFavorite(progress, "harbour");
  assert.deepEqual(progress.favoriteIds, ["harbour"]);
  assert.equal(getTodayAnswers(progress, secondDay), 1);
  assert.equal(getTodayNewWords(progress, secondDay), 1);
  assert.equal(getCurrentStreak(progress, secondDay), 2);
  assert.deepEqual(getDueIds(progress, secondDay.getTime()), ["harbour", "island"]);
  assert.deepEqual(getDueIds(progress, new Date(2026, 11, 20).getTime()), ["harbour", "island", "bridge"]);
});

test("builds a 91-day activity calendar with aligned weeks and streak statistics", () => {
  const today = new Date(2026, 11, 20, 13);
  let progress = emptyProgress();
  for (const day of [new Date(2026, 11, 18, 12), new Date(2026, 11, 19, 12), today]) {
    progress = applyAnswer(progress, `word-${day.getDate()}`, true, day);
  }
  const calendar = getActivityCalendar(progress, today);
  assert.equal(calendar.weeks.flat().filter(Boolean).length, 91);
  assert.equal(calendar.weeks.flat().at(-1), null);
  assert.equal(calendar.activeDays, 3);
  assert.equal(calendar.totalAnswers, 3);
  assert.equal(calendar.longestStreak, 3);
  assert.equal(calendar.today, "2026-12-20");
  assert.ok(calendar.weeks.flat().some((cell) => cell?.today && cell.key === calendar.today));
});

test("forecasts scheduled reviews for the next seven local days and excludes known words", () => {
  const today = new Date(2026, 11, 20, 12);
  let progress = emptyProgress();
  for (const [id, due] of [["overdue", new Date(2026, 11, 19, 10)], ["today", new Date(2026, 11, 20, 20)], ["tomorrow", new Date(2026, 11, 21, 8)], ["known", new Date(2026, 11, 20, 9)]]) {
    progress = applyAnswer(progress, id, true, new Date(2026, 11, 10, 12));
    progress.cards[id].due = due.getTime();
    progress.reviewAt[id] = due.getTime();
  }
  progress.knownIds.push("known");
  const forecast = getReviewForecast(progress, today);
  assert.equal(forecast.length, 7);
  assert.deepEqual(forecast.slice(0, 3).map((item) => item.count), [2, 1, 0]);
  assert.deepEqual(forecast.slice(0, 2).map((item) => item.label), ["今天", "明天"]);
});

test("known words are skipped by due reviews and can be returned to the path", () => {
  const date = new Date(2026, 11, 19, 12);
  let progress = applyAnswer(emptyProgress(), "harbour", false, date);
  const dueAt = progress.cards.harbour.due;
  assert.deepEqual(getDueIds(progress, dueAt), ["harbour"]);
  progress = toggleKnown(progress, "harbour");
  assert.deepEqual(getDueIds(progress, dueAt), []);
  assert.deepEqual(progress.incorrectIds, []);
  progress = toggleKnown(progress, "harbour");
  assert.deepEqual(getDueIds(progress, dueAt), ["harbour"]);
});

test("preserves an in-progress question across app relaunches", () => {
  const question = {
    id: "harbour",
    word: "harbour",
    answerId: "harbour",
    options: [{ id: "harbour", text: "港口" }],
    retry: true,
  };
  const progress = setActiveSession(emptyProgress(), {
    mode: "new",
    questions: [question],
    index: 0,
    completed: 1,
    sessionCorrect: 1,
    answered: true,
    selectedId: "harbour",
    correct: true,
  });
  const restored = sanitizeProgress(JSON.parse(JSON.stringify(progress)));
  assert.equal(restored.session.answered, true);
  assert.equal(restored.session.completed, 1);
  assert.equal(restored.session.questions[0].word, "harbour");
  assert.equal(restored.session.questions[0].retry, true);
});
