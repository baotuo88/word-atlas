import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const pageDir = path.dirname(fileURLToPath(import.meta.url));

test("onboarding keeps the answer goal separate from the daily new-word target", () => {
  let page;
  let settingsUpdate;
  const progress = { dailyGoal: 10, startLevel: "A2" };
  const dependencies = {
    "../../core/progress": {
      getCurrentStreak: () => 0,
      getDueIds: () => [],
      getTodayAnswers: () => 4,
      getTodayNewWords: () => 3,
      todayKey: () => "2026-12-21",
    },
    "../../services/progress": {
      loadProgress: () => progress,
      updateStudyLevel: (value) => value,
    },
    "../../services/atlas": { loadVocabulary: async () => ({ words: [] }) },
    "../../seed": [],
    "../../services/sfx": { playCue() {} },
    "../../services/media": { resolveMediaSource: (value) => value },
    "../../services/settings": {
      loadSettings: () => ({ dailyNew: 15 }),
      updateSettings: (value) => { settingsUpdate = value; },
    },
    "../../services/theme": { applyTheme: () => "theme-dark" },
    "../../services/splash": {},
    "../../services/splash-particles": { createSplashParticleField: () => null },
    "../../services/home-galaxy": { createHomeGalaxyPreview: () => null },
    "../../core/galaxy": { makeGalaxyPoints: () => [] },
    "../../core/daily-word": { selectDailyWord: (items) => items[0] || null },
    "../../services/splash-audio": {},
  };
  const source = fs.readFileSync(path.join(pageDir, "index.js"), "utf8");
  new Function("Page", "require", "getApp", source)(
    (definition) => { page = definition; },
    (id) => dependencies[id],
    () => ({ globalData: {} }),
  );

  const state = { onboardingLevel: "B1", onboardingDailyNew: 15 };
  const updates = [];
  page.finishOnboarding.call({ data: state, progress, setData: (value) => updates.push(value) });

  assert.deepEqual(settingsUpdate, { dailyNew: 15, onboarded: true });
  assert.equal(progress.dailyGoal, 10);
  assert.equal(updates[0].dailyGoal, 10);
  assert.equal(updates[0].todayPercent, 40);
  assert.equal(updates[0].newRemaining, 12);
});

test("home galaxy card opens the interactive galaxy page", () => {
  let page;
  let destination = "";
  const source = fs.readFileSync(path.join(pageDir, "index.js"), "utf8");
  const dependencies = {
    "../../core/progress": { getCurrentStreak() { return 0; }, getDueIds() { return []; }, getTodayAnswers() { return 0; }, getTodayNewWords() { return 0; } },
    "../../services/progress": { loadProgress() { return { seenIds: [], knownIds: [], incorrectIds: [], favoriteIds: [], days: {}, dailyGoal: 10, startLevel: "all", session: null }; } },
    "../../services/atlas": { loadVocabulary: async () => ({ words: [] }) },
    "../../seed": [],
    "../../services/sfx": { playCue() {} },
    "../../services/media": { resolveMediaSource(value) { return value; } },
    "../../services/settings": { loadSettings() { return { onboarded: true, dailyNew: 10, splash: false }; } },
    "../../services/theme": { applyTheme() { return "theme-dark"; } },
    "../../services/splash": { shouldShowSplash() { return false; } },
    "../../services/splash-particles": { createSplashParticleField: () => null },
    "../../services/home-galaxy": { createHomeGalaxyPreview: () => null },
    "../../core/galaxy": { makeGalaxyPoints: () => [] },
    "../../core/daily-word": { selectDailyWord: (items) => items[0] || null },
    "../../services/splash-audio": { stopSplashAudio() {} },
  };
  new Function("Page", "require", "getApp", "wx", source)(
    (definition) => { page = definition; },
    (id) => dependencies[id],
    () => ({ globalData: {} }),
    { navigateTo({ url }) { destination = url; } },
  );
  page.openGalaxy();
  assert.equal(destination, "/pages/galaxy/index");
});
