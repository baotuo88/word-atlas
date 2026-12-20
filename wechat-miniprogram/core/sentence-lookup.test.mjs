import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const moduleShim = { exports: {} };
new Function("module", fs.readFileSync(new URL("./sentence-lookup.js", import.meta.url), "utf8"))(moduleShim);
const { lookupWord, tokenizeSentence } = moduleShim.exports;

const catalog = [
  { id: "study", word: "study", meaning: "学习" },
  { id: "run", word: "run", meaning: "跑" },
  { id: "make", word: "make", meaning: "制作" },
  { id: "go", word: "go", meaning: "去" },
  { id: "well", word: "well", meaning: "好" },
  { id: "known", word: "known", meaning: "已知" },
  { id: "state-of-art", word: "state-of-art", meaning: "先进的" },
];

test("sentence lookup resolves exact, inflected, and irregular forms", () => {
  assert.equal(lookupWord(catalog, "STUDY")?.id, "study");
  assert.equal(lookupWord(catalog, "studies")?.id, "study");
  assert.equal(lookupWord(catalog, "running")?.id, "run");
  assert.equal(lookupWord(catalog, "making")?.id, "make");
  assert.equal(lookupWord(catalog, "went")?.id, "go");
  assert.equal(lookupWord(catalog, "unknown"), null);
});

test("sentence tokens preserve punctuation, split hyphens, and exclude the current entry", () => {
  assert.deepEqual(tokenizeSentence("Studies, then running!", catalog, "study"), [
    { text: "Studies", id: "" }, { text: ", ", id: "" },
    { text: "then", id: "" }, { text: " ", id: "" }, { text: "running", id: "run" }, { text: "!", id: "" },
  ]);
  assert.deepEqual(tokenizeSentence("state-of-art", catalog), [
    { text: "state-of-art", id: "state-of-art" },
  ]);
});
