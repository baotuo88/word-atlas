import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./private-atlas.js", import.meta.url), "utf8");

function setup(initial) {
  const storage = { "baotuo:private-vocabulary-v1": initial };
  const module = { exports: {} };
  const wx = {
    getStorageSync(key) { return storage[key]; },
    setStorageSync(key, value) { storage[key] = value; },
    removeStorageSync(key) { delete storage[key]; },
  };
  new Function("module", "wx", source)(module, wx);
  return { ...module.exports, storage };
}

test("normalizes a pasted word array and keeps rich entry fields", () => {
  const api = setup();
  const catalog = api.savePrivateCatalog({ name: "我的 IELTS 词库", words: [
    { word: "serendipity", zh: "意外收获", sentence: "It was pure serendipity.", translation: "那纯属意外收获。", cefr: "C1", topic: "thinking", fam: ["serendipitous"] },
    { word: "", meaning: "忽略" },
  ] });
  assert.equal(catalog.name, "我的 IELTS 词库");
  assert.equal(catalog.words.length, 1);
  assert.equal(catalog.words[0].id, "serendipity");
  assert.equal(catalog.words[0].exampleZh, "那纯属意外收获。");
  assert.equal(api.loadPrivateCatalog().words[0].families[0], "serendipitous");
});

test("rejects malformed or empty catalogs and can remove the saved catalog", () => {
  const api = setup();
  assert.throws(() => api.savePrivateCatalog({ words: [] }), /没有有效词条/);
  assert.throws(() => api.savePrivateCatalog({ nope: true }), /需要是数组/);
  api.savePrivateCatalog([{ word: "alpha", meaning: "甲" }]);
  assert.equal(api.loadPrivateCatalog().words.length, 1);
  api.clearPrivateCatalog();
  assert.equal(api.loadPrivateCatalog(), null);
});
