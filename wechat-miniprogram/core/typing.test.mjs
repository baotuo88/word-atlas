import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "typing.js"), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const { editDistance, normalizeText, typingDelta, typingStats } = moduleShim.exports;

test("typing compares case-insensitively and normalizes whitespace", () => {
  assert.equal(normalizeText("  Hello   WORLD "), "hello world");
  assert.equal(editDistance("Hello world", "hello   world"), 0);
  assert.equal(editDistance("cat", "cut"), 1);
});

test("typing stats use standard five-character words and bounded accuracy", () => {
  assert.deepEqual(typingStats(100, 120, 60000), { wpm: 20, accuracy: 83 });
  assert.deepEqual(typingStats(0, 0, 0), { wpm: 0, accuracy: 0 });
});

test("typing delta counts inserted and replaced Unicode characters but not deletions", () => {
  assert.deepEqual(typingDelta("w", "wx", "word"), { total: 1, correct: 0 });
  assert.deepEqual(typingDelta("wx", "w", "word"), { total: 0, correct: 0 });
  assert.deepEqual(typingDelta("wrod", "word", "word"), { total: 2, correct: 2 });
  assert.deepEqual(typingDelta("cafe", "café", "café"), { total: 1, correct: 1 });
});
