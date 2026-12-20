import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "galaxy.js"), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const galaxy = moduleShim.exports;

test("places words in a stable 3D field and reflects learning states", () => {
  const words = [
    { id: "one", word: "one", topic: "daily" },
    { id: "two", word: "two", topic: "daily" },
    { id: "three", word: "three", topic: "travel" },
  ];
  const points = galaxy.makeGalaxyPoints(words, { seenIds: ["one"], knownIds: ["three"], cards: { two: {} } });
  assert.equal(points.length, 3);
  assert.deepEqual(points.map((point) => point.state), ["learning", "learning", "mastered"]);
  assert.ok(points.every(({ x, y, z }) => Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)));
  assert.deepEqual(galaxy.makeGalaxyPoints(words).map(({ x, y, z }) => [x, y, z]), galaxy.makeGalaxyPoints(words).map(({ x, y, z }) => [x, y, z]));
});

test("projects stars into the viewport and finds the nearest tapped word", () => {
  const points = galaxy.makeGalaxyPoints([{ id: "star", word: "star", topic: "space" }]);
  const view = { width: 320, height: 480, radius: 150, yaw: 0.2, pitch: -0.1, zoom: 1 };
  const projected = galaxy.projectGalaxyPoint(points[0], view);
  assert.ok(projected.x >= 0 && projected.x <= view.width);
  assert.ok(projected.y >= 0 && projected.y <= view.height);
  assert.equal(galaxy.findNearestGalaxyPoint(points, view, projected.x, projected.y)?.id, "star");
  assert.equal(galaxy.findNearestGalaxyPoint(points, view, 0, 0), null);
});

test("chooses a lit star and aims the camera at it", () => {
  const points = galaxy.makeGalaxyPoints([
    { id: "new", word: "new", topic: "space" },
    { id: "seen", word: "seen", topic: "space" },
    { id: "known", word: "known", topic: "space" },
  ], { knownIds: ["known"], seenIds: ["seen"] });
  assert.equal(galaxy.chooseGalaxyTarget(points, () => 0)?.id, "seen");
  assert.equal(galaxy.chooseGalaxyTarget(points, () => 0.99)?.id, "known");
  const view = { width: 320, height: 480, radius: 150, yaw: 0, pitch: 0, zoom: 1 };
  const aimed = galaxy.aimGalaxyView(points[1], view);
  const projected = galaxy.projectGalaxyPoint(points[1], aimed);
  assert.ok(Math.abs(projected.x - view.width / 2) < 1e-8);
  assert.ok(Math.abs(projected.y - view.height / 2) < 1e-8);
  assert.ok(aimed.zoom > view.zoom);
});

test("target selection falls back to an unlearned star and handles an empty galaxy", () => {
  const points = galaxy.makeGalaxyPoints([{ id: "first", word: "first", topic: "space" }, { id: "last", word: "last", topic: "space" }]);
  assert.equal(galaxy.chooseGalaxyTarget(points, () => 0.99)?.id, "last");
  assert.equal(galaxy.chooseGalaxyTarget([], () => 0), null);
});
