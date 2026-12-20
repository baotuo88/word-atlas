const { AMBIENCE_BASE_URL } = require("../config");
const { loadSettings, updateSettings } = require("./settings");

const CACHE_KEY = "baotuo:ambience-files-v1";
const LABELS = {
  stars: "星空音乐", rain: "雨天图书馆", sea: "清晨海岸", forest: "林间早晨",
  fire: "夜晚壁炉", voyage: "远航船舱", cafe: "安静咖啡馆",
};

let player = null;
let token = 0;
let ducked = false;
let currentVolume = 0.45;

function readCache() {
  try { return wx.getStorageSync(CACHE_KEY) || {}; } catch (_) { return {}; }
}

function setPlayerVolume() {
  if (player) player.volume = Math.max(0, Math.min(1, currentVolume * (ducked ? 0.3 : 1)));
}

function ensurePlayer() {
  if (!player) {
    player = wx.createInnerAudioContext();
    player.loop = true;
    player.obeyMuteSwitch = true;
    player.onError((error) => console.warn("环境音播放失败", error));
  }
  return player;
}

function getLocalFile(id) {
  return new Promise((resolve, reject) => {
    const url = `${AMBIENCE_BASE_URL}/amb-${id}.mp3`;
    const cached = readCache()[id];
    if (cached) {
      resolve(cached);
      return;
    }
    const filePath = `${wx.env.USER_DATA_PATH}/baotuo-ambience-${id}.mp3`;
    wx.downloadFile({
      url,
      filePath,
      success(result) {
        if (result.statusCode !== 200 || !result.filePath) {
          try { wx.getFileSystemManager().unlink({ filePath, fail() {} }); } catch (_) { /* remove partial download */ }
          reject(new Error(`环境音下载失败 (${result.statusCode || "network"})`));
          return;
        }
        const cache = readCache();
        cache[id] = result.filePath;
        try { wx.setStorageSync(CACHE_KEY, cache); } catch (error) {
          console.warn("保存环境音缓存索引失败", error);
        }
        resolve(result.filePath);
      },
      fail(error) {
        try { wx.getFileSystemManager().unlink({ filePath, fail() {} }); } catch (_) { /* remove partial download */ }
        reject(error);
      },
    });
  });
}

async function setAmbience(id, volume) {
  const selected = ["stars", "rain", "sea", "forest", "fire", "voyage", "cafe"].includes(id) ? id : "off";
  const settings = updateSettings({ ambience: selected, ambienceVolume: volume });
  currentVolume = settings.ambienceVolume;
  const mine = ++token;
  if (selected === "off") {
    if (player) {
      try { player.stop(); } catch (_) { /* player may already be stopped */ }
    }
    return { playing: false };
  }
  try {
    const file = await getLocalFile(selected);
    if (mine !== token) return { playing: false, stale: true };
    const audio = ensurePlayer();
    try { audio.stop(); } catch (_) { /* initial state */ }
    audio.src = file;
    setPlayerVolume();
    audio.play();
    return { playing: true, label: LABELS[selected] };
  } catch (error) {
    if (mine === token) updateSettings({ ambience: "off" });
    throw error;
  }
}

function setVolume(volume) {
  currentVolume = Math.max(0, Math.min(1, Number(volume) || 0));
  updateSettings({ ambienceVolume: currentVolume });
  setPlayerVolume();
}

function duckAmbience(duck) {
  ducked = Boolean(duck);
  setPlayerVolume();
}

function stopAmbience() {
  token += 1;
  if (player) {
    try { player.stop(); } catch (_) { /* player may already be stopped */ }
  }
}

module.exports = { duckAmbience, setAmbience, setVolume, stopAmbience };
