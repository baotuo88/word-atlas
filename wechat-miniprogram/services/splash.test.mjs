import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./splash.js", import.meta.url), "utf8");

function setup({ enabled = true, storage = {}, unavailable = false } = {}) {
  const module = { exports: {} };
  new Function("require", "module", "wx", source)((id) => {
    if (id === "./settings") return { loadSettings: () => ({ splash: enabled }) };
    if (id === "../core/progress") return {
      todayKey: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    };
    throw new Error(`Unexpected import ${id}`);
  }, module, {
    getStorageSync(key) { if (unavailable) throw new Error("storage"); return storage[key]; },
    setStorageSync(key, value) { if (unavailable) throw new Error("storage"); storage[key] = value; },
  });
  return { ...module.exports, storage };
}

test("shows once per local calendar day and persists across launches", () => {
  const api = setup();
  const today = new Date(2026, 11, 20, 23, 59);
  assert.equal(api.shouldShowSplash(false, today), true);
  api.markSplashSeen(today);
  assert.equal(api.storage["baotuo:splash-date"], "2026-12-20");
  assert.equal(api.shouldShowSplash(false, today), false);
  assert.equal(setup({ storage: api.storage }).shouldShowSplash(false, today), false);
  assert.equal(api.shouldShowSplash(false, new Date(2026, 11, 21, 0, 1)), true);
});

test("honors the switch and bypasses splash for deep-link launches", () => {
  assert.equal(setup({ enabled: false }).shouldShowSplash(), false);
  assert.equal(setup().shouldShowSplash(true), false);
});

test("storage failures still allow entry and suppress repeats during the launch", () => {
  const api = setup({ unavailable: true });
  assert.equal(api.shouldShowSplash(), true);
  assert.doesNotThrow(() => api.markSplashSeen());
  assert.equal(api.shouldShowSplash(), false);
});
