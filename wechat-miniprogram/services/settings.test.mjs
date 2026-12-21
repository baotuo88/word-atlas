import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "services/settings.js"), "utf8");

function createSettings(storage = {}) {
  const wx = {
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
  };
  const moduleShim = { exports: {} };
  new Function("module", "wx", source)(moduleShim, wx);
  return { ...moduleShim.exports, storage };
}

test("loads defaults and persists valid accent and autoplay choices", () => {
  const { loadSettings, updateSettings, storage } = createSettings();
  assert.deepEqual(loadSettings(), { accent: "uk", autoplay: true, sfx: true, splash: true, spell: true, theme: "dark", dataset: "open", ambience: "off", ambienceVolume: 0.45, dailyNew: 10, onboarded: false });
  assert.deepEqual(updateSettings({ accent: "us", autoplay: false }), {
    accent: "us", autoplay: false, sfx: true, splash: true, spell: true, theme: "dark", dataset: "open", ambience: "off", ambienceVolume: 0.45, dailyNew: 10, onboarded: false,
  });
  assert.equal(storage["baotuo:settings"].accent, "us");
});

test("sanitizes invalid stored preference values", () => {
  const { loadSettings } = createSettings({
    "baotuo:settings": { accent: "xx", autoplay: 1, sfx: "yes", theme: "neon", ambience: "alien", ambienceVolume: 5 },
  });
  assert.deepEqual(loadSettings(), { accent: "uk", autoplay: true, sfx: true, splash: true, spell: true, theme: "dark", dataset: "open", ambience: "off", ambienceVolume: 1, dailyNew: 10, onboarded: true });
});

test("bounds the daily new-word target and persists custom values", () => {
  const { loadSettings, updateSettings } = createSettings({ "baotuo:settings": { dailyNew: 500 } });
  assert.equal(loadSettings().dailyNew, 100);
  assert.equal(updateSettings({ dailyNew: 17 }).dailyNew, 17);
  assert.equal(updateSettings({ dailyNew: 0 }).dailyNew, 1);
});

test("keeps the splash preference when other preferences change", () => {
  const { loadSettings, updateSettings } = createSettings();
  assert.equal(updateSettings({ splash: false }).splash, false);
  updateSettings({ sfx: false });
  assert.equal(loadSettings().splash, false);
});

test("persists the system theme choice and sanitizes unsupported themes", () => {
  const { loadSettings, updateSettings } = createSettings();
  assert.equal(updateSettings({ theme: "system" }).theme, "system");
  assert.equal(loadSettings().theme, "system");
  assert.equal(updateSettings({ theme: "automatic" }).theme, "dark");
});
