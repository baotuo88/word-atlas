import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "services/theme.js"), "utf8");

function createTheme(systemTheme = "dark") {
  const calls = [];
  const wx = {
    getSystemInfoSync: () => ({ theme: systemTheme }),
    setNavigationBarColor: (value) => calls.push(["navigation", value]),
    setBackgroundColor: (value) => calls.push(["background", value]),
  };
  const moduleShim = { exports: {} };
  new Function("module", "require", "wx", source)(moduleShim, () => ({ loadSettings: () => ({ theme: "system" }) }), wx);
  return { ...moduleShim.exports, calls };
}

test("system theme resolves from device appearance and applies matching page colors", () => {
  const light = createTheme("light");
  assert.equal(light.resolveTheme("system"), "light");
  assert.equal(light.themeClass("system"), "theme-light");
  assert.equal(light.applyTheme("system"), "theme-light");
  assert.equal(light.calls[0][1].backgroundColor, "#f6f1e7");

  const dark = createTheme("dark");
  assert.equal(dark.resolveTheme("system"), "dark");
  assert.equal(dark.applyTheme("system"), "theme-dark");
  assert.equal(dark.calls[0][1].backgroundColor, "#101827");
});

test("explicit theme choices override the device appearance", () => {
  const theme = createTheme("dark");
  assert.equal(theme.resolveTheme("light"), "light");
  assert.equal(theme.resolveTheme("dark"), "dark");
});
