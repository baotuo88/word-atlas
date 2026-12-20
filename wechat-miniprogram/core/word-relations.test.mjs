import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const moduleShim = { exports: {} };
new Function("module", fs.readFileSync(new URL("./word-relations.js", import.meta.url), "utf8"))(moduleShim);
const { normalizeRelationWord, resolveWordRelations } = moduleShim.exports;

test("word relations link catalog matches and keep unavailable terms as text", () => {
  const word = {
    id: "create",
    families: ["creation", "creative (adj.)", "creator", "unknown"],
    synonyms: ["make", "create"],
    antonyms: ["destroy"],
  };
  const catalog = [
    { id: "create", word: "create" },
    { id: "creation", word: "creation" },
    { id: "creative", word: "creative" },
    { id: "make", word: "make" },
    { id: "destroy", word: "destroy" },
  ];
  assert.deepEqual(resolveWordRelations(word, catalog), {
    familyLinks: [
      { label: "creation", id: "creation" },
      { label: "creative (adj.)", id: "creative" },
      { label: "creator", id: "" },
      { label: "unknown", id: "" },
    ],
    synonymLinks: [{ label: "make", id: "make" }, { label: "create", id: "" }],
    antonymLinks: [{ label: "destroy", id: "destroy" }],
  });
});

test("word relation normalization ignores case and trailing grammar labels", () => {
  assert.equal(normalizeRelationWord("  Better (adj.)  "), "better");
  assert.deepEqual(resolveWordRelations({ id: "x", families: [" BETTER (adj.)"] }, [{ id: "better", word: "better" }]).familyLinks,
    [{ label: "BETTER (adj.)", id: "better" }]);
});
