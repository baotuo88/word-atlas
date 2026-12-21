import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const mini = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function createPage() {
  let page;
  const cues = [];
  const dependencies = {
    "../../seed": [],
    "../../core/typing": { editDistance() {}, typingDelta: (previous, next) => ({ total: Math.max(0, next.length - previous.length) }), typingStats() {} },
    "../../core/spelling": { acceptsSentence() {}, acceptsSpelling() {} },
    "../../services/progress": { loadProgress() {}, recordSpeaking() {}, recordTyping() {} },
    "../../services/atlas": { loadVocabulary() {}, loadWordEntry() {} },
    "../../services/audio": { playAudio() {} },
    "../../services/sfx": { playCue: (name) => cues.push(name) },
    "../../core/practice": { buildPracticePool() {} },
    "../../services/theme": { applyTheme() {} },
  };
  new Function("Page", "require", fs.readFileSync(path.join(mini, "pages/practice/index.js"), "utf8"))(
    (definition) => { page = definition; },
    (id) => {
      assert.ok(id in dependencies, `Unexpected import ${id}`);
      return dependencies[id];
    },
  );
  page.data = structuredClone(page.data);
  page.setData = (patch) => Object.assign(page.data, patch);
  return { page, cues };
}

test("typing practice cues inserted characters, including replacements, but stays quiet on deletion", () => {
  const { page, cues } = createPage();
  page.data.current = { target: "word" };
  page.onInput({ detail: { value: "w" } });
  page.onInput({ detail: { value: "wx" } });
  page.onInput({ detail: { value: "w" } });
  page.onInput({ detail: { value: "words" } });
  assert.deepEqual(cues, ["key", "key", "key"]);
  assert.equal(page.data.value, "words");
});

test("typing practice does not play a key cue when input is unchanged or no question is active", () => {
  const { page, cues } = createPage();
  page.onInput({ detail: { value: "draft" } });
  page.data.current = { target: "word" };
  page.onInput({ detail: { value: "draft" } });
  assert.deepEqual(cues, []);
});
