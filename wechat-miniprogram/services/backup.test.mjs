import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "backup.js");
const shim = { exports: {} };
new Function("module", fs.readFileSync(file, "utf8"))(shim);
const { fromWebBackup, makeWebBackup, readBackup } = shim.exports;

const miniProgress = {
  version: 3,
  seenIds: ["harbour"],
  knownIds: ["island"],
  favoriteIds: ["harbour"],
  incorrectIds: ["harbour"],
  reviewAt: { harbour: 2000 },
  repetitions: { harbour: 3 },
  cards: {
    harbour: {
      due: 2000, stability: 8, difficulty: 5, elapsedDays: 2, scheduledDays: 4,
      learningSteps: 0, reps: 3, lapses: 1, state: 2, lastReview: 1000,
    },
  },
  typing: [{ at: 1000, mode: "word", items: 5, wpm: 30, accuracy: 90 }],
  revlog: [{ id: "harbour", g: 3, at: 1000 }],
  speaking: [],
  session: null,
  answers: 2,
  correct: 1,
  dailyGoal: 10,
  retention: 0.92,
  startLevel: "B1",
  days: { "2026-12-20": { answers: 2, correct: 1, newWords: 1, seconds: 42 } },
};

test("exports a web-compatible backup with progress and matching preferences", () => {
  const backup = makeWebBackup(miniProgress, {
    accent: "us", autoplay: false, dailyNew: 20, sfx: true, spell: true,
    theme: "light", ambience: "rain", ambienceVolume: 0.6,
  }, "2026-12-20T00:00:00.000Z");

  assert.equal(backup.app, "word-atlas");
  assert.equal(backup.progress.datasetId, "word-atlas-open");
  assert.deepEqual(backup.progress.cards.harbour, {
    due: 2000, s: 8, d: 5, el: 2, sd: 4, ls: 0, reps: 3, lapses: 1, st: 2, last: 1000, seen: 0,
  });
  assert.deepEqual(backup.progress.days["2026-12-20"], { n: 1, r: 2, c: 1, t: 42 });
  assert.equal(backup.settings.startLevel, 3);
  assert.equal(backup.settings.retention, 0.92);
  assert.deepEqual(backup.progress.revlog, miniProgress.revlog);
});

test("imports a web backup into the mini program progress shape", () => {
  const web = makeWebBackup(miniProgress, { accent: "uk", dailyNew: 15, spell: true });
  const imported = fromWebBackup(web);

  assert.equal(imported.progress.cards.harbour.stability, 8);
  assert.equal(imported.progress.cards.harbour.state, 2);
  assert.deepEqual(imported.progress.favoriteIds, ["harbour"]);
  assert.deepEqual(imported.progress.knownIds, ["island"]);
  assert.deepEqual(imported.progress.incorrectIds, ["harbour"]);
  assert.deepEqual(imported.progress.days["2026-12-20"], miniProgress.days["2026-12-20"]);
  assert.equal(imported.progress.startLevel, "B1");
  assert.equal(imported.progress.retention, 0.92);
  assert.deepEqual(imported.progress.revlog, miniProgress.revlog);
  assert.equal(imported.settings.dailyNew, 15);
  assert.equal(imported.settings.spell, true);
});

test("keeps accepting native mini backups and rejects other datasets", () => {
  const native = { app: "baotuo-open-english", version: 1, progress: miniProgress };
  assert.equal(readBackup(native).progress, miniProgress);
  assert.throws(() => fromWebBackup({
    app: "word-atlas", version: 2, progress: { version: 2, datasetId: "private", cards: {} },
  }), /其他词库/);
});

test("preserves the splash switch through web-compatible backup and restore", () => {
  const backup = makeWebBackup(miniProgress, { splash: false });
  assert.equal(backup.settings.splash, false);
  assert.equal(fromWebBackup(backup).settings.splash, false);
  delete backup.settings.splash;
  assert.equal(fromWebBackup(backup).settings.splash, true);
});

test("keeps private vocabulary identity in a private backup", () => {
  const backup = makeWebBackup(miniProgress, { dataset: "private", privateCatalog: { id: "private", name: "我的词库", words: [{ id: "alpha" }] } });
  assert.equal(backup.progress.datasetId, "word-atlas-private");
  assert.equal(backup.settings.dataset, "private");
  assert.equal(fromWebBackup(backup).settings.dataset, "private");
  assert.equal(fromWebBackup(backup).privateCatalog.name, "我的词库");
});
