import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const shim = { exports: {} };
new Function("module", fs.readFileSync(new URL("./word-navigation.js", import.meta.url), "utf8"))(shim);
const { getWordNavigation } = shim.exports;

const words = [{ id: "a" }, { id: "b" }, { id: "c" }];

test("word navigation returns adjacent catalog entries and one-based position", () => {
  assert.deepEqual(getWordNavigation(words, "b"), { index: 2, total: 3, previous: words[0], next: words[2] });
});

test("word navigation handles catalog boundaries and missing entries", () => {
  assert.deepEqual(getWordNavigation(words, "a"), { index: 1, total: 3, previous: null, next: words[1] });
  assert.deepEqual(getWordNavigation(words, "c"), { index: 3, total: 3, previous: words[1], next: null });
  assert.deepEqual(getWordNavigation(words, "missing"), { index: 0, total: 3, previous: null, next: null });
});
