import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "poster.js"), "utf8");

function createContext() {
  return {
    calls: [],
    scale(...args) { this.calls.push(["scale", ...args]); },
    createLinearGradient() { return { addColorStop() {} }; },
    beginPath() {}, moveTo() {}, arcTo() {}, closePath() {}, clip() {}, save() {}, restore() {}, fill() {}, stroke() {}, fillRect() {},
    measureText(value) { return { width: String(value).length * 8 }; },
    fillText(...args) { this.calls.push(["text", ...args]); },
  };
}

function loadPoster() {
  const ctx = createContext();
  const canvas = { getContext: () => ctx, createImage: () => ({}) };
  const state = { menuPath: "", temp: "wxfile://tmp/poster.png", hidden: 0 };
  const wx = {
    getSystemInfoSync: () => ({ pixelRatio: 3 }),
    showLoading() {},
    hideLoading() { state.hidden += 1; },
    createSelectorQuery: () => ({
      in() { return this; }, select() { return this; }, fields() { return this; },
      exec(callback) { callback([{ node: canvas }]); },
    }),
    canvasToTempFilePath(options) { state.dimensions = [options.destWidth, options.destHeight]; options.success({ tempFilePath: state.temp }); },
    showShareImageMenu({ path }) { state.menuPath = path; },
    showToast() {},
  };
  const moduleShim = { exports: {} };
  new Function("module", "wx", source)(moduleShim, wx);
  return { api: moduleShim.exports, state, ctx, canvas };
}

test("renders a poster and opens the WeChat image-sharing menu", async () => {
  const { api, state, ctx, canvas } = loadPoster();
  const path = await api.renderPoster({}, {
    kind: "word", title: "harbour", subtitle: "A1 · /ˈhɑːbə/",
    primary: "n. 港口", secondary: "The boat entered the harbour.", extra: "小船驶入了港口。",
  });
  assert.equal(path, state.temp);
  assert.deepEqual(state.dimensions, [1080, 1440]);
  assert.equal(canvas.width, 1080);
  assert.equal(canvas.height, 1440);
  assert.ok(ctx.calls.some((call) => call[0] === "text" && call[1] === "harbour"));
  await api.sharePoster({}, { kind: "result", title: "练习完成", primary: "正确率 90%" });
  assert.equal(state.menuPath, state.temp);
  assert.ok(state.hidden >= 2);
});
