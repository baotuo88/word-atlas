import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const mini = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function createPage(words, progress, topics = []) {
  let page;
  const dependencies = {
    "../../core/progress": { getDueIds: () => [] },
    "../../services/progress": { loadProgress: () => progress },
    "../../services/atlas": { loadVocabulary: async () => ({ source: "remote", words, topics, cefr: [] }) },
    "../../services/sfx": { playCue() {} },
    "../../services/playlist": { AudioPlaylist: class {} },
    "../../services/media": { resolveAudioSource: (value) => value },
    "../../services/settings": { loadSettings: () => ({ accent: "uk" }) },
    "../../core/search": { searchAtlas: (items, query) => items.filter((word) => word.word.includes(query)) },
    "../../services/theme": { applyTheme: () => "theme-dark" },
  };
  const navigations = [];
  const wx = { getStorageSync() {}, setStorageSync() {}, stopPullDownRefresh() {}, navigateTo: ({ url }) => navigations.push(url) };
  new Function("Page", "require", "wx", fs.readFileSync(path.join(mini, "pages/vocabulary/index.js"), "utf8"))(
    (definition) => { page = definition; },
    (id) => { assert.ok(id in dependencies, `Unexpected import ${id}`); return dependencies[id]; },
    wx,
  );
  page.data = structuredClone(page.data);
  page.setData = (updates, callback) => { Object.assign(page.data, updates); callback?.(); };
  page.navigations = navigations;
  return page;
}

test("vocabulary exposes the same learning and mastered status filters as the web atlas", async () => {
  const words = ["new", "learning", "mastered", "known"].map((id) => ({ id, word: id, meaning: id }));
  const progress = {
    seenIds: ["learning", "mastered", "known"], favoriteIds: [], incorrectIds: [], knownIds: ["known"],
    cards: {
      learning: { state: 1, stability: 3 },
      mastered: { state: 2, stability: 21 },
      known: { state: 1, stability: 2 },
    },
  };
  const page = createPage(words, progress);
  await page.loadData();
  assert.ok(page.data.filters.some((filter) => filter.id === "learning" && filter.label === "学习中"));
  assert.ok(page.data.filters.some((filter) => filter.id === "mastered" && filter.label === "已掌握"));
  page.chooseFilter({ currentTarget: { dataset: { filter: "learning" } } });
  assert.deepEqual(page.data.items.map((word) => word.id), ["learning"]);
  page.chooseFilter({ currentTarget: { dataset: { filter: "mastered" } } });
  assert.deepEqual(page.data.items.map((word) => word.id), ["mastered", "known"]);
});

test("mastered status uses the shared 21-day FSRS stability threshold", async () => {
  const words = ["short", "long", "review", "relearning"].map((id) => ({ id, word: id }));
  const progress = {
    seenIds: words.map((word) => word.id), favoriteIds: [], incorrectIds: [], knownIds: [],
    cards: {
      short: { state: 2, stability: 20.99 },
      long: { state: 2, stability: 21 },
      review: { state: 2, s: 30 },
      relearning: { state: 3, stability: 90 },
    },
  };
  const page = createPage(words, progress);
  await page.loadData();
  page.chooseFilter({ currentTarget: { dataset: { filter: "learning" } } });
  assert.deepEqual(page.data.items.map((word) => word.id), ["short", "relearning"]);
  page.chooseFilter({ currentTarget: { dataset: { filter: "mastered" } } });
  assert.deepEqual(page.data.items.map((word) => word.id), ["long", "review"]);
});

test("topic picker leaves all topics visible by default and filters by topic key", async () => {
  const words = [
    { id: "one", word: "one", topic: "travel" },
    { id: "two", word: "two", topic: "nature" },
  ];
  const page = createPage(words, { seenIds: [], favoriteIds: [], incorrectIds: [], knownIds: [], cards: {} }, [["travel", "旅行"], ["nature", "自然"]]);
  await page.loadData();
  assert.deepEqual(page.data.items.map((word) => word.id), ["one", "two"]);
  page.chooseTopic({ detail: { value: "1" } });
  assert.deepEqual(page.data.items.map((word) => word.id), ["one"]);
});

test("opening the galaxy carries the current word search", async () => {
  const words = [{ id: "moon", word: "moon", meaning: "月亮" }];
  const page = createPage(words, { seenIds: [], favoriteIds: [], incorrectIds: [], knownIds: [], cards: {} });
  await page.loadData();
  page.data.query = "moon phase";
  page.openGalaxy();
  assert.deepEqual(page.navigations, ["/pages/galaxy/index?q=moon%20phase"]);
});
