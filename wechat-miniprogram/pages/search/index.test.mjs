import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const mini = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadModule(file, dependencies = {}, wx = {}) {
  const module = { exports: {} };
  new Function("require", "module", "wx", fs.readFileSync(path.join(mini, file), "utf8"))(
    (id) => {
      assert.ok(id in dependencies, `Unexpected import ${id}`);
      return dependencies[id];
    }, module, wx,
  );
  return module.exports;
}

const search = loadModule("core/search.js");
const seed = [
  { id: "wind", word: "wind", meaning: "n. 风", more: "v. 缠绕|v. 蜿蜒", example: "Wind the thread.", exampleZh: "缠绕丝线。" },
  { id: "receive", word: "receive", meaning: "v. 收到", example: "I receive a letter.", exampleZh: "我收到一封信。" },
];

function createAtlas({ index, files = {}, offline = false }) {
  const requests = [];
  const wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getFileSystemManager() {
      return {
        readFile({ filePath, success, fail }) {
          if (files[filePath]) success({ data: files[filePath] });
          else fail(new Error("missing"));
        },
        writeFile({ filePath, data, success }) { files[filePath] = data; success(); },
      };
    },
    request({ url, success, fail }) {
      requests.push(url);
      if (offline) fail(new Error("offline"));
      else success({ statusCode: 200, data: index });
    },
  };
  const atlas = loadModule("services/atlas.js", {
    "../config": { ATLAS_BASE_URL: "https://atlas.example/words" },
    "../data/seed": seed,
    "../core/progress": { getDueIds: () => [] },
  }, wx);
  return { ...atlas, requests };
}

function createPage(loadVocabulary) {
  let page;
  const navigations = [];
  const dependencies = {
    "../../services/atlas": { loadVocabulary },
    "../../core/search": search,
    "../../services/sfx": { playCue() {} },
    "../../services/theme": { applyTheme: () => "theme-light" },
  };
  new Function("Page", "require", "wx", fs.readFileSync(path.join(mini, "pages/search/index.js"), "utf8"))(
    (definition) => { page = definition; },
    (id) => {
      assert.ok(id in dependencies, `Unexpected import ${id}`);
      return dependencies[id];
    },
    { navigateTo: (value) => navigations.push(value.url) },
  );
  page.data = structuredClone(page.data);
  page.setData = (updates, callback) => { Object.assign(page.data, updates); callback?.(); };
  return { page, navigations };
}

function typeQuery(page, value) { page.onSearch({ detail: { value } }); }

test("global search loads the remote catalog, shows the matching sense and opens its word", async () => {
  const atlas = createAtlas({ index: {
    chunk: 100, cefr: ["A1"], topics: [],
    words: [
      ["wind", "wind", "n. 风", "", 0, 0, 0, "v. 缠绕|v. 蜿蜒"],
      ["receive", "receive", "v. 收到", "", 0, 0, 0],
    ],
  } });
  const { page, navigations } = createPage(atlas.loadVocabulary);
  await page.onLoad();
  page.onShow();
  assert.equal(page.data.themeClass, "theme-light");
  assert.equal(page.data.source, "remote");
  assert.equal(page.data.wordCount, 2);
  assert.equal(page.data.hasExamples, false);

  typeQuery(page, "缠绕");
  assert.equal(page.data.total, 1);
  assert.equal(page.data.items[0].meaning, "v. 缠绕");
  page.onConfirm();
  assert.deepEqual(navigations, ["/pages/word/index?id=wind"]);

  typeQuery(page, "recieve");
  assert.equal(page.data.items[0].id, "receive");
  assert.equal(atlas.requests.length, 1);
});

test("global search uses the cached full catalog and example translations without a network", async () => {
  const atlas = createAtlas({ offline: true, files: {
    "/userdata/baotuo-atlas-index.json": JSON.stringify({
      chunk: 100, cefr: ["A2"], topics: [],
      words: [["harbour", "harbour", "n. 港口", "", 0, 0, 0]],
    }),
    "/userdata/baotuo-atlas-examples.json": JSON.stringify({ harbour: { en: "The boat entered the harbour.", zh: "小船驶入港口。" } }),
  } });
  const { page, navigations } = createPage(atlas.loadVocabulary);
  await page.onLoad();
  assert.equal(page.data.source, "remote");
  assert.equal(page.data.hasExamples, true);
  typeQuery(page, "boat entered");
  assert.equal(page.data.items[0].example, "The boat entered the harbour.");
  typeQuery(page, "小船");
  assert.equal(page.data.items[0].example, "小船驶入港口。");
  page.openWord({ currentTarget: { dataset: { id: "harbour" } } });
  assert.deepEqual(navigations, ["/pages/word/index?id=harbour"]);
});

test("global search falls back to demonstration words when no network or cache is available", async () => {
  const atlas = createAtlas({ offline: true });
  const { page } = createPage(atlas.loadVocabulary);
  await page.onLoad();
  assert.equal(page.data.source, "sample");
  assert.equal(page.data.hasExamples, true);
  typeQuery(page, "letter");
  assert.equal(page.data.items[0].id, "receive");
  typeQuery(page, "一封信");
  assert.equal(page.data.items[0].id, "receive");
});

test("global search paginates, resets after editing and handles an empty result safely", async () => {
  const words = Array.from({ length: 65 }, (_, index) => ({ id: `word-${index}`, word: `word${index}`, meaning: "词语" }));
  const { page, navigations } = createPage(async () => ({ source: "remote", words }));
  await page.onLoad();
  assert.equal(page.data.items.length, 30);
  page.onReachBottom();
  assert.equal(page.data.items.length, 60);
  page.loadMore();
  assert.equal(page.data.items.length, 65);
  assert.equal(page.data.hasMore, false);

  typeQuery(page, "word");
  assert.equal(page.data.items.length, 30);
  typeQuery(page, "zzzzzzzz");
  assert.equal(page.data.total, 0);
  page.onConfirm();
  assert.deepEqual(navigations, []);
  page.clearSearch();
  assert.equal(page.data.items.length, 30);
  page.openWord({ currentTarget: { dataset: { id: "word & phrase" } } });
  assert.equal(navigations[0], "/pages/word/index?id=word%20%26%20phrase");
});

test("a query typed during catalog loading is applied when the catalog arrives", async () => {
  let resolve;
  const { page, navigations } = createPage(() => new Promise((done) => { resolve = done; }));
  const loading = page.onLoad();
  typeQuery(page, "收到");
  page.onConfirm();
  assert.deepEqual(navigations, []);
  resolve({ source: "sample", words: seed });
  await loading;
  assert.deepEqual(page.data.items.map((word) => word.id), ["receive"]);
});

test("search can retry a failed load and ignores a response after the page is closed", async () => {
  let attempts = 0;
  const { page } = createPage(async () => {
    if (!attempts++) throw new Error("load failed");
    return { source: "sample", words: seed };
  });
  await page.onLoad();
  assert.equal(page.data.loadError, true);
  await page.loadData();
  assert.equal(page.data.loadError, false);
  assert.equal(page.data.wordCount, 2);

  let resolve;
  const { page: closed } = createPage(() => new Promise((done) => { resolve = done; }));
  const loading = closed.onLoad();
  closed.onUnload();
  closed.setData = () => { assert.fail("closed search page must not update"); };
  resolve({ source: "sample", words: seed });
  await loading;
});
