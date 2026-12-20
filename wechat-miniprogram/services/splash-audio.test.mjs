import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./splash-audio.js", import.meta.url), "utf8");

function setup(enabled = true, fail = false) {
  const players = [];
  const ducking = [];
  const timers = new Map();
  let next = 0;
  const module = { exports: {} };
  const wx = {
    createInnerAudioContext() {
      if (fail) throw new Error("audio unavailable");
      const player = {
        plays: 0, destroyed: false,
        onEnded(fn) { this.end = fn; },
        onError(fn) { this.error = fn; },
        play() { this.plays += 1; },
        destroy() { this.destroyed = true; },
      };
      players.push(player);
      return player;
    },
  };
  new Function("require", "module", "wx", "setTimeout", "clearTimeout", source)((id) => {
    if (id === "./settings") return { loadSettings: () => ({ sfx: enabled }) };
    if (id === "./ambience") return { duckAmbience: (value) => ducking.push(value) };
    throw new Error(`Unexpected import ${id}`);
  }, module, wx, (fn, delay) => { timers.set(++next, { fn, delay }); return next; }, (id) => timers.delete(id));
  function advance(delay) {
    for (const [id, timer] of [...timers]) {
      if (timer.delay <= delay && timers.delete(id)) timer.fn();
    }
  }
  return { ...module.exports, players, ducking, timers, advance };
}

test("plays bundled opening clips in sequence and restores ambience after completion", () => {
  const api = setup();
  assert.equal(api.playSplashAudio(), true);
  assert.equal(api.players[0].src, "/audio/splash-burst.mp3");
  api.advance(350);
  assert.deepEqual(api.players.map((p) => p.src), ["/audio/splash-burst.mp3", "/audio/splash-door.mp3", "/audio/splash-voice.mp3"]);
  assert.equal(api.ducking.at(-1), true);
  api.players.forEach((p) => p.end());
  assert.equal(api.ducking.at(-1), false);
  assert.ok(api.players.every((p) => p.destroyed));
  assert.equal(api.timers.size, 0);
});

test("muting prevents playback and leaving cancels delayed voice playback", () => {
  const muted = setup(false);
  assert.equal(muted.playSplashAudio(), false);
  assert.equal(muted.players.length, 0);
  const api = setup();
  api.playSplashAudio();
  api.stopSplashAudio();
  api.advance(6000);
  assert.equal(api.players.length, 1);
  assert.ok(api.players[0].destroyed);
  assert.equal(api.ducking.at(-1), false);
});

test("audio errors and missing end events release players without blocking entry", () => {
  const unavailable = setup(true, true);
  assert.doesNotThrow(() => unavailable.playSplashAudio());
  unavailable.advance(6000);
  assert.equal(unavailable.ducking.at(-1), false);
  const api = setup();
  api.playSplashAudio();
  api.advance(350);
  api.players[0].error();
  api.advance(6000);
  assert.ok(api.players.every((p) => p.destroyed));
  assert.equal(api.ducking.at(-1), false);
});

test("late events from a cancelled opening do not interrupt the next opening", () => {
  const api = setup();
  api.playSplashAudio();
  const old = api.players[0];
  api.playSplashAudio();
  old.error();
  old.end();
  api.advance(350);
  const active = api.players.slice(1);
  assert.equal(active.length, 3);
  assert.ok(active.every((p) => !p.destroyed));
  assert.equal(api.ducking.at(-1), true);
  api.stopSplashAudio();
});
