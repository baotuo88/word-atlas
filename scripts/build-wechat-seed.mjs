import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = JSON.parse(fs.readFileSync(path.join(root, "data/word-atlas.json"), "utf8"));
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
const perLevel = 10;
const selected = [];

for (const level of levels) {
  const pool = source.filter((word) => word.cefr === level && word.ex?.[0]?.en && word.senses?.[0]?.zh);
  const step = Math.max(1, Math.floor(pool.length / perLevel));
  for (let i = 0; i < pool.length && selected.filter((word) => word.cefr === level).length < perLevel; i += step) {
    const word = pool[i];
    selected.push({
      id: word.id,
      word: word.w,
      ipa: word.uk,
      meaning: `${word.senses[0].pos} ${word.senses[0].zh}`.trim(),
      example: word.ex[0].en,
      exampleZh: word.ex[0].zh,
      cefr: word.cefr,
      image: `../../images/demo/${word.id}.webp`,
    });
  }
}

const out = path.join(root, "wechat-miniprogram/data/seed.js");
const imageDir = path.join(root, "wechat-miniprogram/images/demo");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.mkdirSync(imageDir, { recursive: true });
for (const word of selected) {
  const sourceImage = path.join(root, "public/atlas/thumb", `${word.id}.webp`);
  if (fs.existsSync(sourceImage)) fs.copyFileSync(sourceImage, path.join(imageDir, `${word.id}.webp`));
}
fs.writeFileSync(out, `// Generated from data/word-atlas.json by npm run build:wechat-seed.\nmodule.exports = ${JSON.stringify(selected, null, 2)};\n`);
console.log(`Generated ${selected.length} demo words and thumbnails at ${path.relative(root, out)}`);
