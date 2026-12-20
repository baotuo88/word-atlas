import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.dirname(fileURLToPath(import.meta.url));
const shim = { exports: {} };
new Function("module", fs.readFileSync(path.join(root, "search.js"), "utf8"))(shim);
const { damerauLevenshtein, matchSense, searchAtlas } = shim.exports;
const words = [
  { id: "wind", word: "wind", meaning: "n. 风", more: "v. 缠绕|v. 蜿蜒", order: 0 },
  { id: "windy", word: "windy", meaning: "adj. 有风的", order: 1 },
  { id: "receive", word: "receive", meaning: "v. 收到", order: 2 },
  { id: "river", word: "river", meaning: "n. 河流", example: "The river runs through town.", order: 3 },
];

test("Chinese search considers later meanings and ranks an exact sense first", () => {
  assert.equal(matchSense(words[0], "缠绕").score > 0, true);
  assert.equal(searchAtlas(words, "缠绕")[0].id, "wind");
});

test("English search ranks exact words and recovers adjacent transpositions", () => {
  assert.equal(searchAtlas(words, "wind")[0].id, "wind");
  assert.equal(damerauLevenshtein("recieve", "receive", 1), 1);
  assert.equal(searchAtlas(words, "recieve")[0].id, "receive");
});

test("example text remains searchable after spelling lookup", () => {
  assert.equal(searchAtlas(words, "runs through")[0].id, "river");
});

test("search exposes the matching later sense and ranks meanings above translated examples", () => {
  const catalog = [
    { id: "boat", word: "boat", meaning: "n. 船", exampleZh: "船正在河流中航行。" },
    ...words,
  ];
  assert.equal(matchSense(words[0], "缠绕").sense, "v. 缠绕");
  assert.deepEqual(searchAtlas(catalog, "河流").map((word) => word.id), ["river", "boat"]);
  assert.equal(searchAtlas(catalog, "航行")[0].id, "boat");
});
