const { AMBIENCE_BASE_URL } = require("../config");
const { loadSettings } = require("./settings");

const CACHE_KEY = "baotuo:sfx-files-v1";
const CUES = ["correct", "wrong", "flip", "page", "complete", "streak", "start", "tap", "key", "twinkle", "fly", "ignite"];
let player;

function readCache() {
  try { return wx.getStorageSync(CACHE_KEY) || {}; } catch (_) { return {}; }
}

function fetchCue(name) {
  return new Promise((resolve, reject) => {
    const cached = readCache()[name];
    if (cached) return resolve(cached);
    if (!CUES.includes(name)) return reject(new Error("Unknown sound cue"));
    const filePath = `${wx.env.USER_DATA_PATH}/baotuo-sfx-${name}.mp3`;
    wx.downloadFile({
      url: `${AMBIENCE_BASE_URL}/${name}.mp3`,
      filePath,
      success(result) {
        if (result.statusCode !== 200 || !result.filePath) {
          reject(new Error(`Cue download failed (${result.statusCode || "network"})`));
          return;
        }
        const cache = readCache();
        cache[name] = result.filePath;
        try { wx.setStorageSync(CACHE_KEY, cache); } catch (error) { console.warn("保存界面音效缓存索引失败", error); }
        resolve(result.filePath);
      },
      fail: reject,
    });
  });
}

function primeCues() {
  let cursor = 0;
  const worker = async () => {
    while (cursor < CUES.length) {
      const name = CUES[cursor++];
      try { await fetchCue(name); } catch (error) { console.warn(`预载界面音效失败：${name}`, error); }
    }
  };
  return Promise.all(Array.from({ length: 3 }, worker));
}

async function playCue(name) {
  if (!loadSettings().sfx) return false;
  try {
    const source = await fetchCue(name);
    if (!player) {
      player = wx.createInnerAudioContext();
      player.obeyMuteSwitch = true;
      player.onError((error) => console.warn("界面音效播放失败", error));
    }
    player.stop();
    player.src = source;
    player.volume = 0.65;
    player.play();
    return true;
  } catch (error) {
    console.warn("播放界面音效失败", error);
    return false;
  }
}

module.exports = { playCue, primeCues };
