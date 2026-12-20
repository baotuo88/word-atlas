const { loadProgress } = require("./services/progress");
const { loadSettings } = require("./services/settings");
const { setAmbience, stopAmbience } = require("./services/ambience");
const { primeCues } = require("./services/sfx");

App({
  globalData: {
    progress: null,
  },

  onLaunch() {
    this.globalData.progress = loadProgress();
    if (loadSettings().sfx) primeCues();
  },

  onShow() {
    if (!this.globalData.progress) this.globalData.progress = loadProgress();
    const settings = loadSettings();
    if (settings.ambience !== "off") setAmbience(settings.ambience, settings.ambienceVolume)
      .catch((error) => console.warn("恢复环境音失败", error));
  },

  onHide() { stopAmbience(); },
});
