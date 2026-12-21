import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./splash-particles.js", import.meta.url), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const { createSplashParticleField, makeSplashTargets } = moduleShim.exports;

function createCanvas() {
  const calls = [];
  const context = {
    clearRect(...args) { calls.push(["clear", ...args]); },
    fillRect(...args) { calls.push(["fill", ...args]); },
    fillStyle: "",
    globalCompositeOperation: "source-over",
  };
  return { canvas: { getContext: () => context }, context, calls };
}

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

test("splash targets are deterministic, bounded, and fill the requested particle count", () => {
  const first = makeSplashTargets(375, 812, 360);
  const second = makeSplashTargets(375, 812, 360);
  assert.equal(first.length, 360);
  assert.deepEqual(first, second);
  assert.ok(first.some(({ x, y }) => x > 150 && x < 225 && y > 150 && y < 260));
  assert.ok(first.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
});

test("splash particle targets spell WORD ATLAS across the brand wordmark area", () => {
  const points = makeSplashTargets(375, 812, 360);
  const unit = Math.min(375, 812) / 92;
  const wordmarkTop = 812 * 0.24 + unit * 23;
  const wordmarkBottom = wordmarkTop + unit * 0.72 * 7;
  const wordmark = points.filter(({ y }) => y >= wordmarkTop && y <= wordmarkBottom);
  assert.ok(wordmark.length > 60);
  const columns = new Set(wordmark.map(({ x }) => Math.floor(x / (unit * 0.72))));
  assert.ok(columns.size >= 45);
  assert.ok(Math.min(...wordmark.map(({ x }) => x)) < 115);
  assert.ok(Math.max(...wordmark.map(({ x }) => x)) > 260);
});

test("splash particle field starts, opens into a burst, and stops cleanly", () => {
  const clock = scheduler();
  const { canvas, calls } = createCanvas();
  const field = createSplashParticleField(canvas, {
    width: 375,
    height: 812,
    count: 360,
    schedule: clock.schedule,
    cancel: clock.cancel,
    random: () => 0.5,
  });
  assert.equal(field.count, 360);
  assert.equal(field.getPhase(), "gather");
  assert.equal(clock.size(), 1);
  clock.run();
  assert.ok(calls.some(([name]) => name === "fill"));
  field.open();
  assert.equal(field.getPhase(), "open");
  clock.run();
  const fillCountAfterOpen = calls.filter(([name]) => name === "fill").length;
  assert.ok(fillCountAfterOpen > 360);
  field.open();
  field.stop();
  assert.equal(clock.size(), 0);
  field.destroy();
  assert.equal(clock.size(), 0);
  assert.ok(calls.some(([name]) => name === "clear"));
});

test("splash particle field safely degrades when Canvas 2D is unavailable", () => {
  assert.equal(createSplashParticleField(null), null);
  assert.equal(createSplashParticleField({ getContext: () => null }), null);
});
