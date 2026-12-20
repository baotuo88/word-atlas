import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.dirname(fileURLToPath(import.meta.url));
const shim = { exports: {} };
new Function("module", fs.readFileSync(path.join(root, "playlist.js"), "utf8"))(shim);
const { AudioPlaylist } = shim.exports;

function fakePlayer() {
  const handlers = {};
  return {
    handlers,
    onEnded(fn) { handlers.ended = fn; },
    onError(fn) { handlers.error = fn; },
    play() { this.isPlaying = true; },
    pause() { this.isPlaying = false; },
    stop() { this.isPlaying = false; },
    destroy() { this.destroyed = true; },
  };
}

test("playlist follows filtered tracks, advances at end, and wraps controls", () => {
  const player = fakePlayer();
  const playlist = new AudioPlaylist(() => player);
  playlist.setTracks([{ id: "a", url: "a.mp3" }, { id: "b", url: "b.mp3" }]);
  assert.equal(playlist.play(0), true);
  assert.equal(player.src, "a.mp3");
  player.handlers.ended();
  assert.equal(player.src, "b.mp3");
  playlist.next();
  assert.equal(player.src, "a.mp3");
  playlist.prev();
  assert.equal(player.src, "b.mp3");
  playlist.toggle();
  assert.equal(playlist.playing, false);
  playlist.toggle();
  assert.equal(playlist.playing, true);
  playlist.destroy();
  assert.equal(player.destroyed, true);
});

test("updating a filtered list keeps the current word when it remains available", () => {
  const player = fakePlayer();
  const playlist = new AudioPlaylist(() => player);
  playlist.setTracks([{ id: "a", url: "a.mp3" }, { id: "b", url: "b.mp3" }]);
  playlist.play(1);
  playlist.setTracks([{ id: "b", url: "b-us.mp3" }, { id: "c", url: "c.mp3" }]);
  assert.equal(playlist.snapshot().index, 0);
  assert.equal(playlist.snapshot().track.id, "b");
});

test("changing the active filtered word or accent updates playback immediately", () => {
  const player = fakePlayer();
  const playlist = new AudioPlaylist(() => player);
  playlist.setTracks([{ id: "a", url: "a.mp3" }, { id: "b", url: "b.mp3" }]);
  playlist.play(1);
  playlist.setTracks([{ id: "c", url: "c.mp3" }]);
  assert.equal(player.src, "c.mp3");
  playlist.setTracks([]);
  assert.equal(playlist.playing, false);
  assert.equal(playlist.snapshot().count, 0);
});

test("repeat-one replays the current track until switched back to list repeat", () => {
  const player = fakePlayer();
  const playlist = new AudioPlaylist(() => player);
  playlist.setTracks([{ id: "a", url: "a.mp3" }, { id: "b", url: "b.mp3" }]);
  playlist.setRepeat("one");
  playlist.play(0);
  player.handlers.ended();
  assert.equal(playlist.snapshot().track.id, "a");
  assert.equal(playlist.snapshot().repeat, "one");
  playlist.setRepeat("all");
  player.handlers.ended();
  assert.equal(playlist.snapshot().track.id, "b");
});
