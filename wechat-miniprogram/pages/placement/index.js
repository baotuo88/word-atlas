const { pickPlacementWords, scorePlacement } = require("../../core/placement");
const { loadProgress, updateStudyLevel } = require("../../services/progress");
const { loadVocabulary } = require("../../services/atlas");
const { playAudio } = require("../../services/audio");
const { loadSettings } = require("../../services/settings");
const { playCue } = require("../../services/sfx");
const { sharePoster } = require("../../services/poster");
const { applyTheme } = require("../../services/theme");

Page({
  data: { loading: true, index: 0, total: 18, current: null, peek: false, finished: false, result: null, applied: false, themeClass: "theme-dark" },

  onShow() { this.setData({ themeClass: applyTheme() }); },

  async onLoad() {
    try {
      const catalog = await loadVocabulary();
      this.catalogWords = catalog.words || [];
      this.words = pickPlacementWords(this.catalogWords, Date.now());
      this.totalWords = catalog.words?.length || 7298;
      this.answers = [];
      if (!this.words.length) throw new Error("词库为空");
      this.setData({ loading: false, total: this.words.length, source: catalog.source }, () => this.showCurrent());
    } catch (error) {
      console.warn("加载定级词汇失败", error);
      this.setData({ loading: false, loadError: true });
    }
  },

  onShareAppMessage() {
    const result = this.data.result;
    const title = result
      ? `我的词汇量估算约 ${result.estimatedVocab} 词，英语水平 ${result.cefrCode}`
      : "来测测你的英语词汇量｜宝拓开口说英语";
    return { title, path: "/pages/placement/index" };
  },

  createPoster() {
    const result = this.data.result;
    if (!result) return;
    sharePoster(this, {
      kind: "result",
      title: `词汇量约 ${result.estimatedVocab.toLocaleString()} 词`,
      subtitle: `CEFR ${result.cefrCode} · ${result.cefrName}`,
      primary: `推荐从 ${result.startCode} · ${result.startName} 开始学习`,
      secondary: `雅思词汇参考 ${result.ieltsBand}。定级结果由 18 道自我评估题估算。`,
      extra: result.summary || "一点点积累，逐步提升词汇量。",
    });
  },

  showCurrent() {
    const current = this.words[this.data.index];
    if (!current) return this.finishTest();
    this.setData({ current: { ...current, fullMeaning: [current.meaning, current.more].filter(Boolean).join("；") }, peek: false, percent: Math.round((this.data.index / this.words.length) * 100) });
  },

  chooseAnswer(event) {
    const answer = event.currentTarget.dataset.answer;
    if (!["know", "fuzzy", "unknown"].includes(answer)) return;
    this.answers[this.data.index] = answer;
    playCue("flip");
    const index = this.data.index + 1;
    if (index >= this.words.length) return this.finishTest();
    this.setData({ index }, () => this.showCurrent());
  },

  finishTest() {
    const result = scorePlacement(this.words, this.answers, this.totalWords);
    this.setData({ finished: true, current: null, result, percent: 100 });
  },

  stepBack() {
    if (this.data.finished || this.data.index <= 0) return;
    this.setData({ index: this.data.index - 1 }, () => this.showCurrent());
  },

  togglePeek() { this.setData({ peek: !this.data.peek }); },

  playPronunciation() {
    const current = this.data.current;
    const accent = loadSettings().accent;
    playAudio(accent === "us"
      ? (current?.audioUs || current?.audioUk || "")
      : (current?.audioUk || current?.audioUs || ""));
  },

  applyLevel() {
    if (!this.data.result) return;
    const current = loadProgress();
    const next = updateStudyLevel(current, this.data.result.startCode);
    getApp().globalData.progress = next;
    this.setData({ applied: true });
    wx.showToast({ title: `新词起点设为 ${this.data.result.startCode}`, icon: "success" });
  },

  restart() {
    this.answers = [];
    this.words = pickPlacementWords(this.catalogWords || this.words, Date.now() + 1);
    this.setData({ index: 0, finished: false, result: null, applied: false }, () => this.showCurrent());
  },

  finish() { wx.navigateBack({ delta: 1 }); },
});
