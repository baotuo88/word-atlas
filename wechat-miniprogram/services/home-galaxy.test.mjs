import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./home-galaxy.js", import.meta.url), "utf8");
const moduleShim = { exports: {} };
new Function("module", "require", source)(moduleShim, (id) => {
  if (id === "../core/galaxy") return { projectGalaxyPoint(point, view) {
    const yaw = view.yaw || 0; const pitch = view.pitch || 0;
    const cosYaw = Math.cos(yaw); const sinYaw = Math.sin(yaw);
    const x1 = point.x * cosYaw - point.z * sinYaw; const z1 = point.x * sinYaw + point.z * cosYaw;
    const cosPitch = Math.cos(pitch); const sinPitch = Math.sin(pitch);
    const y2 = point.y * cosPitch - z1 * sinPitch; const z2 = point.y * sinPitch + z1 * cosPitch;
    const perspective = 2.2 / (2.2 + z2);
    return { x: view.width / 2 + x1 * view.radius * view.zoom * perspective, y: view.height / 2 + y2 * view.radius * view.zoom * perspective, depth: z2, scale: perspective };
  } };
  throw new Error(`Unexpected dependency ${id}`);
});
const { createHomeGalaxyPreview, samplePoints } = moduleShim.exports;

function scheduler() {
  let next = 0;
  const pending = new Map();
  return {
    schedule(callback, delay) { const id = ++next; pending.set(id, { callback, delay }); return id; },
    cancel(id) { pending.delete(id); },
    run() {
      const item = pending.entries().next().value;
      if (!item) return false;
      pending.delete(item[0]);
      item[1].callback();
      return true;
    },
    size() { return pending.size; },
  };
}

function canvasWithContext() {
  const calls = [];
  const context = {
    clearRect(...args) { calls.push(["clear", ...args]); },
    createRadialGradient(...args) {
      calls.push(["gradient", ...args]);
      return { addColorStop() {} };
    },
    fillRect(...args) { calls.push(["rect", ...args]); },
    beginPath() { calls.push(["begin"]); },
    arc(...args) { calls.push(["arc", ...args]); },
    fill() { calls.push(["fill"]); },
    fillStyle: "",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    shadowColor: "",
    shadowBlur: 0,
  };
  return { canvas: { getContext: () => context }, calls };
}

function points(size) {
  return Array.from({ length: size }, (_, index) => ({
    id: `word-${index}`,
    x: (index % 9) / 10,
    y: ((index * 3) % 11) / 15,
    z: ((index * 7) % 13) / 18,
    state: index % 3 === 0 ? "mastered" : index % 3 === 1 ? "learning" : "new",
    highlight: index % 10 === 0,
  }));
}

test("home galaxy samples large catalogs without losing deterministic order", () => {
  const all = points(2000);
  assert.equal(samplePoints(all, 520).length, 520);
  assert.equal(samplePoints(all, 520)[0].id, "word-0");
  assert.equal(samplePoints(all, 520).at(-1).id, "word-1996");
  assert.equal(samplePoints(all, 900).length, 900);
  assert.equal(samplePoints(all, 3000).length, 2000);
});

test("home galaxy draws a rotating preview, refreshes states, and releases its timer", () => {
  const clock = scheduler();
  const { canvas, calls } = canvasWithContext();
  const field = createHomeGalaxyPreview(canvas, {
    width: 205,
    height: 196,
    points: points(1000),
    schedule: clock.schedule,
    cancel: clock.cancel,
    maxPoints: 520,
  });
  assert.equal(field.getPointCount(), 520);
  assert.equal(field.isRunning(), false);
  assert.ok(calls.some(([name]) => name === "gradient"));
  field.start();
  assert.equal(field.isRunning(), true);
  assert.equal(clock.size(), 1);
  clock.run();
  assert.ok(calls.filter(([name]) => name === "arc").length >= 520);
  field.setPoints(points(80));
  assert.equal(field.getPointCount(), 80);
  field.stop();
  assert.equal(field.isRunning(), false);
  assert.equal(clock.size(), 0);
  field.destroy();
  assert.ok(calls.some(([name]) => name === "clear"));
});

test("home galaxy safely degrades without Canvas 2D", () => {
  assert.equal(createHomeGalaxyPreview(null), null);
  assert.equal(createHomeGalaxyPreview({ getContext: () => null }), null);
});
