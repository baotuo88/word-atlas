import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "placement.js"), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const { pickPlacementWords, scorePlacement } = moduleShim.exports;

const words = Array.from({ length: 60 }, (_, index) => ({
  id: `word-${index}`,
  word: `word${index}`,
  meaning: `释义${index}`,
  more: "",
  ipa: "/wɜːd/",
  cefr: ["A1", "A2", "B1", "B2", "C1", "C2"][Math.floor(index / 10)],
  topic: `topic-${index % 5}`,
  media: 1,
}));

test("placement selects three distinct words for each available level", () => {
  const selected = pickPlacementWords(words, 42);
  assert.equal(selected.length, 18);
  for (const level of ["A1", "A2", "B1", "B2", "C1", "C2"]) {
    assert.equal(selected.filter((word) => word.cefr === level).length, 3);
  }
  assert.deepEqual(pickPlacementWords(words, 42).map((word) => word.id), selected.map((word) => word.id));
});

test("placement scores familiarity and recommends the first weak level", () => {
  const selected = pickPlacementWords(words, 42);
  const answers = selected.map((word) => ["A1", "A2", "B1"].includes(word.cefr) ? "know" : "unknown");
  const result = scorePlacement(selected, answers, words.length);
  assert.equal(result.startCode, "B2");
  assert.equal(result.levels[0].percent, 100);
  assert.equal(result.levels[3].percent, 0);
  const allKnown = scorePlacement(selected, selected.map(() => "know"), 7298);
  assert.equal(allKnown.estimatedVocab, 7298);
  assert.equal(allKnown.startCode, "C2");
});
