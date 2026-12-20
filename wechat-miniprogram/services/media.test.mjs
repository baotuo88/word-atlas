import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "media.js"), "utf8");

function loadMedia(wx, tasks = []) {
  const moduleShim = { exports: {} };
  new Function("require", "module", "wx", source)((id) => {
    if (id === "../config") return { ATLAS_BASE_URL: "https://atlas.example/words" };
    if (id === "./atlas") return {
      getOfflineAudioPacks: async () => [],
      getOfflineAudioTasks: async () => tasks,
      getOfflineMediaPacks: async () => [],
      getOfflineMediaTasks: async () => tasks,
    };
    throw new Error(`Unexpected import ${id}`);
  }, moduleShim, wx);
  return moduleShim.exports;
}

test("resolves downloaded pronunciation URLs to local persistent files", () => {
  const cache = {
    "baotuo:offline-audio-v1": {
      "https://atlas.example/words/audio/uk/hello.mp3": "/userdata/hello.mp3",
    },
  };
  const wx = {
    getStorageSync: (key) => cache[key],
    setStorageSync: (key, value) => { cache[key] = value; },
  };
  const media = loadMedia(wx);
  assert.equal(media.resolveAudioSource("https://atlas.example/words/audio/uk/hello.mp3"), "/userdata/hello.mp3");
  assert.equal(media.resolveAudioSource("https://elsewhere.example/audio.mp3"), "https://elsewhere.example/audio.mp3");
});

test("resolves cached atlas images and example audio through the shared media resolver", () => {
  const thumb = "https://atlas.example/words/thumb/hello.webp";
  const image = "https://atlas.example/words/img/hello.webp";
  const example = "https://atlas.example/words/audio/ex/hello.mp3";
  const cache = { "baotuo:offline-audio-v1": { [thumb]: "/userdata/thumb.webp", [image]: "/userdata/image.webp", [example]: "/userdata/example.mp3" } };
  const media = loadMedia({ getStorageSync: (key) => cache[key] });
  assert.equal(media.resolveMediaSource(thumb), "/userdata/thumb.webp");
  assert.equal(media.resolveMediaSource(image), "/userdata/image.webp");
  assert.equal(media.resolveAudioSource(example), "/userdata/example.mp3");
});

test("downloads and clears all selected-level images and example recordings", async () => {
  const tasks = [
    { id: "hello", kind: "thumb", url: "https://atlas.example/words/thumb/hello.webp" },
    { id: "hello", kind: "example", url: "https://atlas.example/words/audio/ex/hello.mp3" },
  ];
  const storage = {};
  const removed = [];
  const wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
    downloadFile({ filePath, success }) { success({ statusCode: 200, filePath }); return { abort() {} }; },
    getFileSystemManager: () => ({ unlink: ({ filePath }) => removed.push(filePath) }),
  };
  const media = loadMedia(wx, tasks);
  const result = await media.startOfflineMediaPack("A1", () => {}).promise;
  assert.equal(result.succeeded, 2);
  assert.equal(media.resolveMediaSource(tasks[0].url), "/userdata/baotuo-media-thumb-hello.webp");
  assert.equal(await media.clearOfflineMediaPack("A1"), 2);
  assert.equal(media.resolveMediaSource(tasks[0].url), tasks[0].url);
  assert.equal(removed.length, 2);
});

test("downloads and indexes selected audio files for offline playback", async () => {
  const storage = {};
  const downloaded = [];
  const wx = {
    env: { USER_DATA_PATH: "/userdata" },
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
    downloadFile({ url, filePath, success }) {
      downloaded.push(url);
      success({ statusCode: 200, filePath });
      return { abort() {} };
    },
  };
  const tasks = [
    { id: "hello", url: "https://atlas.example/words/audio/uk/hello.mp3" },
    { id: "world", url: "https://atlas.example/words/audio/uk/world.mp3" },
  ];
  const media = loadMedia(wx, tasks);
  const updates = [];
  const download = media.startOfflineAudioPack("A1", "uk", (value) => updates.push(value.percent));
  const result = await download.promise;
  assert.equal(result.succeeded, 2);
  assert.equal(result.failed, 0);
  assert.equal(downloaded.length, 2);
  assert.equal(updates.at(-1), 100);
  assert.equal(media.resolveAudioSource(tasks[0].url), "/userdata/baotuo-audio-uk-hello.mp3");
});

test("removes only the selected level and accent from local audio index", async () => {
  const first = "https://atlas.example/words/audio/uk/a.mp3";
  const second = "https://atlas.example/words/audio/uk/b.mp3";
  const otherAccent = "https://atlas.example/words/audio/us/a.mp3";
  const storage = { "baotuo:offline-audio-v1": { [first]: "/userdata/a.mp3", [second]: "/userdata/b.mp3", [otherAccent]: "/userdata/us-a.mp3" } };
  const removedFiles = [];
  const wx = {
    getStorageSync: (key) => storage[key],
    setStorageSync: (key, value) => { storage[key] = value; },
    getFileSystemManager: () => ({ unlink: ({ filePath }) => removedFiles.push(filePath) }),
  };
  const media = loadMedia(wx, [
    { id: "a", url: first }, { id: "b", url: second },
  ]);
  assert.equal(await media.clearOfflineAudioPack("A1", "uk"), 2);
  assert.deepEqual(storage["baotuo:offline-audio-v1"], { [otherAccent]: "/userdata/us-a.mp3" });
  assert.deepEqual(removedFiles, ["/userdata/a.mp3", "/userdata/b.mp3"]);
});
