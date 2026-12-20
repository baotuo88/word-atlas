import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./index.js", import.meta.url), "utf8");

function setup({ onboarded = false, enabled = true, deepLink = false } = {}) {
  let page;
  let seen = false;
  let sounds = 0;
  let stops = 0;
  let tabHidden = false;
  let nextTimer = 0;
  const timers = new Map();
  const progress = {
    seenIds: [], knownIds: [], incorrectIds: [], favoriteIds: [], days: {},
    dailyGoal: 10, startLevel: "A2", answers: 0, session: null,
  };
  const settings = { onboarded, splash: enabled, dailyNew: 10 };
  const app = { globalData: { skipSplash: deepLink } };
  const dependencies = {
    "../../core/progress": {
      getCurrentStreak: () => 0, getDueIds: () => [], getTodayAnswers: () => 0, getTodayNewWords: () => 0, todayKey: () => "2026-12-21",
    },
    "../../services/progress": { loadProgress: () => progress },
    "../../services/atlas": { loadVocabulary: async () => ({ words: [] }) },
    "../../seed": [{ id: "apple", word: "apple" }],
    "../../services/sfx": { playCue() {} },
    "../../services/media": { resolveMediaSource: (value) => value },
    "../../services/settings": { loadSettings: () => settings },
    "../../services/theme": { applyTheme: () => "theme-dark" },
    "../../services/splash": {
      shouldShowSplash: (skip) => enabled && !skip && !seen,
      markSplashSeen() { seen = true; },
    },
    "../../services/splash-particles": { createSplashParticleField: () => null },
    "../../services/home-galaxy": { createHomeGalaxyPreview: () => null },
    "../../core/galaxy": { makeGalaxyPoints: () => [] },
    "../../core/daily-word": { selectDailyWord: (items) => items[0] || null },
    "../../services/splash-audio": {
      playSplashAudio() { sounds += 1; }, stopSplashAudio() { stops += 1; },
    },
  };
  new Function("Page", "require", "getApp", "wx", "setTimeout", "clearTimeout", source)(
    (definition) => { page = definition; },
    (id) => { assert.ok(dependencies[id], `Unexpected dependency ${id}`); return dependencies[id]; },
    () => app,
    { hideTabBar() { tabHidden = true; }, showTabBar() { tabHidden = false; } },
    (fn, delay) => { timers.set(++nextTimer, { fn, delay }); return nextTimer; },
    (id) => timers.delete(id),
  );
  page.data = structuredClone(page.data);
  page.setData = (patch) => Object.assign(page.data, patch);
  return {
    page, timers, settings,
    get sounds() { return sounds; }, get stops() { return stops; }, get tabHidden() { return tabHidden; },
    advance(delay) {
      for (const [id, timer] of [...timers]) {
        if (timer.delay <= delay && timers.delete(id)) timer.fn();
      }
    },
  };
}

test("first visit shows splash before onboarding and skip is silent and immediate", () => {
  const api = setup();
  api.page.onShow();
  assert.equal(api.page.data.showSplash, true);
  assert.equal(api.page.data.showOnboarding, false);
  assert.equal(api.tabHidden, true);
  api.page.skipSplash();
  assert.equal(api.page.data.showSplash, false);
  assert.equal(api.page.data.showOnboarding, true);
  assert.equal(api.sounds, 0);
  assert.equal(api.tabHidden, false);
  assert.equal(api.timers.size, 0);
  api.page.onHide();
  api.page.onShow();
  assert.equal(api.page.data.showSplash, false);
});

test("tapping enter twice plays once and reveals the home page after the door animation", () => {
  const api = setup({ onboarded: true });
  api.page.onShow();
  api.advance(2100);
  assert.equal(api.page.data.splashPhase, "ready");
  api.page.openSplash();
  api.page.openSplash();
  assert.equal(api.sounds, 1);
  assert.equal(api.page.data.splashPhase, "open");
  assert.equal(api.page.data.showSplash, true);
  api.advance(1900);
  assert.equal(api.page.data.showSplash, false);
  assert.equal(api.page.data.showOnboarding, false);
  assert.equal(api.tabHidden, false);
});

test("leaving during opening cancels timers and sound and restores tabs", () => {
  const api = setup();
  api.page.onShow();
  api.page.openSplash();
  api.page.onHide();
  assert.equal(api.timers.size, 0);
  assert.equal(api.stops, 1);
  assert.equal(api.tabHidden, false);
  api.advance(2100);
  assert.equal(api.page.data.showOnboarding, false);
  api.page.onShow();
  assert.equal(api.page.data.showSplash, false);
  assert.equal(api.page.data.showOnboarding, true);
});

test("disabled splash and deep links reach home without hiding navigation", () => {
  for (const options of [{ enabled: false }, { deepLink: true }]) {
    const api = setup(options);
    api.page.onShow();
    assert.equal(api.page.data.showSplash, false);
    assert.equal(api.page.data.showOnboarding, true);
    assert.equal(api.tabHidden, false);
    assert.equal(api.timers.size, 0);
  }
});
