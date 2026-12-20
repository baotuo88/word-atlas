import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));

function loadCore() {
  const vendor = { exports: {} };
  new Function("exports", "module", fs.readFileSync(path.join(here, "../core/vendor/ts-fsrs.js"), "utf8"))(vendor.exports, vendor);
  const srs = { exports: {} };
  new Function("require", "module", fs.readFileSync(path.join(here, "../core/srs.js"), "utf8"))((id) => {
    if (id === "./vendor/ts-fsrs") return vendor.exports;
    throw new Error(`Unexpected import ${id}`);
  }, srs);
  const core = { exports: {} };
  new Function("require", "module", fs.readFileSync(path.join(here, "../core/progress.js"), "utf8"))((id) => {
    if (id === "./srs") return srs.exports;
    throw new Error(`Unexpected import ${id}`);
  }, core);
  return core.exports;
}

function loadProgressService(core) {
  const module = { exports: {} };
  new Function("require", "module", fs.readFileSync(path.join(here, "progress.js"), "utf8"))((id) => {
    if (id === "../core/progress") return core;
    throw new Error(`Unexpected import ${id}`);
  }, module);
  return module.exports;
}

test("keeps open and private learning progress in separate storage slots", () => {
  const core = loadCore();
  const open = { ...core.emptyProgress(), seenIds: ["open-word"] };
  const storage = {
    "baotuo:settings": { dataset: "open" },
    "word-atlas:wechat:progress:v2": open,
  };
  const previousWx = globalThis.wx;
  globalThis.wx = {
    getStorageSync(key) { return storage[key]; },
    setStorageSync(key, value) { storage[key] = value; },
    showToast() {},
  };
  try {
    const service = loadProgressService(core);
    assert.deepEqual(service.loadProgress().seenIds, ["open-word"]);
    storage["baotuo:settings"] = { dataset: "private" };
    assert.deepEqual(service.loadProgress().seenIds, []);
    const privateProgress = { ...core.emptyProgress(), seenIds: ["private-word"] };
    service.saveProgress(privateProgress);
    storage["baotuo:settings"] = { dataset: "open" };
    assert.deepEqual(service.loadProgress().seenIds, ["open-word"]);
    storage["baotuo:settings"] = { dataset: "private" };
    assert.deepEqual(service.loadProgress().seenIds, ["private-word"]);
  } finally {
    if (previousWx === undefined) delete globalThis.wx;
    else globalThis.wx = previousWx;
  }
});
