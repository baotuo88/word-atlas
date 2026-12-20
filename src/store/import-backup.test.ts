import assert from "node:assert/strict";
import { test } from "node:test";
import type { CardState } from "./srs";

// Import the store before defining window so its listener block stays off.
const { store, importBackup } = await import("./store");

const map = new Map<string, string>();
(globalThis as unknown as { window: unknown }).window = { setTimeout: () => 0, clearTimeout: () => {} };
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => (map.has(k) ? (map.get(k) as string) : null),
  setItem: (k: string, v: string) => void map.set(k, v),
  removeItem: (k: string) => void map.delete(k),
};

const card: CardState = { due: 1, s: 2, d: 5, el: 0, sd: 1, ls: 0, reps: 1, lapses: 0, st: 2, seen: 1 };

test("a backup whose inner progress.version is unsupported is rejected, not silently wiped", () => {
  store.useDataset("word-atlas-open");
  store.progress((p) => ({ ...p, cards: { keep: card } }));

  const backup = JSON.stringify({
    app: "word-atlas",
    version: 2,
    progress: { version: 1, datasetId: "word-atlas-open", cards: { keep: card } },
    settings: {},
  });
  const res = importBackup(backup);

  assert.equal(res.ok, false, "an unreadable backup must not report success");
  assert.deepEqual(Object.keys(store.get().progress.cards), ["keep"], "existing progress must survive a rejected import");
});

test("imports a WeChat mini program backup and preserves its learning state", () => {
  store.useDataset("word-atlas-open");
  const backup = JSON.stringify({
    app: "word-atlas",
    version: 2,
    exported: "2026-12-20T00:00:00.000Z",
    progress: {
      version: 2,
      datasetId: "word-atlas-open",
      cards: { harbour: { due: 2, s: 8, d: 5, el: 2, sd: 4, ls: 0, reps: 3, lapses: 1, st: 2, last: 1, seen: 0 } },
      bookmarks: ["harbour"],
      known: ["island"],
      days: { "2026-12-20": { n: 1, r: 2, c: 1, t: 42 } },
      typing: [],
      revlog: [{ id: "harbour", g: 3, at: 1 }],
      session: null,
      mistakes: ["harbour"],
    },
    settings: { accent: "us", dailyNew: 20, retention: 0.92, startLevel: 3, onboarded: true },
  });

  const result = importBackup(backup);

  assert.deepEqual(result, { ok: true, cards: 1 });
  assert.equal(store.get().progress.cards.harbour.s, 8);
  assert.deepEqual(store.get().progress.bookmarks, ["harbour"]);
  assert.deepEqual(store.get().progress.known, ["island"]);
  assert.deepEqual(store.get().progress.days["2026-12-20"], { n: 1, r: 2, c: 1, t: 42 });
  assert.equal(store.get().settings.accent, "us");
  assert.equal(store.get().settings.startLevel, 3);
  assert.deepEqual(store.get().progress.revlog, [{ id: "harbour", g: 3, at: 1 }]);
});
