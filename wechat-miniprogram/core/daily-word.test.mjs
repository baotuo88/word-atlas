import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const moduleShim = { exports: {} };
new Function("module", fs.readFileSync(new URL("./daily-word.js", import.meta.url), "utf8"))(moduleShim);
const { cefrRank, hasImage, hashSeed, selectDailyWord } = moduleShim.exports;

test("daily word ranks CEFR levels and recognizes image media", () => {
  assert.equal(cefrRank("A2"), 1);
  assert.equal(cefrRank("b1"), 2);
  assert.equal(cefrRank(4), 4);
  assert.equal(hasImage({ media: 1 }), true);
  assert.equal(hasImage({ media: "5" }), true);
  assert.equal(hasImage({ image: "demo.webp" }), true);
  assert.equal(hasImage({ media: 2 }), false);
});

test("daily word follows the web selection rule and stable day hash", () => {
  const words = [
    { id: "a1", cefr: "A1", image: "a1.webp" },
    { id: "b1-no-image", cefr: "B1" },
    { id: "b1", cefr: "B1", media: 1 },
    { id: "c1", cefr: "C1", image: "c1.webp" },
  ];
  const day = "2026-12-21";
  const eligible = [words[2], words[3]];
  const expected = eligible[hashSeed(day) % eligible.length];
  assert.deepEqual(selectDailyWord(words, day), expected);
  assert.equal(selectDailyWord(words, day), selectDailyWord(words, day));
});

test("daily word falls back to every catalog when the preferred pool is empty", () => {
  const words = [
    { id: "a1", cefr: "A1", image: "a1.webp" },
    { id: "a2", cefr: "A2", media: 1 },
  ];
  assert.equal(selectDailyWord(words, "2026-12-21").id, words[hashSeed("2026-12-21") % words.length].id);
  assert.equal(selectDailyWord([], "2026-12-21"), null);
  assert.equal(selectDailyWord(null, "2026-12-21"), null);
});
