import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.dirname(fileURLToPath(import.meta.url));
const shim = { exports: {} };
new Function("module", fs.readFileSync(path.join(root, "practice.js"), "utf8"))(shim);
const { buildPracticePool } = shim.exports;
const catalog = [
  { id: "a1", cefr: "A1" }, { id: "a2", cefr: "A2" },
  { id: "b1", cefr: "B1" }, { id: "b2", cefr: "B2" },
];

test("practice path starts at the selected CEFR level and is capped at 400", () => {
  assert.deepEqual(buildPracticePool("path", catalog, {}, "B1").map((word) => word.id), ["b1", "b2"]);
  assert.deepEqual(buildPracticePool("path", catalog, {}, "all").map((word) => word.id), ["a1", "a2", "b1", "b2"]);
  const large = Array.from({ length: 450 }, (_, index) => ({ id: String(index), cefr: "A1" }));
  assert.equal(buildPracticePool("path", large, {}, "all").length, 400);
});

test("recent practice is ordered by card review time and ignores missing catalog entries", () => {
  const progress = { cards: { a1: { lastReview: 10 }, a2: { lastReview: 30 }, gone: { lastReview: 50 } } };
  assert.deepEqual(buildPracticePool("recent", catalog, progress).map((word) => word.id), ["a2", "a1"]);
});

test("mistake and favorite sources use mini program progress fields", () => {
  const progress = { incorrectIds: ["b1", "missing"], favoriteIds: ["a2"] };
  assert.deepEqual(buildPracticePool("mistakes", catalog, progress).map((word) => word.id), ["b1"]);
  assert.deepEqual(buildPracticePool("saved", catalog, progress).map((word) => word.id), ["a2"]);
});
