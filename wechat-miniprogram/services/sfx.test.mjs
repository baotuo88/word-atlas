import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "sfx.js"), "utf8");

function setup(enabled) {
  const storage = {};
  const player = { plays: 0, onError() {}, stop() {}, play() { this.plays += 1; } };
  const wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
    createInnerAudioContext: () => player,
    downloadFile({ filePath, success }) { success({ statusCode: 200, filePath }); },
  };
  const moduleShim = { exports: {} };
  new Function("require", "module", "wx", source)((id) => {
    if (id === "../config") return { AMBIENCE_BASE_URL: "https://cdn.example/sfx" };
    if (id === "./settings") return { loadSettings: () => ({ sfx: enabled }) };
    throw new Error(`Unexpected import ${id}`);
  }, moduleShim, wx);
  return { api: moduleShim.exports, player };
}

test("downloads and plays an interaction cue when effects are enabled", async () => {
  const { api, player } = setup(true);
  assert.equal(await api.playCue("correct"), true);
  assert.equal(player.src, "/userdata/baotuo-sfx-correct.mp3");
  assert.equal(player.plays, 1);
});

test("does not load or play cues when effects are disabled", async () => {
  const { api, player } = setup(false);
  assert.equal(await api.playCue("wrong"), false);
  assert.equal(player.plays, 0);
});
