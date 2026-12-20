import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));

function loadCommonJs(filePath, miniRequire = () => { throw new Error("Unexpected import"); }) {
  const module = { exports: {} };
  new Function("require", "module", "exports", fs.readFileSync(filePath, "utf8"))(miniRequire, module, module.exports);
  return module.exports;
}

const seed = loadCommonJs(path.join(here, "../seed.js"));
const vendor = loadCommonJs(path.join(here, "../core/vendor/ts-fsrs.js"));
const srs = loadCommonJs(path.join(here, "../core/srs.js"), (id) => {
  if (id === "./vendor/ts-fsrs") return vendor;
  throw new Error(`Unexpected import ${id}`);
});
const core = loadCommonJs(path.join(here, "../core/progress.js"), (id) => {
  if (id === "./srs") return srs;
  throw new Error(`Unexpected import ${id}`);
});
const atlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
  if (id === "../config") return { ATLAS_BASE_URL: "" };
  if (id === "../seed") return seed;
  if (id === "../core/progress") return core;
  throw new Error(`Unexpected import ${id}`);
});

test("review study set contains only saved mistakes", async () => {
  const now = new Date();
  const progress = core.applyAnswer(core.applyAnswer(core.emptyProgress(), seed[0].id, true, now), seed[1].id, false, now);
  const studySet = await atlas.loadStudySet(progress, 10, "review");
  assert.deepEqual(studySet.words.map((word) => word.id), [seed[1].id]);
});

test("new study excludes known words and single-word practice targets its word", async () => {
  const progress = core.applyAnswer(core.emptyProgress(), seed[0].id, true, new Date());
  const freshSet = await atlas.loadStudySet(progress, 3, "new");
  assert.equal(freshSet.words.length, 3);
  assert.ok(freshSet.words.every((word) => word.id !== seed[0].id));

  const oneWord = await atlas.loadStudySet(progress, 1, "new", seed[0].id);
  assert.deepEqual(oneWord.words.map((word) => word.id), [seed[0].id]);
});

test("new study honors the selected CEFR starting level when available", async () => {
  const progress = { ...core.emptyProgress(), startLevel: "A2" };
  const studySet = await atlas.loadStudySet(progress, 5, "new");
  assert.ok(studySet.words.length > 0);
  assert.ok(studySet.words.every((word) => word.cefr === "A2"));
});

test("practice can read the shared offline vocabulary and word details", async () => {
  const catalog = await atlas.loadVocabulary();
  assert.equal(catalog.source, "sample");
  assert.equal(catalog.words.length, seed.length);
  const detail = await atlas.loadWordEntry(seed[0].id);
  assert.equal(detail.word, seed[0].word);
  assert.equal(detail.example, seed[0].example);
  const details = await atlas.loadWordEntries([seed[1].id, seed[0].id, "missing"]);
  assert.deepEqual(details.map((word) => word.id), [seed[1].id, seed[0].id]);
  assert.equal(details[0].example, seed[1].example);
});

test("remote index rows expose example text for vocabulary search", () => {
  const word = atlas.mapIndexRow([
    "harbour", "harbour", "n. 港口", "/ˈhɑːbə/", 0, 0, 16, "n. 避难处",
    "The boat entered the harbour.", "小船驶入了港口。",
  ], { cefr: ["A1"], topics: [["daily", "日常"]] }, 0);
  assert.equal(word.example, "The boat entered the harbour.");
  assert.equal(word.exampleZh, "小船驶入了港口。");
});

test("lists offline pronunciation files by CEFR and selected accent", async () => {
  const index = {
    cefr: ["A1", "A2"],
    words: [
      ["a", "a", "n. 甲", "", 0, 0, 6],
      ["b", "b", "n. 乙", "", 1, 0, 4],
      ["c", "c", "n. 丙", "", 1, 0, 2],
    ],
  };
  const previousWx = globalThis.wx;
  globalThis.wx = {
    request({ success }) { success({ statusCode: 200, data: index }); },
  };
  const remoteAtlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected module ${id}`);
  });
  try {
    const packs = await remoteAtlas.getOfflineAudioPacks("uk", {});
    assert.deepEqual(packs.map(({ level, count }) => ({ level, count })), [
      { level: "A1", count: 1 }, { level: "A2", count: 1 },
    ]);
    assert.deepEqual(await remoteAtlas.getOfflineAudioTasks("A2", "us"), [
      { id: "b", url: "https://atlas.example/words/audio/us/b.mp3" },
    ]);
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});

test("remote atlas loads the full-catalog index and lazily loads a word chunk", async () => {
  const index = {
    chunk: 100,
    cefr: ["A1"],
    topics: [["daily", "日常"]],
    words: [["harbour", "harbour", "n. 港口", "/ˈhɑːbə/", 0, 0, 23, "", "The boat entered the harbour.", "小船驶入了港口。"]],
  };
  const chunk = [{
    id: "harbour",
    w: "harbour",
    ex: [
      { en: "The boat entered the harbour.", zh: "小船驶入了港口。" },
      { en: "The harbour was crowded with fishing boats.", zh: "港口里挤满了渔船。" },
    ],
    senses: [{ pos: "n.", zh: "港口" }],
    fam: [], syn: [], ant: [], tip: "",
  }];
  const previousWx = globalThis.wx;
  const requests = [];
  globalThis.wx = {
    request({ url, success }) {
      requests.push(url);
      success({ statusCode: 200, data: url.endsWith("/index.json") ? index : chunk });
    },
  };
  const remoteAtlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected module ${id}`);
  });

  try {
    const catalog = await remoteAtlas.loadVocabulary();
    assert.equal(catalog.source, "remote");
    assert.equal(catalog.words[0].image, "https://atlas.example/words/thumb/harbour.webp");
    assert.equal(catalog.words[0].example, "The boat entered the harbour.");
    const detail = await remoteAtlas.loadWordEntry("harbour");
    assert.equal(detail.exampleZh, "小船驶入了港口。");
    assert.equal(detail.example2, "The harbour was crowded with fishing boats.");
    assert.equal(detail.audioExample2, "https://atlas.example/words/audio/ex2/harbour.mp3");
    assert.equal(requests.length, 2);
    assert.ok(requests.some((url) => url.endsWith("/entries/0.json")));
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});

test("downloads every entry chunk for offline dictionary use", async () => {
  const index = {
    chunk: 1,
    cefr: ["A1"],
    topics: [],
    words: [
      ["alpha", "alpha", "n. 甲", "", 0, 0, 0],
      ["beta", "beta", "n. 乙", "", 0, 0, 0],
    ],
  };
  const previousWx = globalThis.wx;
  const requested = [];
  const files = {};
  globalThis.wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getFileSystemManager() {
      return {
        writeFile({ filePath, data, success }) { files[filePath] = data; success(); },
        readFile({ filePath, success, fail }) { files[filePath] ? success({ data: files[filePath] }) : fail(new Error("missing")); },
      };
    },
    request({ url, success }) {
      requested.push(url);
      const id = url.includes("/0.json") ? "alpha" : "beta";
      success({ statusCode: 200, data: url.endsWith("index.json") ? index : [{ id, ex: [{ en: `${id} sample sentence.`, zh: `${id} 例句。` }] }] });
    },
  };
  const remoteAtlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected module ${id}`);
  });
  try {
    const updates = [];
    const result = await remoteAtlas.downloadOfflineAtlas((value) => updates.push(value.percent));
    assert.deepEqual(result, { chunks: 2, words: 2 });
    assert.deepEqual(updates, [50, 100]);
    assert.equal(requested.filter((url) => url.includes("/entries/")).length, 2);
    const catalog = await remoteAtlas.loadVocabulary();
    assert.equal(catalog.words[0].example, "alpha sample sentence.");
    assert.equal(catalog.words[1].example, "beta sample sentence.");
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});

test("loads cached index and chunks after the network becomes unavailable", async () => {
  const files = {};
  const index = { chunk: 100, cefr: ["A1"], topics: [], words: [["cached", "cached", "adj. 已缓存", "", 0, 0, 0]] };
  const entries = [{ id: "cached", w: "cached", ex: [{ en: "A cached example.", zh: "一条例句。" }] }];
  const previousWx = globalThis.wx;
  globalThis.wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getFileSystemManager() {
      return {
        writeFile({ filePath, data, success }) { files[filePath] = data; success(); },
        readFile({ filePath, success, fail }) { files[filePath] ? success({ data: files[filePath] }) : fail(new Error("missing")); },
      };
    },
    request({ url, success }) { success({ statusCode: 200, data: url.endsWith("index.json") ? index : entries }); },
  };
  const makeAtlas = () => loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected module ${id}`);
  });
  try {
    await makeAtlas().loadWordEntry("cached");
    globalThis.wx.request = ({ fail }) => fail(new Error("offline"));
    const restored = await makeAtlas().loadWordEntry("cached");
    assert.equal(restored.word, "cached");
    assert.equal(restored.example, "A cached example.");
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});

test("failed remote word requests still open matching offline demo entries", async () => {
  const previousWx = globalThis.wx;
  const previousWarn = console.warn;
  globalThis.wx = { request({ fail }) { fail(new Error("offline")); } };
  console.warn = () => {};
  const remoteAtlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected module ${id}`);
  });

  try {
    assert.equal((await remoteAtlas.loadVocabulary()).source, "sample");
    const demo = await remoteAtlas.loadWordEntry(seed[0].id);
    assert.equal(demo.word, seed[0].word);
    assert.equal(demo.example, seed[0].example);
  } finally {
    console.warn = previousWarn;
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});

test("loads a pasted private catalog and uses it for study choices", async () => {
  const previousWx = globalThis.wx;
  globalThis.wx = {
    getStorageSync(key) {
      if (key === "baotuo:settings") return { dataset: "private" };
      if (key === "baotuo:private-vocabulary-v1") return { name: "我的词表", words: [{ word: "orbit", meaning: "轨道", example: "The satellite entered orbit.", cefr: "B2" }] };
      return null;
    },
  };
  const privateService = loadCommonJs(path.join(here, "private-atlas.js"), () => { throw new Error("Unexpected import"); });
  const privateAtlas = loadCommonJs(path.join(here, "atlas.js"), (id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "" };
    if (id === "../seed") return seed;
    if (id === "../core/progress") return core;
    if (id === "./private-atlas") return privateService;
    if (id === "./settings") return { loadSettings: () => ({ dataset: "private" }) };
    throw new Error(`Unexpected import ${id}`);
  });
  try {
    const catalog = await privateAtlas.loadVocabulary();
    assert.equal(catalog.source, "private");
    assert.equal(catalog.words[0].word, "orbit");
    const entry = await privateAtlas.loadWordEntry("orbit");
    assert.equal(entry.example, "The satellite entered orbit.");
    const study = await privateAtlas.loadStudySet(core.emptyProgress(), 1, "new");
    assert.deepEqual(study.words.map((word) => word.id), ["orbit"]);
    assert.equal(study.choices[0].meaning, "轨道");
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});
