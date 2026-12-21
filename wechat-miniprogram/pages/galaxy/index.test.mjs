import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const mini = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const galaxyModule = { exports: {} };
new Function("module", fs.readFileSync(path.join(mini, "core/galaxy.js"), "utf8"))(galaxyModule);
const galaxy = galaxyModule.exports;
const searchModule = { exports: {} };
new Function("module", fs.readFileSync(path.join(mini, "core/search.js"), "utf8"))(searchModule);
const words = [
  { id: "star & sky", word: "star", topic: "space" },
  { id: "moon", word: "moon", topic: "space" },
  { id: "sun", word: "sun", topic: "space" },
];

function createPage(options = {}) {
  let page;
  let clock = 1000;
  let timerId = 0;
  let selectorCallback;
  let progress = options.progress || {};
  const timers = new Map();
  const frames = [];
  const navigations = [];
  const audio = [];
  const toasts = [];
  const updates = [];
  let frame;
  let circle;
  const context = {
    globalAlpha: 1,
    scale() {},
    clearRect() { frame = { stars: [], gradients: [] }; frames.push(frame); },
    createRadialGradient(...args) {
      const gradient = { args, stops: [] };
      gradient.addColorStop = (...stop) => gradient.stops.push(stop);
      frame.gradients.push(gradient);
      return gradient;
    },
    fillRect() {},
    beginPath() {},
    stroke() {},
    arc(x, y, radius) { circle = { x, y, radius }; },
    fill() { frame.stars.push({ ...circle, alpha: this.globalAlpha, color: this.fillStyle }); },
  };
  const canvas = { getContext: () => context };
  const dependencies = {
    "../../services/progress": { loadProgress: () => progress },
    "../../services/atlas": { loadVocabulary: options.loadVocabulary || (async () => ({ words })) },
    "../../services/sfx": { playCue() {} },
    "../../services/audio": { playAudio: (url) => audio.push(url) },
    "../../services/settings": { loadSettings: () => ({ sfx: false, ...options.settings }) },
    "../../config": { AMBIENCE_BASE_URL: "https://example.test/audio" },
    "../../services/poster": { sharePoster() {} },
    "../../services/theme": { applyTheme: () => "theme-light" },
    "../../core/galaxy": galaxy,
    "../../core/search": searchModule.exports,
  };
  const selector = {
    in() { return this; },
    select() { return this; },
    fields() { return this; },
    exec(callback) {
      selectorCallback = () => callback(options.noCanvas ? [] : [{ node: canvas, width: 320, height: 480, left: 0, top: 60 }]);
      if (!options.delayedCanvas) selectorCallback();
    },
  };
  new Function("Page", "require", "wx", "setTimeout", "clearTimeout", "Date", "console", fs.readFileSync(path.join(mini, "pages/galaxy/index.js"), "utf8"))(
    (definition) => { page = definition; },
    (id) => {
      assert.ok(id in dependencies, `Unexpected import ${id}`);
      return dependencies[id];
    },
    {
      createSelectorQuery: () => selector,
      getSystemInfoSync: () => ({ pixelRatio: 2 }),
      navigateTo: ({ url }) => navigations.push(url),
      showToast: (value) => toasts.push(value),
    },
    (callback, delay) => { const id = timerId++; timers.set(id, { callback, due: clock + delay }); return id; },
    (id) => timers.delete(id),
    class extends Date { static now() { return clock; } },
    { warn() {} },
  );
  page.data = structuredClone(page.data);
  page.setData = (patch, callback) => { updates.push(patch); Object.assign(page.data, patch); callback?.(); };
  function advance(ms) {
    const end = clock + ms;
    for (;;) {
      const next = [...timers].filter(([, timer]) => timer.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
      if (!next) break;
      clock = next[1].due;
      timers.delete(next[0]);
      next[1].callback();
    }
    clock = end;
  }
  async function open(options) {
    const loading = page.onLoad(options);
    page.onShow();
    page.onReady();
    await loading;
  }
  return {
    page, frames, timers, navigations, audio, toasts, updates, advance, open,
    setProgress: (next) => { progress = next; },
    finishCanvas: () => selectorCallback(),
  };
}

function assertCentered(page, id) {
  const point = page.points.find((point) => point.id === id);
  const projected = galaxy.projectGalaxyPoint(point, page.view);
  assert.ok(Math.abs(projected.x - page.view.width / 2) < 1e-8);
  assert.ok(Math.abs(projected.y - page.view.height / 2) < 1e-8);
}

test("a galaxy opened from vocabulary search lists and focuses matching stars", async () => {
  const catalog = [
    { id: "moon", word: "moon", meaning: "月亮", topic: "space" },
    { id: "sun", word: "sun", meaning: "太阳", topic: "space" },
  ];
  const { page, open, advance } = createPage({ loadVocabulary: async () => ({ words: catalog }) });
  await open({ q: "moon" });
  assert.equal(page.data.focusQuery, "moon");
  assert.deepEqual(page.data.focusWords.map((word) => word.id), ["moon"]);
  assert.equal(page.data.focusedId, "moon");
  advance(640);
  assertCentered(page, "moon");
});

test("search results use ranked bilingual search and let the user focus another matching star", async () => {
  const catalog = [
    { id: "light", word: "moonlight", meaning: "月光" },
    { id: "moon", word: "moon", meaning: "月亮" },
    ...Array.from({ length: 7 }, (_, i) => ({ id: `moon-${i}`, word: `moon ${i}` })),
  ];
  const { page, open, advance } = createPage({ loadVocabulary: async () => ({ words: catalog }) });
  await open({ q: "moon" });
  assert.equal(page.data.focusWords.length, 5);
  assert.equal(page.data.focusWords[0].id, "moon");
  page.focusStar({ currentTarget: { dataset: { id: "moon-1" } } });
  advance(640);
  assert.equal(page.data.focusedId, "moon-1");
  assertCentered(page, "moon-1");
  page.onHide();
  page.onShow();
  advance(640);
  assertCentered(page, "moon-1");
  page.focusStar({ currentTarget: { dataset: { id: "unknown" } } });
  assert.equal(page.data.focusedId, "moon-1");
});

test("galaxy decodes Chinese search and handles malformed or empty search parameters", async () => {
  const catalog = [{ id: "moon", word: "moon", meaning: "月亮" }];
  for (const [q, expected] of [[encodeURIComponent(" 月亮 "), "月亮"], ["月亮", "月亮"], ["%broken", "%broken"], ["  ", ""]]) {
    const { page, open, advance } = createPage({ loadVocabulary: async () => ({ words: catalog }) });
    await open({ q });
    assert.equal(page.data.focusQuery, expected);
    assert.equal(page.data.focusWords.length, expected === "月亮" ? 1 : 0);
    advance(640);
    if (expected === "月亮") assertCentered(page, "moon");
    else assert.equal(page.data.focusedId, "");
    page.onUnload();
  }
});

test("search focus waits for the canvas and for the page to become visible", async () => {
  const { page, open, finishCanvas, advance, timers } = createPage({ delayedCanvas: true });
  await open({ q: "moon" });
  assert.equal(page.data.focusedId, "");
  page.onHide();
  finishCanvas();
  assert.equal(page.data.focusedId, "");
  assert.equal(timers.size, 0);
  page.onShow();
  advance(640);
  assert.equal(page.data.focusedId, "moon");
  assertCentered(page, "moon");
});

test("galaxy animates star brightness and core glow without moving tap targets or updating page data every frame", async () => {
  const { page, frames, timers, updates, open, advance } = createPage({ progress: { knownIds: ["moon"] } });
  await open();
  assert.equal(page.data.themeClass, "theme-light");
  assert.equal(page.canvas.width, 640);
  assert.equal(page.canvas.height, 960);
  assert.equal(page.data.total, 3);
  assert.equal(page.data.lit, 1);
  assert.equal(timers.size, 1);
  const initial = frames.at(-1);
  const points = structuredClone(page.points);
  const updateCount = updates.length;
  advance(800);
  const animated = frames.at(-1);
  assert.equal(frames.length, 11);
  assert.deepEqual(page.points, points);
  assert.deepEqual(animated.stars.map(({ x, y }) => [x, y]), initial.stars.map(({ x, y }) => [x, y]));
  assert.notDeepEqual(animated.stars.map(({ alpha }) => alpha), initial.stars.map(({ alpha }) => alpha));
  assert.notEqual(animated.gradients[0].args[5], initial.gradients[0].args[5]);
  assert.ok(animated.stars.every(({ alpha, radius }) => alpha > 0 && alpha <= 1 && radius > 0));
  assert.equal(updates.length, updateCount);
  assert.equal(timers.size, 1);
});

test("galaxy pauses and resumes animation while keeping rotation and zoom available", async () => {
  const { page, timers, frames, open, advance } = createPage();
  await open();
  advance(160);
  page.toggleMotion();
  assert.equal(page.data.motionEnabled, false);
  assert.equal(timers.size, 0);
  const pausedFrames = frames.length;
  advance(60000);
  assert.equal(frames.length, pausedFrames);
  page.zoomIn();
  assert.equal(page.view.zoom, 1.2);
  assert.equal(frames.length, pausedFrames + 1);
  page.touchStart({ touches: [{ clientX: 100, clientY: 100 }] });
  page.touchMove({ touches: [{ clientX: 125, clientY: 110 }] });
  assert.ok(page.view.yaw > 0.25);
  page.touchCancel();
  const beforeResume = frames.at(-1);
  page.toggleMotion();
  assert.equal(timers.size, 1);
  advance(80);
  assert.notDeepEqual(frames.at(-1).stars, beforeResume.stars);
});

test("hiding galaxy stops animation and the delayed introduction, then resumes a single animation on return", async () => {
  const { page, timers, frames, audio, open, advance } = createPage({ settings: { sfx: true } });
  await open();
  assert.equal(timers.size, 2);
  advance(160);
  page.onHide();
  assert.equal(timers.size, 0);
  const hiddenFrameCount = frames.length;
  advance(60000);
  assert.equal(frames.length, hiddenFrameCount);
  assert.deepEqual(audio, []);
  page.onShow();
  page.startAnimation();
  page.startAnimation();
  assert.equal(timers.size, 2);
  advance(900);
  assert.deepEqual(audio, ["https://example.test/audio/voice-galaxy-hello.mp3"]);
  assert.equal(timers.size, 1);
  page.onHide();
  page.onShow();
  advance(1000);
  assert.equal(audio.length, 1);
  page.onUnload();
  assert.equal(timers.size, 0);
  assert.equal(page.context, null);
});

test("galaxy refreshes learned stars and the share count when returning from word details", async () => {
  const { page, setProgress, open, advance } = createPage({ progress: { seenIds: ["removed-word"] } });
  await open();
  assert.equal(page.data.lit, 0);
  page.onHide();
  setProgress({ knownIds: ["moon"], seenIds: ["sun", "removed-word"], cards: { "star & sky": {} } });
  page.onShow();
  assert.equal(page.data.lit, 3);
  assert.deepEqual(page.points.map(({ state }) => state), ["learning", "mastered", "learning"]);
  assert.match(page.onShareAppMessage().title, /3 \/ 3/);
  advance(160);
  assert.equal(page.data.lit, 3);
});

test("galaxy can fly to a learned star and reports the selected word", async () => {
  const { page, toasts, open, advance } = createPage({ progress: { knownIds: ["moon"] } });
  await open();
  page.flyToLitStar();
  advance(640);
  const moon = page.points.find((point) => point.id === "moon");
  const projected = galaxy.projectGalaxyPoint(moon, page.view);
  assert.ok(Math.abs(projected.x - page.view.width / 2) < 1e-8);
  assert.ok(Math.abs(projected.y - page.view.height / 2) < 1e-8);
  assert.deepEqual(toasts.at(-1), { title: "飞到「moon」", icon: "none", duration: 1200 });
});

test("touching a star previews its word, opening the preview navigates, and dragging does not select", async () => {
  const { page, navigations, open, advance } = createPage();
  await open();
  advance(400);
  const projected = galaxy.projectGalaxyPoint(page.points[0], page.view);
  const touch = { clientX: projected.x, clientY: projected.y + 60 };
  page.touchStart({ touches: [touch] });
  page.touchEnd({ changedTouches: [touch] });
  assert.deepEqual(page.data.quickStar, { id: "star & sky", word: "star", meaning: "", topic: "space" });
  assert.deepEqual(navigations, []);
  page.openQuickStar();
  assert.deepEqual(navigations, ["/pages/word/index?id=star%20%26%20sky"]);
  page.touchStart({ touches: [touch] });
  page.touchMove({ touches: [{ clientX: touch.clientX + 40, clientY: touch.clientY }] });
  page.touchEnd({ changedTouches: [touch] });
  assert.equal(navigations.length, 1);
});

test("galaxy loads progress after the asynchronous catalog arrives and stays idle while hidden", async () => {
  let resolve;
  const { page, frames, timers, setProgress, advance } = createPage({ loadVocabulary: () => new Promise((done) => { resolve = done; }) });
  const loading = page.onLoad();
  page.onShow();
  page.onReady();
  page.onHide();
  setProgress({ knownIds: ["sun"] });
  resolve({ words });
  await loading;
  assert.equal(page.data.lit, 1);
  assert.equal(frames.length, 0);
  assert.equal(timers.size, 0);
  advance(1000);
  page.onShow();
  assert.equal(frames.length, 1);
  assert.equal(timers.size, 1);
});

test("closing galaxy ignores late catalog and canvas callbacks", async () => {
  let resolve;
  const { page, timers, finishCanvas, updates } = createPage({
    delayedCanvas: true,
    settings: { sfx: true },
    loadVocabulary: () => new Promise((done) => { resolve = done; }),
  });
  const loading = page.onLoad();
  page.onShow();
  page.onReady();
  page.onUnload();
  const updateCount = updates.length;
  resolve({ words });
  await loading;
  finishCanvas();
  assert.equal(updates.length, updateCount);
  assert.equal(page.context, null);
  assert.equal(timers.size, 0);
});

test("galaxy can retry catalog loading after a failure", async () => {
  let attempts = 0;
  const { page, toasts, timers, open } = createPage({ loadVocabulary: async () => {
    if (!attempts++) throw new Error("offline");
    return { words };
  } });
  await open();
  assert.equal(page.data.loading, false);
  assert.equal(page.data.loadError, true);
  assert.equal(toasts.length, 1);
  assert.equal(timers.size, 0);
  await page.loadField();
  assert.equal(page.data.loadError, false);
  assert.equal(page.data.total, 3);
  assert.equal(timers.size, 1);
});

test("an empty catalog or unavailable canvas never starts an animation loop", async () => {
  for (const options of [{ loadVocabulary: async () => ({ words: [] }) }, { noCanvas: true }]) {
    const { page, timers, open, advance } = createPage(options);
    await open();
    advance(1000);
    assert.equal(page.data.loading, false);
    assert.equal(timers.size, 0);
  }
});
