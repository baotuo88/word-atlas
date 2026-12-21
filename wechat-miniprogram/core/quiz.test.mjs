import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = fs.readFileSync(path.join(root, "services/quiz.js"), "utf8");
const moduleShim = { exports: {} };
new Function("module", source)(moduleShim);
const { applySpellSetting, buildSession, buildStudySession, queueRetry } = moduleShim.exports;

test("today plan places reviews first, then introduces new words in groups of five before recall", () => {
  const reviews = [{ id: "review", word: "review", meaning: "复习词" }];
  const fresh = Array.from({ length: 6 }, (_, index) => ({
    id: `new-${index}`, word: `new${index}`, meaning: `新词${index}`,
    example: `A new${index} example.`, exampleZh: `新词${index}例句`,
  }));
  const choices = [...reviews, ...fresh, ...Array.from({ length: 4 }, (_, i) => ({ id: `extra-${i}`, word: `extra${i}`, meaning: `干扰${i}` }))];
  const session = buildStudySession(reviews, fresh, choices);
  assert.equal(session[0].id, "review");
  assert.equal(session[0].mode, "meaning");
  assert.deepEqual(session.slice(1, 6).map((step) => step.mode), Array(5).fill("intro"));
  assert.equal(session.slice(6, 11).every((step) => step.mode !== "intro"), true);
  assert.equal(session[11].mode, "intro");
  assert.equal(session[12].mode === "intro", false);
  assert.equal(session[1].example, "A new0 example.");
  assert.equal(session.filter((step) => step.mode === "intro").length, 6);
});

test("builds four unique meaning choices and preserves the correct answer id", () => {
  const words = [
    { id: "one", word: "one", meaning: "n. 一", cefr: "A1", example: "One bird flew away." },
    { id: "two", word: "two", meaning: "n. 二", cefr: "A1", example: "Two birds came back." },
  ];
  const pool = [
    ...words,
    { id: "three", meaning: "n. 三" },
    { id: "four", meaning: "n. 四" },
    { id: "five", meaning: "n. 五" },
  ];

  for (const question of buildSession(words, pool)) {
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options.map((option) => option.id)).size, 4);
    assert.ok(question.options.some((option) => option.id === question.answerId));
  }
});

test("uses picture recognition when the word has an illustration", () => {
  const words = [
    { id: "one", word: "one", meaning: "一", example: "One." },
    { id: "two", word: "two", meaning: "二", example: "Two.", image: "two.webp" },
  ];
  const pool = words.concat([
    { id: "three", word: "three", meaning: "三" },
    { id: "four", word: "four", meaning: "四" },
  ]);
  const [meaning, picture] = buildSession(words, pool);
  assert.equal(meaning.mode, "meaning");
  assert.equal(picture.mode, "picture");
  assert.ok(picture.options.some((option) => option.id === "two" && option.text === "two"));
});

test("creates listening questions with the selected accent and carries audio sources", () => {
  const words = Array.from({ length: 4 }, (_, index) => ({
    id: `w${index}`, word: `word${index}`, meaning: `词${index}`,
    audioUk: `uk-${index}.mp3`, audioUs: `us-${index}.mp3`,
  }));
  const session = buildSession(words, words, "us");
  assert.equal(session[3].mode, "listen-us");
  assert.equal(session[3].audioUs, "us-3.mp3");
  assert.equal(session[3].audioUk, "uk-3.mp3");
  assert.ok(session[3].options.some((option) => option.id === "w3" && option.text === "word3"));
});

test("adds spelling recall for mature reviewed words when the preference is enabled", () => {
  const words = [{ id: "centre", word: "centre", meaning: "中心", example: "We met in the centre of town." , card: { stability: 6 } }];
  const [question] = buildSession(words, words, "uk", { spell: true });
  assert.equal(question.mode, "spell");
  assert.deepEqual(question.options, []);
  assert.match(question.example, /_____ /);
  assert.equal(question.meaning, "中心");
});

test("turning spelling off rewrites only remaining spelling questions and keeps retries", () => {
  const words = [
    { id: "centre", word: "centre", meaning: "中心", example: "Meet in the centre.", card: { stability: 6 } },
    { id: "neighbor", word: "neighbor", meaning: "邻居", example: "Our neighbor waved.", card: { stability: 6 } },
    { id: "extra", word: "extra", meaning: "额外", example: "An extra chair." },
  ];
  const choices = words.concat([
    { id: "other1", word: "other", meaning: "其他" },
    { id: "other2", word: "another", meaning: "另一" },
    { id: "other3", word: "spare", meaning: "备用" },
  ]);
  const questions = buildSession(words.slice(0, 2), choices, "uk", { spell: true });
  const retryQuestions = questions.map((question) => ({ ...question, retry: true }));
  const rewritten = applySpellSetting(retryQuestions, false, choices, "uk", 1);
  assert.equal(rewritten[0].mode, "spell");
  assert.notEqual(rewritten[1].mode, "spell");
  assert.equal(rewritten[1].retry, true);
  assert.equal(rewritten[1].example, "Our neighbor waved.");
  assert.equal(applySpellSetting(rewritten, true, choices), rewritten);
});

test("retries a missed word twice using a different question mode", () => {
  const original = {
    id: "word-0", mode: "meaning", word: "word", meaning: "词义", image: "word.webp", answerId: "a",
    options: [
      { id: "a", word: "word", meaning: "词义", text: "词义" },
      { id: "b", word: "other", meaning: "其他", text: "其他" },
      { id: "c", word: "spare", meaning: "备用", text: "备用" },
      { id: "d", word: "extra", meaning: "额外", text: "额外" },
    ],
  };
  const questions = [original, ...Array.from({ length: 5 }, (_, index) => ({ id: `word-${index + 1}`, mode: "meaning", options: [] }))];
  const firstRetry = queueRetry(questions, 0);
  assert.equal(firstRetry.length, 7);
  assert.equal(firstRetry[4].id, "word-0");
  assert.equal(firstRetry[4].retry, true);
  assert.equal(firstRetry[4].mode, "picture");
  assert.equal(firstRetry[4].options[0].text, firstRetry[4].options[0].word);

  const secondRetry = queueRetry(firstRetry, 4);
  assert.equal(secondRetry.length, 8);
  assert.equal(secondRetry[7].id, "word-0");
  assert.equal(secondRetry[7].mode, "meaning");
  assert.equal(secondRetry[7].retry, true);
  assert.equal(queueRetry(secondRetry, 7), secondRetry);
});
