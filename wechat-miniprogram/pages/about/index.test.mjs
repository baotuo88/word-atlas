import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const source = fs.readFileSync(path.join(root, "pages/about/index.js"), "utf8");

function createPage() {
  let definition;
  const copied = [];
  const toasts = [];
  const wx = {
    setClipboardData: ({ data, success }) => { copied.push(data); success(); },
    showToast: (value) => toasts.push(value),
  };
  new Function("Page", "require", "wx", source)((value) => { definition = value; }, () => ({ loadVocabulary: async () => ({ words: [] }), applyTheme: () => "theme-dark" }), wx);
  return { page: { ...definition, data: definition.data }, copied, toasts };
}

test("about page copies repository, full catalog, and project documentation links", () => {
  const { page, copied, toasts } = createPage();
  for (const key of ["repository", "json", "csv", "docs"]) {
    page.copyResource.call(page, { currentTarget: { dataset: { key } } });
  }
  assert.deepEqual(copied, [
    "https://github.com/designfuchen/word-atlas",
    "https://raw.githubusercontent.com/designfuchen/word-atlas/main/data/word-atlas.json",
    "https://raw.githubusercontent.com/designfuchen/word-atlas/main/data/word-atlas.csv",
    "https://github.com/designfuchen/word-atlas/blob/main/README.md",
  ]);
  assert.equal(toasts.length, 4);
});

test("about page ignores unknown resource keys", () => {
  const { page, copied } = createPage();
  page.copyResource.call(page, { currentTarget: { dataset: { key: "unknown" } } });
  assert.equal(copied.length, 0);
});
