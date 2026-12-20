const { getCurrentStreak, getDueIds, getTodayAnswers, getTodayNewWords, todayKey } = require("../../core/progress");
const { loadProgress, updateStudyLevel } = require("../../services/progress");
const { loadVocabulary } = require("../../services/atlas");
const words = require("../../seed");
const { playCue } = require("../../services/sfx");
const { resolveMediaSource } = require("../../services/media");
const { loadSettings, updateSettings } = require("../../services/settings");
const { applyTheme } = require("../../services/theme");
const { markSplashSeen, shouldShowSplash } = require("../../services/splash");
const { playSplashAudio, stopSplashAudio } = require("../../services/splash-audio");
const { createSplashParticleField } = require("../../services/splash-particles");
const { createHomeGalaxyPreview } = require("../../services/home-galaxy");
const { makeGalaxyPoints } = require("../../core/galaxy");

const SPLASH_PARTICLES = Array.from({ length: 48 }, (_, index) => {
  const angle = index * 2.399963;
  const radius = 55 + (index % 7) * 27;
  const x = Math.round(Math.cos(angle) * radius);
  const y = Math.round(Math.sin(angle) * radius);
  return { id: index, style: `left:${50 + x / 6}%;top:${47 + y / 8}%;--start-x:${x * 3}rpx;--start-y:${y * 3}rpx;--scatter-x:${x * 4}rpx;--scatter-y:${y * 4}rpx;animation-delay:${index % 6 * 70}ms;` };
});
const GALAXY_STARS = Array.from({ length: 16 }, (_, index) => index);

Page({
  data: {
    greeting: "",
    dateLabel: "",
    learned: 0,
    totalWords: words.length,
    todayAnswers: 0,
    dailyGoal: 10,
    todayPercent: 0,
    streak: 0,
    accuracy: 0,
    wrongCount: 0,
    dueCount: 0,
    newRemaining: 0,
    favoriteCount: 0,
    galaxyLit: 0,
    galaxyTotal: words.length,
    galaxyToday: 0,
    dailyWord: null,
    activeSession: null,
    demoMode: true,
    showOnboarding: false,
    showSplash: false,
    splashPhase: "gather",
    splashParticles: SPLASH_PARTICLES,
    galaxyStars: GALAXY_STARS,
    onboardingLevel: "A2",
    onboardingDailyNew: 10,
    onboardingLevels: [
      { value: "A2", title: "基础", description: "从日常词汇开始" },
      { value: "B1", title: "进阶", description: "稳步扩大表达" },
      { value: "B2", title: "中高", description: "面向更复杂语境" },
      { value: "C1", title: "高级", description: "深入掌握学术词汇" },
    ],
    onboardingGoals: [5, 10, 15, 20],
    week: [],
    levelCards: [],
    featuredTopics: [],
    themeClass: "theme-dark",
  },

  onShow() {
    this.homeGalaxyVisible = true;
    this.homeGalaxyPreview?.start();
    this.setData({ themeClass: applyTheme() });
    const progress = loadProgress();
    this.progress = progress;
    this.homeGalaxyWords = words;
    this.refreshHomeGalaxy();
    const settings = loadSettings();
    const showSplash = shouldShowSplash(getApp().globalData.skipSplash);
    getApp().globalData.progress = progress;
    const hour = new Date().getHours();
    const greeting = hour < 11 ? "早上好" : hour < 18 ? "下午好" : "晚上好";
    const now = new Date();
    const dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 · ${["周日", "周一", "周二", "周三", "周四", "周五", "周六"][now.getDay()]}`;
    const todayAnswers = getTodayAnswers(progress);
    const galaxyLit = new Set([...(progress.seenIds || []), ...(progress.knownIds || [])]).size;
    const galaxyToday = getTodayNewWords(progress);
    const week = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - index));
      const count = getTodayAnswers(progress, date);
      return { label: ["日", "一", "二", "三", "四", "五", "六"][date.getDay()], count, today: index === 6, height: count ? Math.max(8, Math.min(100, Math.round((count / Math.max(progress.dailyGoal, 10)) * 100))) : 4 };
    });
    const dayNumber = Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000);
    const dailyWord = words[((dayNumber % words.length) + words.length) % words.length];
    this.setData({
      greeting,
      dateLabel,
      learned: progress.seenIds.length,
      totalWords: Math.max(words.length, progress.seenIds.length),
      todayAnswers,
      dailyGoal: progress.dailyGoal,
      todayPercent: Math.min(100, Math.round((todayAnswers / progress.dailyGoal) * 100)),
      streak: getCurrentStreak(progress),
      accuracy: progress.answers ? Math.round((progress.correct / progress.answers) * 100) : 0,
      wrongCount: progress.incorrectIds.length,
      dueCount: getDueIds(progress).length,
      newRemaining: Math.max(0, loadSettings().dailyNew - getTodayNewWords(progress)),
      favoriteCount: progress.favoriteIds.length,
      galaxyLit,
      galaxyTotal: words.length,
      galaxyToday,
      dailyWord,
      activeSession: progress.session,
      showSplash,
      splashPhase: "gather",
      showOnboarding: !showSplash && !settings.onboarded,
      onboardingLevel: progress.startLevel === "all" ? "A2" : progress.startLevel,
      onboardingDailyNew: settings.dailyNew,
      week,
    }, () => {
      if (showSplash) this.setupSplashParticles();
      else this.destroySplashParticles();
    });
    if (showSplash) {
      this.setSplashTabBar(true);
      this.splashTimer = setTimeout(() => {
        this.splashTimer = null;
        if (this.data.showSplash) this.setData({ splashPhase: "ready" });
      }, 2100);
    }
    loadVocabulary().then((catalog) => {
      if (!catalog.words.length) return;
      const featuredWord = catalog.words[((dayNumber % catalog.words.length) + catalog.words.length) % catalog.words.length];
      this.setData({
        totalWords: Math.max(catalog.words.length, progress.seenIds.length),
        galaxyTotal: catalog.words.length,
        dailyWord: { ...featuredWord, image: resolveMediaSource(featuredWord.image) },
        demoMode: catalog.source !== "remote",
        levelCards: (catalog.cefr || []).map((level) => {
          const levelWords = catalog.words.filter((word) => word.cefr === level);
          const learned = levelWords.filter((word) => progress.seenIds.includes(word.id) || progress.knownIds.includes(word.id)).length;
          return { level, total: levelWords.length, learned, percent: levelWords.length ? Math.round((learned / levelWords.length) * 100) : 0, active: progress.startLevel === level };
        }),
        featuredTopics: (catalog.topics || []).slice(0, 6).map(([key, label]) => ({ key, label })),
      });
      this.homeGalaxyWords = catalog.words;
      this.refreshHomeGalaxy();
    }).catch((error) => console.warn("加载每日词汇失败", error));
  },

  onReady() { this.setupHomeGalaxy(); },

  setupHomeGalaxy() {
    if (this.homeGalaxyPreview || typeof wx.createSelectorQuery !== "function") return;
    wx.createSelectorQuery().in(this).select("#home-galaxy-canvas").fields({ node: true, size: true }).exec((result) => {
      if (this.homeGalaxyPreview || this.unloaded) return;
      const canvas = result?.[0]?.node;
      if (!canvas) return;
      const width = result[0].width;
      const height = result[0].height;
      const dpr = wx.getSystemInfoSync?.().pixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.getContext("2d")?.scale(dpr, dpr);
      this.homeGalaxyPreview = createHomeGalaxyPreview(canvas, { width, height, points: [] });
      this.refreshHomeGalaxy();
      if (this.homeGalaxyVisible) this.homeGalaxyPreview.start();
    });
  },

  refreshHomeGalaxy() {
    if (!this.homeGalaxyPreview || !this.homeGalaxyWords) return;
    const progress = this.progress || loadProgress();
    const today = todayKey();
    const start = new Date(`${today}T00:00:00`).getTime();
    const highlightIds = new Set((progress.revlog || []).filter((entry) => entry.at >= start).map((entry) => entry.id));
    const points = makeGalaxyPoints(this.homeGalaxyWords, progress).map((point) => ({ ...point, highlight: highlightIds.has(point.id) }));
    this.homeGalaxyPreview.setPoints(points);
  },

  stopHomeGalaxy() {
    this.homeGalaxyPreview?.stop();
  },

  destroyHomeGalaxy() {
    this.homeGalaxyPreview?.destroy();
    this.homeGalaxyPreview = null;
  },

  setSplashTabBar(hidden) {
    const update = hidden ? wx.hideTabBar : wx.showTabBar;
    if (typeof update === "function") update.call(wx, { animation: false, fail() {} });
  },

  setupSplashParticles() {
    if (this.splashParticlesField || !this.data.showSplash || typeof wx.createSelectorQuery !== "function") return;
    wx.createSelectorQuery().in(this).select("#splash-canvas").fields({ node: true, size: true }).exec((result) => {
      if (!this.data.showSplash || this.splashParticlesField) return;
      const canvas = result?.[0]?.node;
      if (!canvas) return;
      const width = result[0].width;
      const height = result[0].height;
      const dpr = wx.getSystemInfoSync?.().pixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.getContext("2d")?.scale(dpr, dpr);
      this.splashParticlesField = createSplashParticleField(canvas, { width, height, count: 360 });
    });
  },

  destroySplashParticles() {
    this.splashParticlesField?.destroy();
    this.splashParticlesField = null;
  },

  openSplash() { this.enterSplash(true); },
  skipSplash() { this.enterSplash(false); },
  preventSplashScroll() {},

  enterSplash(sound) {
    if (!this.data.showSplash || this.data.splashPhase === "open") return;
    clearTimeout(this.splashTimer);
    this.splashTimer = null;
    markSplashSeen();
    this.splashParticlesField?.open();
    if (sound) playSplashAudio();
    if (!sound) {
      this.finishSplash();
      return;
    }
    this.setData({ splashPhase: "open" });
    this.splashTimer = setTimeout(() => {
      this.splashTimer = null;
      this.finishSplash();
    }, 1900);
  },

  finishSplash() {
    this.destroySplashParticles();
    this.setData({ showSplash: false, showOnboarding: !loadSettings().onboarded });
    this.setSplashTabBar(false);
  },

  onHide() {
    this.homeGalaxyVisible = false;
    this.stopHomeGalaxy();
    clearTimeout(this.splashTimer);
    this.splashTimer = null;
    stopSplashAudio();
    this.destroySplashParticles();
    if (this.data.showSplash) {
      this.setSplashTabBar(false);
      this.setData({ showSplash: false, showOnboarding: false });
    }
  },

  onUnload() { this.onHide(); this.unloaded = true; this.destroyHomeGalaxy(); },

  startLearning() {
    playCue("start");
    const session = this.data.activeSession;
    const query = session
      ? `?mode=${encodeURIComponent(session.mode)}${session.targetId ? `&id=${encodeURIComponent(session.targetId)}` : ""}`
      : "?mode=new";
    wx.navigateTo({ url: `/pages/learn/index${query}` });
  },

  startReviewOnly() {
    if (!this.data.dueCount) return wx.showToast({ title: "今天没有到期复习", icon: "none" });
    playCue("start");
    wx.navigateTo({ url: "/pages/learn/index?mode=due" });
  },

  startNewOnly() {
    if (!this.data.newRemaining) return wx.showToast({ title: "今日新词目标已完成", icon: "none" });
    playCue("start");
    wx.navigateTo({ url: "/pages/learn/index?mode=newOnly" });
  },

  startExtra() {
    playCue("start");
    wx.navigateTo({ url: "/pages/learn/index?mode=new&extra=5" });
  },

  chooseOnboardingLevel(event) { this.setData({ onboardingLevel: event.currentTarget.dataset.level }); },
  chooseOnboardingGoal(event) { this.setData({ onboardingDailyNew: Number(event.currentTarget.dataset.goal) }); },

  finishOnboarding() {
    this.progress = updateStudyLevel(this.progress || loadProgress(), this.data.onboardingLevel);
    getApp().globalData.progress = this.progress;
    updateSettings({ dailyNew: this.data.onboardingDailyNew, onboarded: true });
    const todayAnswers = getTodayAnswers(this.progress);
    this.setData({
      showOnboarding: false,
      dailyGoal: this.progress.dailyGoal,
      todayPercent: Math.min(100, Math.round((todayAnswers / this.progress.dailyGoal) * 100)),
      newRemaining: Math.max(0, this.data.onboardingDailyNew - getTodayNewWords(this.progress)),
    });
    playCue("complete");
  },

  startOnboardingPlacement() {
    wx.navigateTo({ url: "/pages/placement/index" });
    playCue("start");
  },

  startReview() {
    if (!this.data.dueCount) {
      wx.showToast({ title: "今天还没有到期复习的单词", icon: "none" });
      return;
    }
    wx.navigateTo({ url: "/pages/learn/index?mode=due" });
    playCue("start");
  },

  startMistakes() {
    if (!this.data.wrongCount) {
      wx.showToast({ title: "错题本还空着，继续保持", icon: "none" });
      return;
    }
    wx.navigateTo({ url: "/pages/learn/index?mode=review" });
    playCue("start");
  },

  openVocabulary() {
    wx.switchTab({ url: "/pages/vocabulary/index" });
  },

  openLevel(event) {
    wx.setStorageSync("baotuo:vocabulary:pendingFilter", { level: event.currentTarget.dataset.level });
    wx.switchTab({ url: "/pages/vocabulary/index" });
  },

  openTopic(event) {
    wx.setStorageSync("baotuo:vocabulary:pendingFilter", { topic: event.currentTarget.dataset.topic });
    wx.switchTab({ url: "/pages/vocabulary/index" });
  },

  openDailyWord() {
    if (this.data.dailyWord) wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(this.data.dailyWord.id)}` });
  },

  openGalaxy() {
    playCue("fly");
    wx.navigateTo({ url: "/pages/galaxy/index" });
  },
});
