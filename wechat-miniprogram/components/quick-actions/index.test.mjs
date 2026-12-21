import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const source = fs.readFileSync(new URL("./index.js", import.meta.url), "utf8");

function createComponent(stackLength = 0) {
  let definition;
  const routes = [];
  const navigation = {
    navigateTo: ({ url }) => routes.push(["navigate", url]),
    redirectTo: ({ url }) => routes.push(["redirect", url]),
    switchTab: ({ url }) => routes.push(["tab", url]),
  };
  new Function("Component", "wx", "getCurrentPages", source)((value) => { definition = value; }, navigation, () => Array.from({ length: stackLength }));
  const instance = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch); },
    ...definition.methods,
  };
  return { definition, instance, routes };
}

test("quick action panel opens and closes without navigating", () => {
  const { instance, routes } = createComponent();
  instance.toggle();
  assert.equal(instance.data.open, true);
  instance.close();
  assert.equal(instance.data.open, false);
  assert.deepEqual(routes, []);
});

test("quick action panel switches tabs and opens registered subpages", () => {
  const { instance, routes } = createComponent();
  instance.openAction({ currentTarget: { dataset: { id: "vocabulary" } } });
  instance.openAction({ currentTarget: { dataset: { id: "search" } } });
  instance.openAction({ currentTarget: { dataset: { id: "word", wordId: "a & b" } } });
  assert.deepEqual(routes, [
    ["tab", "/pages/vocabulary/index"],
    ["navigate", "/pages/search/index"],
    ["navigate", "/pages/word/index?id=a%20%26%20b"],
  ]);
  assert.equal(instance.data.open, false);
});

test("unknown actions are ignored and the global search is reachable", () => {
  const { definition, instance, routes } = createComponent();
  assert.ok(definition.data.actions.some(({ id }) => id === "search"));
  instance.openAction({ currentTarget: { dataset: { id: "missing" } } });
  assert.deepEqual(routes, []);
});

test("page actions replace the current route when the navigation stack is full", () => {
  const { instance, routes } = createComponent(10);
  instance.openAction({ currentTarget: { dataset: { id: "galaxy" } } });
  assert.deepEqual(routes, [["redirect", "/pages/galaxy/index"]]);
});

test("every registered mini program page exposes the shared quick action panel", () => {
  const pages = ["today", "vocabulary", "practice", "profile", "learn", "placement", "galaxy", "word", "about", "search"];
  for (const page of pages) {
    const folder = new URL(`../../pages/${page}/`, import.meta.url);
    const config = JSON.parse(fs.readFileSync(new URL("index.json", folder), "utf8"));
    const template = fs.readFileSync(new URL("index.wxml", folder), "utf8");
    assert.equal(config.usingComponents?.["quick-actions"], "/components/quick-actions/index", page);
    assert.match(template, /<quick-actions\s*\/>/, page);
  }
});
