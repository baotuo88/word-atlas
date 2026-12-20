import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "ambience.js"), "utf8");

function setup() {
  const storage = {};
  const player = {
    calls: [],
    onError() {},
    stop() { this.calls.push(["stop"]); },
    play() { this.calls.push(["play"]); },
  };
  const wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
    createInnerAudioContext: () => player,
    downloadFile({ filePath, success }) { success({ statusCode: 200, filePath }); },
  };
  const settingsKey = "baotuo:settings";
  const moduleShim = { exports: {} };
  new Function("require", "module", "wx", source)((id) => {
    if (id === "../config") return { AMBIENCE_BASE_URL: "https://cdn.example/sfx" };
    if (id === "./settings") return {
      loadSettings: () => storage[settingsKey] || { ambience: "off", ambienceVolume: 0.45 },
      updateSettings(patch) {
        storage[settingsKey] = { ...(storage[settingsKey] || { ambience: "off", ambienceVolume: 0.45 }), ...patch };
        return storage[settingsKey];
      },
    };
    throw new Error(`Unexpected import ${id}`);
  }, moduleShim, wx);
  return { api: moduleShim.exports, player, storage };
}

test("downloads and loops a selected ambience, supports volume changes and stop", async () => {
  const { api, player, storage } = setup();
  assert.deepEqual(await api.setAmbience("rain", 0.6), { playing: true, label: "雨天图书馆" });
  assert.equal(player.src, "/userdata/baotuo-ambience-rain.mp3");
  assert.equal(player.loop, true);
  assert.equal(player.volume, 0.6);
  assert.equal(storage["baotuo:settings"].ambience, "rain");
  api.duckAmbience(true);
  assert.equal(player.volume, 0.18);
  api.setVolume(0.35);
  assert.equal(player.volume, 0.105);
  assert.deepEqual(await api.setAmbience("off", 0.35), { playing: false });
  assert.equal(storage["baotuo:settings"].ambience, "off");
  assert.ok(player.calls.some((call) => call[0] === "stop"));
});
