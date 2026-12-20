const { todayKey } = require("../core/progress");
const { loadSettings } = require("./settings");

const STORAGE_KEY = "baotuo:splash-date";
let seenDate = "";

function shouldShowSplash(skip = false, now = new Date()) {
  if (skip || !loadSettings().splash) return false;
  const today = todayKey(now);
  if (seenDate === today) return false;
  try { return wx.getStorageSync(STORAGE_KEY) !== today; } catch (_) { return true; }
}

function markSplashSeen(now = new Date()) {
  seenDate = todayKey(now);
  try { wx.setStorageSync(STORAGE_KEY, seenDate); } catch (_) { /* keep this launch usable without storage */ }
}

module.exports = { markSplashSeen, shouldShowSplash };
