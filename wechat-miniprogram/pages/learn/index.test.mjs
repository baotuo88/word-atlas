import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./index.js", import.meta.url), "utf8");

function createPage() {
  let page;
  const callbacks = [];
  const fields = { scale() {} };
  const canvas = { width: 100, height: 80, getContext: () => fields };
  let created = 0;
  let destroyed = 0;
  const dependencies = {
    "../../services/quiz": {}, "../../services/audio": {}, "../../services/atlas": {},
    "../../core/progress": {}, "../../core/srs": {}, "../../core/spelling": {},
    "../../services/progress": {}, "../../services/settings": { loadSettings: () => ({ sfx: false }) },
    "../../services/sfx": {}, "../../services/poster": {}, "../../services/media": {},
    "../../services/theme": { applyTheme: () => "theme-dark" },
    "../../services/session-galaxy": {
      createSessionGalaxy() {
        created += 1;
        return { start() {}, destroy() { destroyed += 1; } };
      },
    },
    "../../config": { AMBIENCE_BASE_URL: "https://example.test/audio" },
  };
  new Function("Page", "require", "wx", source)(
    (definition) => { page = definition; },
    (id) => { assert.ok(id in dependencies, `Unexpected dependency ${id}`); return dependencies[id]; },
    {
      createSelectorQuery() {
        return { in() { return this; }, select() { return this; }, fields() { return this; }, exec(callback) { callbacks.push(callback); } };
      },
      getSystemInfoSync: () => ({ pixelRatio: 2 }),
    },
  );
  page.data = { finished: true, summaryWords: [{ id: "word" }] };
  page.setData = (patch) => Object.assign(page.data, patch);
  return { page, callbacks, canvas, get created() { return created; }, get destroyed() { return destroyed; } };
}

test("session galaxy pauses on hide, resumes on show, and ignores delayed hidden canvas queries", () => {
  const fixture = createPage();
  fixture.page.onShow();
  assert.equal(fixture.callbacks.length, 1);
  fixture.page.onHide();
  fixture.callbacks[0]([{ node: fixture.canvas, width: 100, height: 80 }]);
  assert.equal(fixture.created, 0);

  fixture.page.onShow();
  fixture.callbacks[1]([{ node: fixture.canvas, width: 100, height: 80 }]);
  assert.equal(fixture.created, 1);
  fixture.page.onHide();
  assert.equal(fixture.destroyed, 1);
  fixture.page.onUnload();
  assert.equal(fixture.destroyed, 1);
});
