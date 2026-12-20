const DEFAULT_GOAL = 10;
const { Rating, review } = require("./srs");

function emptyProgress() {
  return {
    version: 3,
    seenIds: [],
    knownIds: [],
    favoriteIds: [],
    incorrectIds: [],
    reviewAt: {},
    repetitions: {},
    cards: {},
    typing: [],
    speaking: [],
    revlog: [],
    session: null,
    answers: 0,
    correct: 0,
    dailyGoal: DEFAULT_GOAL,
    retention: 0.9,
    startLevel: "all",
    days: {},
  };
}

function cleanIds(value) {
  return Array.isArray(value)
    ? [...new Set(value.filter((id) => typeof id === "string" && id.length > 0))].slice(0, 20000)
    : [];
}

function sanitizeProgress(value) {
  if (!value || ![1, 2, 3].includes(value.version) || !Array.isArray(value.seenIds)) {
    return emptyProgress();
  }
  const days = {};
  if (value.days && typeof value.days === "object" && !Array.isArray(value.days)) {
    for (const [key, day] of Object.entries(value.days)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(day?.answers) && Number.isFinite(day?.correct)) {
        days[key] = {
          answers: Math.max(0, Math.floor(day.answers)),
          correct: Math.max(0, Math.min(Math.floor(day.correct), Math.floor(day.answers))),
          newWords: Number.isFinite(day.newWords) ? Math.max(0, Math.floor(day.newWords)) : 0,
          seconds: Number.isFinite(day.seconds) ? Math.max(0, Math.floor(day.seconds)) : 0,
        };
      }
    }
  }
  const seenIds = cleanIds(value.seenIds);
  const reviewAt = {};
  const repetitions = {};
  const cards = {};
  if (value.reviewAt && typeof value.reviewAt === "object" && !Array.isArray(value.reviewAt)) {
    for (const [id, timestamp] of Object.entries(value.reviewAt)) {
      if (seenIds.includes(id) && Number.isFinite(timestamp) && timestamp >= 0) reviewAt[id] = timestamp;
    }
  }
  if (value.repetitions && typeof value.repetitions === "object" && !Array.isArray(value.repetitions)) {
    for (const [id, count] of Object.entries(value.repetitions)) {
      if (seenIds.includes(id) && Number.isFinite(count) && count >= 0) repetitions[id] = Math.floor(count);
    }
  }
  if (value.cards && typeof value.cards === "object" && !Array.isArray(value.cards)) {
    for (const [id, card] of Object.entries(value.cards)) {
      if (!seenIds.includes(id) || !card || !Number.isFinite(card.due) || !Number.isFinite(card.stability)
        || !Number.isFinite(card.difficulty) || !Number.isFinite(card.reps) || !Number.isFinite(card.lapses)
        || ![0, 1, 2, 3].includes(card.state)) continue;
      cards[id] = {
        due: Math.max(0, card.due), stability: Math.max(0, card.stability),
        difficulty: Math.max(0, Math.min(10, card.difficulty)),
        elapsedDays: Math.max(0, Number(card.elapsedDays) || 0),
        scheduledDays: Math.max(0, Number(card.scheduledDays) || 0),
        learningSteps: Math.max(0, Number(card.learningSteps) || 0),
        reps: Math.max(0, Math.floor(card.reps)), lapses: Math.max(0, Math.floor(card.lapses)),
        state: card.state, lastReview: Math.max(0, Number(card.lastReview) || 0),
      };
    }
  }
  const typing = Array.isArray(value.typing)
    ? value.typing.filter((round) => round && ["word", "sentence", "dictation"].includes(round.mode)
      && Number.isFinite(round.at) && Number.isFinite(round.items)
      && Number.isFinite(round.wpm) && Number.isFinite(round.accuracy))
      .slice(-500).map((round) => ({
        at: round.at,
        mode: round.mode,
        items: Math.max(0, Math.floor(round.items)),
        wpm: Math.max(0, Math.round(round.wpm)),
        accuracy: Math.max(0, Math.min(100, Math.round(round.accuracy))),
      }))
    : [];
  const speaking = Array.isArray(value.speaking)
    ? value.speaking.filter((round) => round && Number.isFinite(round.at)
      && Number.isFinite(round.items) && Number.isFinite(round.seconds))
      .slice(-500).map((round) => ({
        at: round.at,
        items: Math.max(0, Math.floor(round.items)),
        seconds: Math.max(0, Math.floor(round.seconds)),
      }))
    : [];
  const revlog = Array.isArray(value.revlog)
    ? value.revlog.filter((entry) => entry && typeof entry.id === "string" && [1, 2, 3, 4].includes(entry.g) && Number.isFinite(entry.at) && entry.at >= 0)
      .slice(-5000).map((entry) => ({ id: entry.id, g: entry.g, at: entry.at }))
    : [];
  let session = null;
  if (value.session && typeof value.session === "object" && Array.isArray(value.session.questions)) {
    const questions = value.session.questions.filter((question) => question && typeof question.id === "string"
      && typeof question.word === "string" && Array.isArray(question.options));
    if (questions.length && questions.length <= 60) {
      session = {
        mode: ["new", "review", "due"].includes(value.session.mode) ? value.session.mode : "new",
        targetId: typeof value.session.targetId === "string" ? value.session.targetId : "",
        questions,
        index: Math.max(0, Math.min(questions.length, Math.floor(Number(value.session.index) || 0))),
        completed: Math.max(0, Math.floor(Number(value.session.completed) || 0)),
        sessionCorrect: Math.max(0, Math.floor(Number(value.session.sessionCorrect) || 0)),
        answered: value.session.answered === true,
        selectedId: typeof value.session.selectedId === "string" ? value.session.selectedId : "",
        correct: value.session.correct === true,
      };
    }
  }
  return {
    version: 3,
    seenIds,
    knownIds: cleanIds(value.knownIds),
    favoriteIds: cleanIds(value.favoriteIds),
    incorrectIds: cleanIds(value.incorrectIds).filter((id) => seenIds.includes(id)),
    reviewAt,
    repetitions,
    cards,
    typing,
    speaking,
    revlog,
    session,
    answers: Number.isFinite(value.answers) && value.answers >= 0 ? Math.floor(value.answers) : 0,
    correct: Number.isFinite(value.correct) && value.correct >= 0 ? Math.floor(value.correct) : 0,
    dailyGoal: Number.isFinite(value.dailyGoal)
      ? Math.max(5, Math.min(30, Math.round(value.dailyGoal / 5) * 5))
      : DEFAULT_GOAL,
    retention: Number.isFinite(value.retention) ? Math.max(0.7, Math.min(0.97, value.retention)) : 0.9,
    startLevel: ["all", "A1", "A2", "B1", "B2", "C1", "C2"].includes(value.startLevel) ? value.startLevel : "all",
    days,
  };
}

function todayKey(date) {
  const d = date || new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function applyAnswer(progress, wordId, correct, date, grade, elapsedMs = 0) {
  const clean = sanitizeProgress(progress);
  const key = todayKey(date);
  const today = clean.days[key] || { answers: 0, correct: 0, newWords: 0, seconds: 0 };
  const isNewWord = !clean.seenIds.includes(wordId);
  const seconds = Number.isFinite(elapsedMs) && elapsedMs > 0 ? Math.max(1, Math.min(300, Math.round(elapsedMs / 1000))) : 0;
  const incorrectIds = correct
    ? clean.incorrectIds.filter((id) => id !== wordId)
    : clean.incorrectIds.includes(wordId) ? clean.incorrectIds : [...clean.incorrectIds, wordId];
  const oldRepetitions = clean.repetitions[wordId] || 0;
  const answeredAt = (date || new Date()).getTime();
  const repetitions = { ...clean.repetitions, [wordId]: correct ? oldRepetitions + 1 : 0 };
  const card = review(clean.cards[wordId], grade || (correct ? Rating.Good : Rating.Again), answeredAt, clean.retention);
  const reviewAt = {
    ...clean.reviewAt,
    [wordId]: card.due,
  };
  return {
    ...clean,
    seenIds: clean.seenIds.includes(wordId) ? clean.seenIds : [...clean.seenIds, wordId],
    incorrectIds,
    repetitions,
    cards: { ...clean.cards, [wordId]: card },
    revlog: [...clean.revlog, { id: wordId, g: grade || (correct ? Rating.Good : Rating.Again), at: answeredAt }].slice(-5000),
    reviewAt,
    answers: clean.answers + 1,
    correct: clean.correct + (correct ? 1 : 0),
    days: {
      ...clean.days,
      [key]: {
        answers: today.answers + 1,
        correct: today.correct + (correct ? 1 : 0),
        newWords: today.newWords + (isNewWord ? 1 : 0),
        seconds: today.seconds + seconds,
      },
    },
  };
}

function toggleFavorite(progress, wordId) {
  const clean = sanitizeProgress(progress);
  const isFavorite = clean.favoriteIds.includes(wordId);
  return {
    ...clean,
    favoriteIds: isFavorite
      ? clean.favoriteIds.filter((id) => id !== wordId)
      : [...clean.favoriteIds, wordId],
  };
}

function toggleKnown(progress, wordId) {
  const clean = sanitizeProgress(progress);
  const knownIds = clean.knownIds.includes(wordId)
    ? clean.knownIds.filter((id) => id !== wordId)
    : [...clean.knownIds, wordId];
  return { ...clean, knownIds, incorrectIds: knownIds.includes(wordId) ? clean.incorrectIds.filter((id) => id !== wordId) : clean.incorrectIds };
}

function setDailyGoal(progress, goal) {
  const clean = sanitizeProgress(progress);
  const numericGoal = Number(goal);
  const normalizedGoal = Number.isFinite(numericGoal)
    ? Math.round(numericGoal / 5) * 5
    : DEFAULT_GOAL;
  return {
    ...clean,
    dailyGoal: Math.max(5, Math.min(30, normalizedGoal)),
  };
}

function setRetention(progress, retention) {
  const clean = sanitizeProgress(progress);
  const value = Number(retention);
  return { ...clean, retention: Number.isFinite(value) ? Math.max(0.7, Math.min(0.97, value)) : 0.9 };
}

function setStudyLevel(progress, level) {
  const clean = sanitizeProgress(progress);
  const supported = ["all", "A1", "A2", "B1", "B2", "C1", "C2"];
  return { ...clean, startLevel: supported.includes(level) ? level : "all" };
}

function getCurrentStreak(progress, date) {
  const clean = sanitizeProgress(progress);
  const cursor = new Date(date || new Date());
  cursor.setHours(0, 0, 0, 0);
  if (!clean.days[todayKey(cursor)]?.answers) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (clean.days[todayKey(cursor)]?.answers) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function getTodayAnswers(progress, date) {
  const clean = sanitizeProgress(progress);
  return clean.days[todayKey(date)]?.answers || 0;
}

function getTodayNewWords(progress, date) {
  const clean = sanitizeProgress(progress);
  return clean.days[todayKey(date)]?.newWords || 0;
}

function getActivityCalendar(progress, date) {
  const clean = sanitizeProgress(progress);
  const today = new Date(date || new Date());
  today.setHours(0, 0, 0, 0);
  const todayString = todayKey(today);
  const start = new Date(today);
  start.setDate(start.getDate() - 90);
  const leading = start.getDay();
  const trailing = 6 - today.getDay();
  const slots = leading + 91 + trailing;
  const weeks = [];
  let activeDays = 0;
  let totalAnswers = 0;
  let longestStreak = 0;
  let currentStreak = 0;
  for (let weekIndex = 0; weekIndex < slots / 7; weekIndex += 1) {
    const week = [];
    for (let dayIndex = 0; dayIndex < 7; dayIndex += 1) {
      const slot = weekIndex * 7 + dayIndex;
      const dayOffset = slot - leading;
      if (dayOffset < 0 || dayOffset >= 91) { week.push(null); continue; }
      const current = new Date(start);
      current.setDate(start.getDate() + dayOffset);
      const key = todayKey(current);
      const answers = clean.days[key]?.answers || 0;
      week.push({ key, answers, newWords: clean.days[key]?.newWords || 0, seconds: clean.days[key]?.seconds || 0, today: key === todayString, level: answers <= 0 ? 0 : answers < 10 ? 1 : answers < 25 ? 2 : answers < 50 ? 3 : 4 });
      totalAnswers += answers;
      if (answers > 0) { activeDays += 1; currentStreak += 1; longestStreak = Math.max(longestStreak, currentStreak); }
      else currentStreak = 0;
    }
    weeks.push(week);
  }
  return { weeks, activeDays, totalAnswers, longestStreak, today: todayString };
}

function getReviewForecast(progress, date) {
  const clean = sanitizeProgress(progress);
  const base = new Date(date || new Date());
  base.setHours(0, 0, 0, 0);
  const known = new Set(clean.knownIds);
  return Array.from({ length: 7 }, (_, offset) => {
    const start = new Date(base);
    start.setDate(base.getDate() + offset);
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);
    const count = clean.seenIds.filter((id) => {
      if (known.has(id)) return false;
      const due = clean.cards[id]?.due ?? clean.reviewAt[id];
      return Number.isFinite(due) && (offset === 0 ? due <= end.getTime() : due >= start.getTime() && due <= end.getTime());
    }).length;
    return { key: todayKey(start), count, label: offset === 0 ? "今天" : offset === 1 ? "明天" : `+${offset}` };
  });
}

function getSpeakingStats(progress, date) {
  const rounds = sanitizeProgress(progress).speaking;
  const today = new Date(date || new Date());
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start);
    day.setDate(start.getDate() + index);
    const key = todayKey(day);
    const items = rounds.reduce((sum, round) => sum + (todayKey(new Date(round.at)) === key ? round.items : 0), 0);
    return { key, items };
  });
  return {
    items: rounds.reduce((sum, round) => sum + round.items, 0),
    seconds: rounds.reduce((sum, round) => sum + round.seconds, 0),
    week,
  };
}

function getDueIds(progress, now) {
  const clean = sanitizeProgress(progress);
  const timestamp = now === undefined ? Date.now() : now;
  const known = new Set(clean.knownIds);
  return clean.seenIds.filter((id) => {
    if (known.has(id)) return false;
    const due = clean.cards[id]?.due ?? clean.reviewAt[id];
    return Number.isFinite(due) && due <= timestamp;
  });
}

function addTypingRound(progress, round) {
  const clean = sanitizeProgress(progress);
  if (!round || !["word", "sentence", "dictation"].includes(round.mode)) return clean;
  return {
    ...clean,
    typing: [...clean.typing, {
      at: Number.isFinite(round.at) ? round.at : Date.now(),
      mode: round.mode,
      items: Math.max(0, Math.floor(Number(round.items) || 0)),
      wpm: Math.max(0, Math.round(Number(round.wpm) || 0)),
      accuracy: Math.max(0, Math.min(100, Math.round(Number(round.accuracy) || 0))),
    }].slice(-500),
  };
}

function addSpeakingRound(progress, round) {
  const clean = sanitizeProgress(progress);
  if (!round || !Number.isFinite(round.at) || !Number.isFinite(round.items) || !Number.isFinite(round.seconds)) return clean;
  return {
    ...clean,
    speaking: [...clean.speaking, {
      at: round.at,
      items: Math.max(0, Math.floor(round.items)),
      seconds: Math.max(0, Math.floor(round.seconds)),
    }].slice(-500),
  };
}

function setActiveSession(progress, session) {
  return { ...sanitizeProgress(progress), session: session || null };
}

module.exports = {
  applyAnswer,
  addTypingRound,
  addSpeakingRound,
  emptyProgress,
  getCurrentStreak,
  getDueIds,
  getTodayAnswers,
  getTodayNewWords,
  getActivityCalendar,
  getReviewForecast,
  getSpeakingStats,
  sanitizeProgress,
  setDailyGoal,
  setRetention,
  setStudyLevel,
  setActiveSession,
  todayKey,
  toggleFavorite,
  toggleKnown,
};
