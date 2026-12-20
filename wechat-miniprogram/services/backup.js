const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

function object(value) {
  return value && typeof value === "object" && !Array.isArray(value);
}

function webLevel(value) {
  return Number.isInteger(value) && value >= 1 && value <= LEVELS.length ? LEVELS[value - 1] : "all";
}

function miniLevel(value) {
  const index = LEVELS.indexOf(value);
  return index < 0 ? 0 : index + 1;
}

function makeWebBackup(progress, settings, exportedAt = new Date().toISOString()) {
  const dataset = settings.dataset === "private" ? "private" : "open";
  const cards = {};
  for (const [id, card] of Object.entries(progress.cards || {})) {
    cards[id] = {
      due: card.due,
      s: card.stability,
      d: card.difficulty,
      el: card.elapsedDays,
      sd: card.scheduledDays,
      ls: card.learningSteps,
      reps: card.reps,
      lapses: card.lapses,
      st: card.state,
      last: card.lastReview || undefined,
      seen: 0,
    };
  }
  const days = {};
  for (const [key, day] of Object.entries(progress.days || {})) {
    days[key] = { n: day.newWords || 0, r: day.answers || 0, c: day.correct || 0, t: day.seconds || 0 };
  }
  return {
    app: "word-atlas",
    version: 2,
    exported: exportedAt,
    progress: {
      version: 2,
      datasetId: `word-atlas-${dataset}`,
      cards,
      bookmarks: [...(progress.favoriteIds || [])],
      known: [...(progress.knownIds || [])],
      days,
      typing: [...(progress.typing || [])],
      revlog: [...(progress.revlog || [])],
      session: null,
      mistakes: [...(progress.incorrectIds || [])],
    },
    settings: {
      accent: settings.accent === "us" ? "us" : "uk",
      autoplay: settings.autoplay !== false,
      dailyNew: Number.isFinite(settings.dailyNew) ? settings.dailyNew : 10,
      retention: Number.isFinite(progress.retention) ? progress.retention : 0.9,
      theme: settings.theme === "light" ? "light" : "dark",
      sfx: settings.sfx !== false,
      spell: Boolean(settings.spell),
      startLevel: miniLevel(progress.startLevel),
      onboarded: settings.onboarded !== false,
      dataset,
      ambience: settings.ambience || "off",
      ambienceVolume: Number.isFinite(settings.ambienceVolume) ? settings.ambienceVolume : 0.45,
      splash: settings.splash !== false,
    },
    privateCatalog: settings.dataset === "private" && settings.privateCatalog ? settings.privateCatalog : undefined,
  };
}

function fromWebBackup(backup) {
  const source = backup?.progress;
  if (backup?.app !== "word-atlas" || backup.version !== 2 || !object(source) || source.version !== 2) {
    throw new Error("备份格式或版本不受支持");
  }
  if (!/^word-atlas-(open|private)$/.test(source.datasetId)) throw new Error("该备份使用了其他词库");

  const sourceCards = object(source.cards) ? source.cards : {};
  const cards = {};
  for (const [id, card] of Object.entries(sourceCards)) {
    if (!object(card) || !Number.isFinite(card.due) || !Number.isFinite(card.s) || !Number.isFinite(card.d)
      || !Number.isFinite(card.reps) || !Number.isFinite(card.lapses) || ![0, 1, 2, 3].includes(card.st)) continue;
    cards[id] = {
      due: card.due,
      stability: card.s,
      difficulty: card.d,
      elapsedDays: Number(card.el) || 0,
      scheduledDays: Number(card.sd) || 0,
      learningSteps: Number(card.ls) || 0,
      reps: card.reps,
      lapses: card.lapses,
      state: card.st,
      lastReview: Number(card.last) || 0,
    };
  }
  const knownIds = Array.isArray(source.known) ? source.known.filter((id) => typeof id === "string") : [];
  const favoriteIds = Array.isArray(source.bookmarks) ? source.bookmarks.filter((id) => typeof id === "string") : [];
  const incorrectIds = Array.isArray(source.mistakes) ? source.mistakes.filter((id) => typeof id === "string") : [];
  const days = {};
  for (const [key, day] of Object.entries(object(source.days) ? source.days : {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !object(day)) continue;
    days[key] = {
      answers: Math.max(0, Number(day.r) || 0),
      correct: Math.max(0, Number(day.c) || 0),
      newWords: Math.max(0, Number(day.n) || 0),
      seconds: Math.max(0, Number(day.t) || 0),
    };
  }
  const seenIds = [...new Set([...Object.keys(cards), ...knownIds, ...favoriteIds, ...incorrectIds])];
  const reviewAt = Object.fromEntries(Object.entries(cards).map(([id, card]) => [id, card.due]));
  const repetitions = Object.fromEntries(Object.entries(cards).map(([id, card]) => [id, card.reps]));
  const settings = object(backup.settings) ? backup.settings : {};
  return {
    progress: {
      version: 3,
      seenIds,
      knownIds,
      favoriteIds,
      incorrectIds,
      reviewAt,
      repetitions,
      cards,
      typing: Array.isArray(source.typing) ? source.typing : [],
      speaking: [],
      revlog: Array.isArray(source.revlog) ? source.revlog : [],
      session: null,
      answers: Object.values(days).reduce((sum, day) => sum + day.answers, 0),
      correct: Object.values(days).reduce((sum, day) => sum + day.correct, 0),
      dailyGoal: 10,
      retention: Number.isFinite(settings.retention) ? settings.retention : 0.9,
      startLevel: webLevel(settings.startLevel),
      days,
    },
    settings: {
      accent: settings.accent === "us" ? "us" : "uk",
      autoplay: settings.autoplay !== false,
      sfx: settings.sfx !== false,
      splash: settings.splash !== false,
      spell: Boolean(settings.spell),
      dataset: source.datasetId === "word-atlas-private" ? "private" : "open",
      theme: settings.theme === "light" ? "light" : "dark",
      ambience: settings.ambience || "off",
      ambienceVolume: Number.isFinite(settings.ambienceVolume) ? settings.ambienceVolume : 0.45,
      dailyNew: Number.isFinite(settings.dailyNew) ? settings.dailyNew : 10,
      onboarded: true,
    },
    privateCatalog: object(backup.privateCatalog) && Array.isArray(backup.privateCatalog.words) ? backup.privateCatalog : null,
  };
}

function readBackup(backup) {
  if (backup?.app === "word-atlas") return fromWebBackup(backup);
  if (backup?.app === "baotuo-open-english" && backup.version === 1 && [2, 3].includes(backup.progress?.version)) {
    return { progress: backup.progress, settings: null };
  }
  throw new Error("备份格式或版本不受支持");
}

module.exports = { fromWebBackup, makeWebBackup, readBackup };
