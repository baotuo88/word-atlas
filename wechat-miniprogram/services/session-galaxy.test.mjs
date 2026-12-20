import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./session-galaxy.js", import.meta.url), "utf8");
const galaxyModule = { exports: {} };
new Function("module", "require", source)(galaxyModule, (id) => {
  if (id === "../core/galaxy") return {
    makeGalaxyPoints(words) { return words.map((word, index) => ({ id: word.id, x: index / 10, y: 0, z: 0 })); },
    projectGalaxyPoint(point, view) { return { x: view.width / 2 + point.x, y: view.height / 2, scale: 1 }; },
  };
  throw new Error(`Unexpected dependency ${id}`);
});
const { createSessionGalaxy } = galaxyModule.exports;

function fixture() {
  let next = 0;
  let now = 0;
  const pending = new Map();
  const events = [];
  const context = {
    clearRect() {}, createRadialGradient() { return { addColorStop() {} }; }, fillRect() {},
    beginPath() {}, arc() {}, fill() {}, draw() {},
  };
  const canvas = { getContext: () => context };
  const field = createSessionGalaxy(canvas, [
    { id: "one", topic: "a" }, { id: "two", topic: "a" }, { id: "one", topic: "a" },
  ], {
    schedule(callback, delay) { const id = ++next; pending.set(id, { callback, at: now + delay }); return id; },
    cancel(id) { pending.delete(id); },
    now: () => now,
    onIgnite(point) { events.push(`ignite:${point.id}`); },
    onComplete() { events.push("complete"); },
  });
  function advance(ms) {
    const end = now + ms;
    while (true) {
      const due = [...pending].filter(([, item]) => item.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      now = due[1].at;
      pending.delete(due[0]);
      due[1].callback();
    }
    now = end;
  }
  return { field, events, pending, advance };
}

test("session galaxy lights each distinct word in order and completes once", () => {
  const { field, events, advance, pending } = fixture();
  assert.equal(field.getCount(), 2);
  field.start();
  advance(500);
  assert.deepEqual(events, ["ignite:one"]);
  advance(500);
  assert.deepEqual(events, ["ignite:one", "ignite:two", "complete"]);
  assert.equal(field.isFinished(), true);
  assert.equal(pending.size, 0);
  field.start();
  assert.equal(pending.size, 0);
});

test("session galaxy cancellation stops pending frames and safely degrades", () => {
  const { field, pending } = fixture();
  field.start();
  assert.equal(pending.size, 1);
  field.destroy();
  assert.equal(pending.size, 0);
  assert.equal(createSessionGalaxy(null, []), null);
  assert.equal(createSessionGalaxy({ getContext: () => null }, []), null);
});
