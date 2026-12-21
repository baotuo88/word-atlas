function shuffle(items, seed) {
  const out = items.slice();
  let state = (seed >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = Math.floor((state / 0x100000000) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function maskHeadword(sentence, word) {
  if (!sentence || !word) return sentence || "";
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return sentence.replace(new RegExp(`\\b${escaped}\\b`, "i"), "_____ ").trim();
}

function buildSession(words, choices, accent = "uk", settings = {}) {
  return words.map((word, index) => {
    const selectedAudio = accent === "us" ? (word.audioUs || word.audioUk) : (word.audioUk || word.audioUs);
    const mode = settings.spell && word.card && (word.card.stability >= 4 || index % 3 === 0)
      ? "spell"
      : selectedAudio && index % 4 === 3
      ? (accent === "us" ? "listen-us" : "listen")
        : word.image && index % 3 === 1
          ? "picture"
          : "meaning";
    const distractors = choices.filter((candidate) => candidate.id !== word.id && candidate.meaning !== word.meaning);
    const pool = shuffle(distractors, Date.now() + index).slice(0, 3);
    const answerChoice = { id: word.id, meaning: word.meaning, word: word.word };
    const retryChoices = shuffle([answerChoice, ...pool], Date.now() + index * 37).map((item, optionIndex) => ({
      id: item.id,
      word: item.word,
      meaning: item.meaning,
      letter: ["A", "B", "C", "D"][optionIndex],
    }));
    const options = mode === "spell" ? [] : retryChoices.map((item) => ({
      ...item,
      text: mode === "meaning" ? item.meaning : item.word,
    }));
    return {
      id: word.id,
      mode,
      word: word.word,
      meaning: word.meaning,
      ipa: word.ipa,
      cefr: word.cefr,
      image: word.image || "",
      audioUk: word.audioUk || "",
      audioUs: word.audioUs || "",
      card: word.card || null,
      example: mode === "spell" ? maskHeadword(word.example, word.word) : word.example,
      exampleZh: word.exampleZh,
      answerId: word.id,
      options,
      retryChoices,
    };
  });
}

function buildStudySession(reviewWords, newWords, choices, accent = "uk", settings = {}) {
  const questions = buildSession(reviewWords, choices, accent, settings);
  for (let start = 0; start < newWords.length; start += 5) {
    const group = newWords.slice(start, start + 5);
    for (const word of group) {
      questions.push({
        id: word.id,
        mode: "intro",
        word: word.word,
        meaning: word.meaning,
        ipa: word.ipa || "",
        cefr: word.cefr || "",
        image: word.image || "",
        audioUk: word.audioUk || "",
        audioUs: word.audioUs || "",
        example: word.example || "",
        exampleZh: word.exampleZh || "",
        example2: word.example2 || "",
        example2Zh: word.example2Zh || "",
        card: word.card || null,
        options: [],
      });
    }
    questions.push(...shuffle(buildSession(group, choices, accent, settings), Date.now() + start));
  }
  return questions;
}

function queueRetry(questions, index) {
  const question = questions[index];
  if (!question) return questions;
  const retryCount = questions.filter((item) => item.id === question.id && item.retry).length;
  if (retryCount >= 2) return questions;
  const choices = question.retryChoices?.length ? question.retryChoices : question.options;
  const canChangeMode = choices?.length && choices.every((item) => item.word && item.meaning);
  const mode = canChangeMode
    ? question.mode === "meaning"
      ? question.image ? "picture" : "listen"
      : "meaning"
    : question.mode;
  const retry = {
    ...question,
    mode,
    retry: true,
    options: mode === "spell" ? [] : choices.map((item) => ({
      ...item,
      text: mode === "meaning" ? item.meaning || item.text : item.word || item.text,
    })),
  };
  const next = questions.slice();
  next.splice(Math.min(next.length, index + 4), 0, retry);
  return next;
}

function applySpellSetting(questions, enabled, choices, accent = "uk", startIndex = 0) {
  if (enabled) return questions;
  let changed = false;
  const next = questions.map((question, index) => {
    if (index < startIndex || question.mode !== "spell") return question;
    changed = true;
    const example = (question.example || "").replace(/_{3,}\s*/g, `${question.word} `).trim();
    const [replacement] = buildSession([{ ...question, example }], choices, accent, { spell: false });
    return question.retry ? { ...replacement, retry: true } : replacement;
  });
  return changed ? next : questions;
}

module.exports = { applySpellSetting, buildSession, buildStudySession, queueRetry };
