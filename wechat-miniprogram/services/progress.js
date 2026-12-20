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

function datasetName() {
  try { return wx.getStorageSync("baotuo:settings")?.dataset === "private" ? "private" : "open"; } catch (_) { return "open"; }
}

function progressStorageKey(dataset = datasetName()) { return `${STORAGE_KEY}:${dataset}`; }

function loadProgress() {
  try {
    const selected = datasetName();
    const current = wx.getStorageSync(progressStorageKey(selected));
    if (current) return sanitizeProgress(current);
    const oldOpen = selected === "open" ? wx.getStorageSync(STORAGE_KEY) : null;
    if (oldOpen) {
      const migratedCurrent = sanitizeProgress(oldOpen);
      saveProgress(migratedCurrent);
      return migratedCurrent;
    }
    const legacy = selected === "open" ? wx.getStorageSync(LEGACY_STORAGE_KEY) : null;
    const migrated = sanitizeProgress(legacy);
    if (legacy && datasetName() === "open") saveProgress(migrated);
    return migrated;
  } catch (error) {
    console.warn("读取学习进度失败", error);
  }
  return emptyProgress();
}

function saveProgress(progress) {
  try {
    wx.setStorageSync(progressStorageKey(), progress);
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

function switchDataset(dataset) {
  const selected = dataset === "private" ? "private" : "open";
  return selected === datasetName() ? loadProgress() : emptyProgress();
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
  switchDataset,
  todayKey,
  updateDailyGoal,
  updateRetention,
  updateStudyLevel,
};
