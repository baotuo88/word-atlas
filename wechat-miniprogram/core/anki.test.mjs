import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const source = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "anki.js"), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const { buildAnkiCsv } = moduleShim.exports;

test("builds an Anki CSV with a header, UTF-8 BOM, and escaped quoted cells", () => {
  const csv = buildAnkiCsv([{
    word: "say \"hello\"",
    meaning: "打招呼, 问候",
    ipa: "/sɛ/",
    example: "She said, \"hello\".",
    exampleZh: "她说了“你好”。",
  }]);
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(csv, /"Word","Meaning","IPA","Example","Translation"/);
  assert.match(csv, /"say ""hello""","打招呼, 问候","\/sɛ\/","She said, ""hello""\.","她说了“你好”。"/);
});
