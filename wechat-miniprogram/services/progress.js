const {
  applyAnswer,
  addTypingRound,
  addSpeakingRound,
  emptyProgress,
  sanitizeProgress,
  setActiveSession,
  setDailyGoal,
  setRetention,
  setStudyLevel,
  todayKey,
  toggleFavorite,
  toggleKnown,
} = require("../core/progress");

const STORAGE_KEY = "word-atlas:wechat:progress:v2";
const LEGACY_STORAGE_KEY = "word-atlas:wechat:progress:v1";

function loadProgress() {
  try {
    const current = wx.getStorageSync(STORAGE_KEY);
    if (current) return sanitizeProgress(current);
    const legacy = wx.getStorageSync(LEGACY_STORAGE_KEY);
    const migrated = sanitizeProgress(legacy);
    if (legacy) saveProgress(migrated);
    return migrated;
  } catch (error) {
    console.warn("读取学习进度失败", error);
  }
  return emptyProgress();
}

function saveProgress(progress) {
  try {
    wx.setStorageSync(STORAGE_KEY, progress);
  } catch (error) {
    console.warn("保存学习进度失败", error);
    wx.showToast({ title: "进度保存失败", icon: "none" });
  }
}

function recordAnswer(progress, wordId, correct, date, grade, elapsedMs) {
  const next = applyAnswer(progress, wordId, correct, date, grade, elapsedMs);
  saveProgress(next);
  return next;
}

function favoriteWord(progress, wordId) {
  const next = toggleFavorite(progress, wordId);
  saveProgress(next);
  return next;
}

function markWordKnown(progress, wordId) {
  const next = toggleKnown(progress, wordId);
  saveProgress(next);
  return next;
}

function updateDailyGoal(progress, goal) {
  const next = setDailyGoal(progress, goal);
  saveProgress(next);
  return next;
}

function updateStudyLevel(progress, level) {
  const next = setStudyLevel(progress, level);
  saveProgress(next);
  return next;
}

function updateRetention(progress, retention) {
  const next = setRetention(progress, retention);
  saveProgress(next);
  return next;
}

function recordTyping(progress, round) {
  const next = addTypingRound(progress, round);
  saveProgress(next);
  return next;
}

function recordSpeaking(progress, round) {
  const next = addSpeakingRound(progress, round);
  saveProgress(next);
  return next;
}

function saveActiveSession(progress, session) {
  const next = setActiveSession(progress, session);
  saveProgress(next);
  return next;
}

function clearProgress() {
  const empty = emptyProgress();
  saveProgress(empty);
  return empty;
}

module.exports = {
  clearProgress,
  favoriteWord,
  markWordKnown,
  loadProgress,
  recordTyping,
  recordSpeaking,
  saveActiveSession,
  recordAnswer,
  saveProgress,
  todayKey,
  updateDailyGoal,
  updateRetention,
  updateStudyLevel,
};
