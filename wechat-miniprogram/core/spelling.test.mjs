import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.dirname(fileURLToPath(import.meta.url));
const shim = { exports: {} };
new Function("module", fs.readFileSync(path.join(root, "spelling.js"), "utf8"))(shim);
const { acceptsSentence, acceptsSpelling } = shim.exports;

test("accepts common British and American spellings for word practice", () => {
  assert.equal(acceptsSpelling("liter", "litre"), true);
  assert.equal(acceptsSpelling("center", "centre"), true);
  assert.equal(acceptsSpelling("centered", "centred"), false);
});

test("sentence practice accepts spelling variants while preserving punctuation", () => {
  assert.equal(acceptsSentence("We bought a liter of milk.", "We bought a litre of milk."), true);
  assert.equal(acceptsSentence("We bought a liter of milk", "We bought a litre of milk."), false);
  assert.equal(acceptsSentence("We bought milk.", "We bought a litre of milk."), false);
});
