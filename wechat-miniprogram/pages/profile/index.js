const { getCurrentStreak, getSpeakingStats, getTodayAnswers, getActivityCalendar, getReviewForecast, todayKey } = require("../../core/progress");
const { clearProgress, loadProgress, saveProgress, switchDataset, updateDailyGoal, updateStudyLevel, updateRetention } = require("../../services/progress");
const { sanitizeProgress } = require("../../core/progress");
const { buildAnkiCsv } = require("../../core/anki");
const { loadVocabulary, loadWordEntries } = require("../../services/atlas");
const { downloadOfflineAtlas } = require("../../services/atlas");
const { loadSettings, updateSettings } = require("../../services/settings");
const { clearOfflineAudioPack, clearOfflineMediaPack, listOfflineAudioPacks, listOfflineMediaPacks, startOfflineAudioPack, startOfflineMediaPack } = require("../../services/media");
const { setAmbience, setVolume } = require("../../services/ambience");
const { playCue, primeCues } = require("../../services/sfx");
const { makeWebBackup, readBackup } = require("../../services/backup");
const { applyTheme } = require("../../services/theme");
const { clearPrivateCatalog, loadPrivateCatalog, savePrivateCatalog } = require("../../services/private-atlas");
const OFFLINE_ATLAS_KEY = "baotuo:offline-atlas-complete";
const AMBIENCE_OPTIONS = [
  { id: "off", label: "安静", icon: "◌" }, { id: "stars", label: "星空音乐", icon: "✦" },
  { id: "rain", label: "雨天图书馆", icon: "☂" }, { id: "sea", label: "清晨海岸", icon: "≈" },
  { id: "forest", label: "林间早晨", icon: "♧" }, { id: "fire", label: "夜晚壁炉", icon: "♨" },
  { id: "voyage", label: "远航船舱", icon: "⌁" }, { id: "cafe", label: "安静咖啡馆", icon: "☕" },
];
const STUDY_LEVELS = [
  { value: "all", label: "全部级别" },
  { value: "A1", label: "A1 入门" },
  { value: "A2", label: "A2 基础" },
  { value: "B1", label: "B1 进阶" },
  { value: "B2", label: "B2 中高级" },
  { value: "C1", label: "C1 高级" },
  { value: "C2", label: "C2 熟练" },
];
const DAILY_NEW_PRESETS = [5, 10, 15, 20, 30, 50];

function recentWeek(progress) {
  const today = new Date();
  const start = new Date(today);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - 6);
  const labels = ["日", "一", "二", "三", "四", "五", "六"];
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(start);
    date.setDate(start.getDate() + index);
    const key = todayKey(date);
    const count = progress.days[key]?.answers || 0;
    return {
      key,
      label: labels[date.getDay()],
      count,
      height: count ? Math.max(12, Math.min(100, Math.round((count / Math.max(progress.dailyGoal, 1)) * 100))) : 5,
      today: index === 6,
    };
  });
}

Page({
  data: {
    learned: 0,
    answers: 0,
    accuracy: 0,
    streak: 0,
    wrongCount: 0,
    favoriteCount: 0,
    masteredCount: 0,
    totalStudyMinutes: 0,
    dailyGoal: 10,
    dailyNewPresets: DAILY_NEW_PRESETS,
    dailyNewInput: "10",
    retentionPercent: 90,
    todayAnswers: 0,
    week: [],
    speakingWeek: [],
    speakingItems: 0,
    speakingDuration: "0 分钟",
    studyLevels: STUDY_LEVELS,
    studyLevelIndex: 0,
    offlineDownloading: false,
    offlinePercent: 0,
    offlineCachedWords: 0,
    accent: "uk",
    autoplay: true,
    sfx: true,
    splash: true,
    dataset: "open",
    privateCatalogName: "",
    privateWordCount: 0,
    privateLabel: "",
    audioPacks: [],
    audioPackIndex: 0,
    audioDownloading: false,
    audioPercent: 0,
    audioPackLevel: "",
    mediaPacks: [],
    mediaPackIndex: 0,
    mediaDownloading: false,
    mediaPercent: 0,
    ambienceOptions: AMBIENCE_OPTIONS,
  },

  onShow() { applyTheme(); this.refresh(); this.refreshAudioPacks(); this.refreshMediaPacks(); },

  onHide() {
    if (this.audioDownload) this.audioDownload.cancel();
    if (this.mediaDownload) this.mediaDownload.cancel();
  },

  refresh() {
    this.progress = loadProgress();
    const progress = this.progress;
    const settings = loadSettings();
    const speaking = getSpeakingStats(progress);
    const activity = getActivityCalendar(progress);
    const reviewForecast = getReviewForecast(progress);
    const maxSpeakingItems = Math.max(1, ...speaking.week.map((day) => day.items));
    this.setData({
      learned: progress.seenIds.length,
      answers: progress.answers,
      accuracy: progress.answers ? Math.round((progress.correct / progress.answers) * 100) : 0,
      streak: getCurrentStreak(progress),
      wrongCount: progress.incorrectIds.length,
      favoriteCount: progress.favoriteIds.length,
      masteredCount: Object.values(progress.cards).filter((card) => card.state === 2 && card.stability >= 21).length,
      totalStudyMinutes: Math.round(Object.values(progress.days).reduce((total, day) => total + day.seconds, 0) / 60),
      dailyGoal: progress.dailyGoal,
      dailyNewInput: String(settings.dailyNew),
      retentionPercent: Math.round(progress.retention * 100),
      todayAnswers: getTodayAnswers(progress),
      week: recentWeek(progress),
      speakingItems: speaking.items,
      activityWeeks: activity.weeks,
      activityDays: activity.activeDays,
      activityAnswers: activity.totalAnswers,
      activityLongestStreak: activity.longestStreak,
      activityToday: activity.today,
      activitySelected: null,
      reviewForecast,
      forecastMax: Math.max(1, ...reviewForecast.map((day) => day.count)),
      speakingDuration: speaking.seconds >= 3600
        ? `${Math.floor(speaking.seconds / 3600)} 小时 ${Math.floor((speaking.seconds % 3600) / 60)} 分钟`
        : speaking.seconds > 0 && speaking.seconds < 60
          ? "不足 1 分钟"
          : `${Math.floor(speaking.seconds / 60)} 分钟`,
      speakingWeek: speaking.week.map((day, index) => ({
        ...day,
        label: ["日", "一", "二", "三", "四", "五", "六"][new Date(`${day.key}T12:00:00`).getDay()],
        height: day.items ? Math.max(12, Math.round((day.items / maxSpeakingItems) * 100)) : 5,
        today: index === 6,
      })),
      studyLevelIndex: Math.max(0, STUDY_LEVELS.findIndex((item) => item.value === progress.startLevel)),
      offlineCachedWords: Number(wx.getStorageSync(OFFLINE_ATLAS_KEY) || 0),
      ...settings,
      privateCatalogName: loadPrivateCatalog()?.name || "",
      privateWordCount: loadPrivateCatalog()?.words?.length || 0,
      privateLabel: (() => {
        const catalog = loadPrivateCatalog();
        return catalog ? ` · ${catalog.name}` : "";
      })(),
      themeClass: applyTheme(settings.theme),
      dailyNewIndex: Math.max(0, DAILY_NEW_VALUES.indexOf(settings.dailyNew)),
      ambienceVolumePercent: Math.round(settings.ambienceVolume * 100),
    });
  },

  changeAccent(event) {
    const settings = updateSettings({ accent: event.currentTarget.dataset.accent });
    this.setData({ accent: settings.accent });
    playCue("tap");
    this.refreshAudioPacks();
    wx.showToast({ title: settings.accent === "uk" ? "已设为英式发音" : "已设为美式发音", icon: "none" });
  },

  changePreference(event) {
    const key = event.currentTarget.dataset.key;
    if (!["autoplay", "sfx", "spell", "splash"].includes(key)) return;
    const settings = updateSettings({ [key]: Boolean(event.detail.value) });
    this.setData({ [key]: settings[key] });
    if (key !== "sfx" || settings.sfx) playCue("tap");
    if (key === "sfx" && settings.sfx) primeCues();
  },

  importPrivateVocabulary() {
    wx.getClipboardData({
      success: ({ data }) => {
        let input;
        try { input = JSON.parse(data); } catch (_) {
          wx.showToast({ title: "请先复制有效的词库 JSON", icon: "none" });
          return;
        }
        let catalog;
        try { catalog = savePrivateCatalog(input); } catch (error) {
          wx.showToast({ title: error.message || "词库格式不正确", icon: "none" });
          return;
        }
        updateSettings({ dataset: "private" });
        const progress = switchDataset("private");
        getApp().globalData.progress = progress;
        this.refresh();
        wx.showToast({ title: `已导入 ${catalog.words.length} 个私人词条`, icon: "success" });
      },
      fail: () => wx.showToast({ title: "读取剪贴板失败", icon: "none" }),
    });
  },

  useOpenVocabulary() {
    updateSettings({ dataset: "open" });
    const progress = switchDataset("open");
    getApp().globalData.progress = progress;
    this.refresh();
    wx.showToast({ title: "已切换开放词库", icon: "success" });
  },

  usePrivateVocabulary() {
    if (!loadPrivateCatalog()) {
      wx.showToast({ title: "请先导入私人词库", icon: "none" });
      return;
    }
    updateSettings({ dataset: "private" });
    const progress = switchDataset("private");
    getApp().globalData.progress = progress;
    this.refresh();
    wx.showToast({ title: "已切换私人词库", icon: "success" });
  },

  removePrivateVocabulary() {
    wx.showModal({
      title: "删除私人词库？",
      content: "私人词库和它对应的本机学习进度会从设备移除。开放词库进度不会受影响。",
      confirmText: "删除",
      confirmColor: "#c96d60",
      success: (result) => {
        if (!result.confirm) return;
        clearPrivateCatalog();
        updateSettings({ dataset: "open" });
        const progress = switchDataset("open");
        getApp().globalData.progress = progress;
        this.refresh();
        try { wx.removeStorageSync("word-atlas:wechat:progress:v2:private"); } catch (_) { /* optional */ }
        wx.showToast({ title: "私人词库已删除", icon: "success" });
      },
    });
  },

  changeTheme(event) {
    const settings = updateSettings({ theme: event.currentTarget.dataset.theme });
    const themeClass = applyTheme(settings.theme);
    this.setData({ theme: settings.theme, themeClass });
    playCue("tap");
    const labels = { system: "跟随系统", light: "浅色主题", dark: "深色主题" };
    wx.showToast({ title: `已切换${labels[settings.theme] || labels.dark}`, icon: "none" });
  },

  async chooseAmbience(event) {
    const id = event.currentTarget.dataset.id;
    const selected = this.data.ambience === id && id !== "off" ? "off" : id;
    if (selected !== "off") wx.showLoading({ title: "正在加载音景" });
    try {
      await setAmbience(selected, this.data.ambienceVolume);
      this.setData({ ambience: selected });
    } catch (error) {
      console.warn("启动环境音失败", error);
      this.setData({ ambience: "off" });
      wx.showToast({ title: "环境音加载失败，请检查网络和下载域名", icon: "none" });
    } finally {
      if (selected !== "off") wx.hideLoading();
    }
  },

  changeAmbienceVolume(event) {
    const ambienceVolumePercent = Number(event.detail.value);
    const ambienceVolume = ambienceVolumePercent / 100;
    setVolume(ambienceVolume);
    this.setData({ ambienceVolume, ambienceVolumePercent });
  },

  async refreshAudioPacks() {
    try {
      const packs = await listOfflineAudioPacks(loadSettings().accent);
      const level = this.data.audioPackLevel || this.progress?.startLevel || "A1";
      const index = Math.max(0, packs.findIndex((pack) => pack.level === level));
      this.setData({ audioPacks: packs, audioPackIndex: index });
    } catch (error) {
      console.warn("读取分级离线音频信息失败", error);
    }
  },

  async refreshMediaPacks() {
    try {
      const packs = await listOfflineMediaPacks();
      const level = this.data.mediaPackLevel || this.progress?.startLevel || "A1";
      this.setData({ mediaPacks: packs, mediaPackIndex: Math.max(0, packs.findIndex((pack) => pack.level === level)) });
    } catch (error) { console.warn("读取离线媒体信息失败", error); }
  },

  chooseMediaPack(event) {
    const index = Number(event.detail.value);
    this.setData({ mediaPackIndex: index, mediaPackLevel: this.data.mediaPacks[index]?.level || "" });
  },

  async downloadMediaPack() {
    if (this.data.mediaDownloading) { this.mediaDownload?.cancel(); return; }
    const pack = this.data.mediaPacks[this.data.mediaPackIndex];
    if (!pack || !pack.count) { wx.showToast({ title: "该级别没有可用的图片或例句音频", icon: "none" }); return; }
    if (pack.cached === pack.count) {
      wx.showModal({
        title: "删除离线媒体？", content: `将移除 ${pack.level} 的插图和例句音频。`,
        confirmText: "删除媒体", confirmColor: "#c96d60",
        success: async ({ confirm }) => {
          if (!confirm) return;
          try { const removed = await clearOfflineMediaPack(pack.level); await this.refreshMediaPacks(); wx.showToast({ title: `已删除 ${removed} 个媒体文件`, icon: "success" }); }
          catch (error) { console.warn("删除离线媒体失败", error); wx.showToast({ title: "删除失败，请稍后重试", icon: "none" }); }
        },
      });
      return;
    }
    this.setData({ mediaDownloading: true, mediaPackLevel: pack.level, mediaPercent: 0 });
    try {
      this.mediaDownload = startOfflineMediaPack(pack.level, ({ percent }) => this.setData({ mediaPercent: percent }));
      const result = await this.mediaDownload.promise;
      wx.showToast({ title: result.cancelled ? `已取消，完成 ${result.succeeded} 个` : result.failed ? `已缓存 ${result.succeeded}/${result.total} 个` : `${pack.level} 离线媒体已就绪`, icon: result.failed ? "none" : "success" });
      await this.refreshMediaPacks();
    } catch (error) { console.warn("下载离线媒体失败", error); wx.showToast({ title: "离线媒体下载失败，请检查网络和域名配置", icon: "none" }); }
    finally { this.mediaDownload = null; this.setData({ mediaDownloading: false, mediaPercent: 0 }); }
  },

  chooseAudioPack(event) {
    const index = Number(event.detail.value);
    this.setData({ audioPackIndex: index, audioPackLevel: this.data.audioPacks[index]?.level || "" });
  },

  async downloadAudioPack() {
    if (this.data.audioDownloading) {
      this.audioDownload?.cancel();
      return;
    }
    const pack = this.data.audioPacks[this.data.audioPackIndex];
    if (!pack || !pack.count) {
      wx.showToast({ title: "该级别没有可用的发音文件", icon: "none" });
      return;
    }
    const accent = loadSettings().accent;
    if (pack.cached === pack.count) {
      wx.showModal({
        title: "删除离线发音？",
        content: `将从本机移除 ${pack.level} ${accent === "uk" ? "英式" : "美式"}单词发音，词条文字不受影响。`,
        confirmText: "删除音频",
        confirmColor: "#c96d60",
        success: async ({ confirm }) => {
          if (!confirm) return;
          try {
            const removed = await clearOfflineAudioPack(pack.level, accent);
            await this.refreshAudioPacks();
            wx.showToast({ title: `已删除 ${removed} 个音频`, icon: "success" });
          } catch (error) {
            console.warn("删除离线音频失败", error);
            wx.showToast({ title: "删除失败，请稍后重试", icon: "none" });
          }
        },
      });
      return;
    }
    this.setData({ audioDownloading: true, audioPackLevel: pack.level, audioPercent: 0 });
    wx.showToast({ title: `开始下载 ${pack.level} 发音`, icon: "none" });
    try {
      this.audioDownload = startOfflineAudioPack(pack.level, accent, ({ percent }) => {
        this.setData({ audioPercent: percent });
      });
      const result = await this.audioDownload.promise;
      if (result.cancelled) {
        wx.showToast({ title: `已取消，已完成 ${result.succeeded} 个音频`, icon: "none" });
      } else if (result.failed) {
        wx.showToast({ title: `已缓存 ${result.succeeded}/${result.total} 个，部分失败`, icon: "none" });
      } else {
        wx.showToast({ title: `${pack.level} 发音离线包已就绪`, icon: "success" });
      }
      await this.refreshAudioPacks();
    } catch (error) {
      console.warn("下载分级离线音频失败", error);
      wx.showToast({ title: "离线音频下载失败，请检查网络和域名配置", icon: "none" });
    } finally {
      this.audioDownload = null;
      this.setData({ audioDownloading: false, audioPercent: 0 });
    }
  },

  changeGoal(event) {
    const change = Number(event.currentTarget.dataset.change);
    playCue("page");
    getApp().globalData.progress = updateDailyGoal(this.progress, this.progress.dailyGoal + change * 5);
    this.refresh();
  },

  changeDailyNew(event) {
    const settings = updateSettings({ dailyNew: Number(event.currentTarget.dataset.value) });
    this.setData({ dailyNew: settings.dailyNew, dailyNewInput: String(settings.dailyNew) });
    playCue("page");
  },

  inputDailyNew(event) {
    const raw = event.detail.value;
    this.setData({ dailyNewInput: raw });
    if (raw === "") return;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > 100) return;
    const settings = updateSettings({ dailyNew: value });
    this.setData({ dailyNew: settings.dailyNew });
  },

  finishDailyNewInput() {
    const raw = String(this.data.dailyNewInput || "").trim();
    const value = raw === "" ? this.data.dailyNew : Number(raw);
    const settings = updateSettings({ dailyNew: Number.isFinite(value) ? value : this.data.dailyNew });
    this.setData({ dailyNew: settings.dailyNew, dailyNewInput: String(settings.dailyNew) });
  },

  selectActivityDay(event) {
    const { date, answers, newWords, seconds } = event.currentTarget.dataset;
    this.setData({ activitySelected: `${date} · 答题 ${answers} 次 · 新词 ${newWords} 个 · ${Math.round(seconds / 60)} 分钟` });
  },

  changeStudyLevel(event) {
    const selected = STUDY_LEVELS[Number(event.detail.value)];
    if (!selected) return;
    playCue("page");
    getApp().globalData.progress = updateStudyLevel(this.progress, selected.value);
    this.refresh();
    wx.showToast({ title: `新词起点：${selected.label}`, icon: "none" });
  },

  changeRetention(event) {
    const retention = Number(event.currentTarget.dataset.value) / 100;
    playCue("tap");
    getApp().globalData.progress = updateRetention(this.progress, retention);
    this.refresh();
    wx.showToast({ title: `目标记忆率 ${Math.round(retention * 100)}%`, icon: "none" });
  },

  startPlacement() { wx.navigateTo({ url: "/pages/placement/index" }); },

  openAbout() { wx.navigateTo({ url: "/pages/about/index" }); },

  startReview() {
    if (!this.data.wrongCount) {
      wx.showToast({ title: "错题本还空着", icon: "none" });
      return;
    }
    wx.navigateTo({ url: "/pages/learn/index?mode=review" });
  },

  copyBackup() {
    const settings = loadSettings();
    const backup = makeWebBackup(this.progress, { ...settings, privateCatalog: settings.dataset === "private" ? loadPrivateCatalog() : null });
    wx.setClipboardData({
      data: JSON.stringify(backup),
      success: () => wx.showToast({ title: "备份已复制到剪贴板", icon: "success" }),
      fail: () => wx.showToast({ title: "复制失败，请稍后再试", icon: "none" }),
    });
  },

  restoreBackup() {
    wx.getClipboardData({
      success: ({ data }) => {
        let backup;
        try { backup = JSON.parse(data); } catch (_) {
          wx.showToast({ title: "剪贴板里没有有效的备份", icon: "none" });
          return;
        }
        let imported;
        try { imported = readBackup(backup); } catch (error) {
          wx.showToast({ title: error.message || "备份格式或版本不匹配", icon: "none" });
          return;
        }
        wx.showModal({
          title: "恢复学习备份？",
          content: "当前设备的学习记录、错题和收藏将被备份内容替换。",
          confirmText: "恢复备份",
          success: (result) => {
            if (!result.confirm) return;
            if (imported.settings?.dataset === "private") {
              if (!imported.privateCatalog) {
                wx.showToast({ title: "备份缺少私人词库内容，无法恢复", icon: "none" });
                return;
              }
              try { savePrivateCatalog(imported.privateCatalog); } catch (error) {
                wx.showToast({ title: error.message || "私人词库恢复失败", icon: "none" });
                return;
              }
            }
            const restored = sanitizeProgress(imported.progress);
            saveProgress(restored);
            if (imported.settings) updateSettings(imported.settings);
            getApp().globalData.progress = restored;
            this.refresh();
            wx.showToast({ title: "学习记录已恢复", icon: "success" });
          },
        });
      },
      fail: () => wx.showToast({ title: "读取剪贴板失败", icon: "none" }),
    });
  },

  async copyAnkiCsv() {
    const included = new Set([...this.progress.seenIds, ...this.progress.favoriteIds]);
    if (!included.size) {
      wx.showToast({ title: "先学习或收藏一些单词", icon: "none" });
      return;
    }
    wx.showLoading({ title: "正在准备卡片" });
    try {
      const catalog = await loadVocabulary();
      const selected = catalog.words.filter((word) => included.has(word.id));
      const entries = await loadWordEntries(selected.map((word) => word.id));
      if (!entries.length) {
        wx.hideLoading();
        wx.showToast({ title: "当前词库里没有可导出的单词", icon: "none" });
        return;
      }
      wx.setClipboardData({
        data: buildAnkiCsv(entries),
        success: () => {
          wx.hideLoading();
          wx.showToast({ title: `已复制 ${entries.length} 个单词`, icon: "success" });
        },
        fail: () => {
          wx.hideLoading();
          wx.showToast({ title: "复制失败，请稍后重试", icon: "none" });
        },
      });
    } catch (error) {
      wx.hideLoading();
      console.warn("Anki 卡片导出失败", error);
      wx.showToast({ title: "词库读取失败，请检查网络后重试", icon: "none" });
    }
  },

  async downloadOffline() {
    if (this.data.offlineDownloading) return;
    this.setData({ offlineDownloading: true, offlinePercent: 0 });
    wx.showLoading({ title: "正在下载完整词库" });
    try {
      const result = await downloadOfflineAtlas(({ percent }) => this.setData({ offlinePercent: percent }));
      wx.setStorageSync(OFFLINE_ATLAS_KEY, result.words);
      this.setData({ offlineCachedWords: result.words, offlinePercent: 100 });
      wx.showToast({ title: `已缓存 ${result.words} 个词条`, icon: "success" });
    } catch (error) {
      console.warn("下载离线词库失败", error);
      wx.showToast({ title: "下载中断，请检查网络后重试", icon: "none" });
    } finally {
      wx.hideLoading();
      this.setData({ offlineDownloading: false });
    }
  },

  clearAll() {
    wx.showModal({
      title: "清空学习记录？",
      content: "学习统计、收藏和错题都会从这台设备中删除，且无法恢复。",
      confirmText: "清空记录",
      confirmColor: "#c96d60",
      success: (result) => {
        if (!result.confirm) return;
        getApp().globalData.progress = clearProgress();
        this.refresh();
        wx.showToast({ title: "学习记录已清空", icon: "none" });
      },
    });
  },
});
