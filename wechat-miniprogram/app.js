const { loadProgress } = require("./services/progress");
const { loadSettings } = require("./services/settings");
const { setAmbience, stopAmbience } = require("./services/ambience");
const { primeCues } = require("./services/sfx");
const { applyTheme } = require("./services/theme");

App({
  globalData: {
    progress: null,
  },

  onLaunch(options = {}) {
    this.globalData.skipSplash = Boolean(options.path && options.path !== "pages/today/index");
    this.globalData.progress = loadProgress();
    applyTheme();
    if (loadSettings().sfx) primeCues();
  },

  onShow() {
    if (!this.globalData.progress) this.globalData.progress = loadProgress();
    const settings = loadSettings();
    applyTheme(settings.theme);
    if (settings.ambience !== "off") setAmbience(settings.ambience, settings.ambienceVolume)
      .catch((error) => console.warn("恢复环境音失败", error));
  },

  onThemeChange() {
    const theme = loadSettings().theme;
    const themeClass = applyTheme(theme);
    try {
      for (const page of getCurrentPages()) {
        if (page.data && Object.prototype.hasOwnProperty.call(page.data, "themeClass")) {
          page.setData({ themeClass });
        }
      }
    } catch (_) { /* theme colors still update when page inspection is unavailable */ }
  },

  onHide() { stopAmbience(); },
});
