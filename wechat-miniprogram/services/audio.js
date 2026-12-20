let player;
const { resolveAudioSource } = require("./media");
const { duckAmbience } = require("./ambience");

function playAudio(source) {
  if (!source) {
    wx.showToast({ title: "当前演示词库没有音频", icon: "none" });
    return false;
  }
  try {
    if (!player) {
      player = wx.createInnerAudioContext();
      player.obeyMuteSwitch = true;
      player.onError((error) => console.warn("单词音频播放失败", error));
      player.onEnded(() => duckAmbience(false));
      player.onStop(() => duckAmbience(false));
      player.onError(() => duckAmbience(false));
    }
    player.stop();
    player.src = resolveAudioSource(source);
    duckAmbience(true);
    player.play();
    return true;
  } catch (error) {
    duckAmbience(false);
    console.warn("创建音频播放器失败", error);
    wx.showToast({ title: "暂时无法播放音频", icon: "none" });
    return false;
  }
}

function stopAudio() {
  if (player) player.stop();
}

module.exports = { playAudio, stopAudio };
