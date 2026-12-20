import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mini = path.join(root, "wechat-miniprogram");
const app = JSON.parse(fs.readFileSync(path.join(mini, "app.json"), "utf8"));
const project = JSON.parse(fs.readFileSync(path.join(root, "project.config.json"), "utf8"));
const seedPath = path.join(mini, "data/seed.js");
const seedText = fs.readFileSync(seedPath, "utf8");
const seedModule = { exports: null };
new Function("module", seedText)(seedModule);
const seed = seedModule.exports;
const errors = [];

if (project.miniprogramRoot !== "wechat-miniprogram/") errors.push("project.config.json miniprogramRoot does not point to wechat-miniprogram/");
if (!Array.isArray(app.pages) || app.pages.length === 0) errors.push("app.json must define at least one page");
if (new Set(app.pages || []).size !== (app.pages || []).length) errors.push("app.json must not register a page more than once");
for (const page of app.pages || []) {
  for (const ext of [".js", ".json", ".wxml", ".wxss"]) {
    if (!fs.existsSync(path.join(mini, `${page}${ext}`))) errors.push(`Missing page file ${page}${ext}`);
  }
}
for (const item of app.tabBar?.list || []) {
  if (!app.pages.includes(item.pagePath)) errors.push(`Tab page ${item.pagePath} is missing from app.json pages`);
}
if (Array.isArray(app.tabBar?.list) && app.tabBar.list.length < 2) errors.push("app.json tabBar must have at least two pages");
if (!Array.isArray(seed) || seed.length < 20) errors.push("The generated demo seed must contain at least 20 words");
if (Array.isArray(seed) && seed.some((word) => !word.id || !word.word || !word.meaning || !word.example)) errors.push("A demo word is missing a required field");
if (Array.isArray(seed)) {
  for (const word of seed) {
    if (!fs.existsSync(path.join(mini, "images/demo", `${word.id}.webp`))) errors.push(`Missing demo thumbnail for ${word.id}`);
  }
}

if (errors.length) {
  console.error(errors.map((error) => `- ${error}`).join("\n"));
  process.exitCode = 1;
} else {
  console.log(`WeChat Mini Program scaffold is valid (${app.pages.length} pages, ${seed.length} demo words).`);
}
