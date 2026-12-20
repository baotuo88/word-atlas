import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = path.dirname(fileURLToPath(import.meta.url));

test("progress service loads and exports the date helper", () => {
  const coreModule = { exports: {} };
  const vendorModule = { exports: {} };
  new Function("exports", "module", fs.readFileSync(path.join(here, "../core/vendor/ts-fsrs.js"), "utf8"))(vendorModule.exports, vendorModule);
  const srsModule = { exports: {} };
  new Function("require", "module", fs.readFileSync(path.join(here, "../core/srs.js"), "utf8"))((id) => {
    if (id === "./vendor/ts-fsrs") return vendorModule.exports;
    throw new Error(`Unexpected module ${id}`);
  }, srsModule);
  const coreSource = fs.readFileSync(path.join(here, "../core/progress.js"), "utf8");
  new Function("require", "module", coreSource)((id) => {
    if (id === "./srs") return srsModule.exports;
    throw new Error(`Unexpected module ${id}`);
  }, coreModule);

  const serviceModule = { exports: {} };
  const serviceSource = fs.readFileSync(path.join(here, "progress.js"), "utf8");
  const miniRequire = (id) => {
    if (id === "../core/progress") return coreModule.exports;
    throw new Error(`Unexpected module ${id}`);
  };
  new Function("require", "module", serviceSource)(miniRequire, serviceModule);
  const progress = serviceModule.exports;

  assert.equal(typeof progress.loadProgress, "function");
  assert.equal(typeof progress.recordAnswer, "function");
  assert.equal(progress.todayKey(new Date(2026, 11, 18)), "2026-12-18");
});
