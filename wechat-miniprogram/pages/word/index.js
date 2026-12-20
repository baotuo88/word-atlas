const { favoriteWord, loadProgress, markWordKnown } = require("../../services/progress");
const { loadVocabulary, loadWordEntry } = require("../../services/atlas");
const { playAudio } = require("../../services/audio");
const { resolveMediaSource } = require("../../services/media");
const { loadSettings } = require("../../services/settings");
const { sharePoster } = require("../../services/poster");
const { playCue } = require("../../services/sfx");
const { applyTheme } = require("../../services/theme");
const { resolveWordRelations } = require("../../core/word-relations");
const { tokenizeSentence } = require("../../core/sentence-lookup");
const { getWordNavigation } = require("../../core/word-navigation");

Page({
  data: { word: null, favorite: false, learned: false, known: false, loading: true, loadError: false, themeClass: "theme-dark", quickLookup: null, navigation: null },

  onLoad(options) {
    this.wordId = decodeURIComponent(options.id || "");
    this.loadDetails();
  },

  onUnload() { this.unloaded = true; this.relationRequestId = (this.relationRequestId || 0) + 1; },

  onShow() {
    this.setData({ themeClass: applyTheme() });
    if (this.word) this.refresh();
  },

  onShareAppMessage() {
    const word = this.word;
    return {
      title: word ? `来和我一起学「${word.word}」｜宝拓开口说英语` : "宝拓开口说英语",
      path: word ? `/pages/word/index?id=${encodeURIComponent(word.id)}` : "/pages/today/index",
    };
  },

  createPoster() {
    if (!this.word) return;
    const word = this.word;
    sharePoster(this, {
      kind: "word",
      title: word.word,
      subtitle: `${word.cefr || "词汇"}${word.ipa ? ` · ${word.ipa}` : ""}`,
      primary: word.meaning,
      secondary: word.example || "每天积累一个新词。",
      extra: word.exampleZh || word.tip || "宝拓开口说英语 · Word Atlas",
      image: word.image || "",
    });
  },

  async loadDetails() {
    const requestId = (this.relationRequestId || 0) + 1;
    this.relationRequestId = requestId;
    this.unloaded = false;
    this.setData({ loading: true, loadError: false });
    try {
      this.word = await loadWordEntry(this.wordId);
      if (this.word?.image) this.word.image = resolveMediaSource(this.word.image);
      if (!this.word) throw new Error("Word not found");
      this.word = { ...this.word, ...resolveWordRelations(this.word, []) };
      wx.setNavigationBarTitle({ title: this.word.word });
      this.refresh();
      this.setData({ loading: false });
      loadVocabulary().then((catalog) => {
        if (this.unloaded || requestId !== this.relationRequestId || !this.word) return;
        this.word = { ...this.word, ...resolveWordRelations(this.word, catalog.words) };
        this.lookupCatalog = catalog.words;
        this.setData({ navigation: getWordNavigation(catalog.words, this.word.id) });
        this.word.exampleSegments = tokenizeSentence(this.word.example, catalog.words, this.word.id);
        this.word.example2Segments = tokenizeSentence(this.word.example2, catalog.words, this.word.id);
        this.setData({ word: this.word });
      }).catch((error) => console.warn("加载关联词条失败", error));
      const settings = loadSettings();
      if (settings.autoplay) {
        const audio = settings.accent === "us" ? (this.word.audioUs || this.word.audioUk) : (this.word.audioUk || this.word.audioUs);
        if (audio) playAudio(audio);
      }
    } catch (error) {
      console.warn("加载词条详情失败", error);
      this.setData({ loading: false, loadError: true });
    }
  },

  refresh() {
    const progress = loadProgress();
    this.setData({
      word: this.word,
      favorite: progress.favoriteIds.includes(this.wordId),
      learned: progress.seenIds.includes(this.wordId),
      known: (progress.knownIds || []).includes(this.wordId),
    });
  },

  toggleFavorite() {
    const progress = favoriteWord(loadProgress(), this.wordId);
    getApp().globalData.progress = progress;
    this.setData({ favorite: progress.favoriteIds.includes(this.wordId) });
    playCue(this.data.favorite ? "twinkle" : "tap");
    wx.showToast({ title: this.data.favorite ? "已加入收藏" : "已取消收藏", icon: "none" });
  },

  toggleKnown() {
    const progress = markWordKnown(loadProgress(), this.wordId);
    getApp().globalData.progress = progress;
    this.setData({ known: progress.knownIds.includes(this.wordId) });
    playCue(this.data.known ? "ignite" : "tap");
    wx.showToast({ title: this.data.known ? "已标记为认识，跳过新词学习" : "已恢复到学习路线", icon: "none" });
  },

  practiceWord() {
    playCue("start");
    wx.navigateTo({ url: `/pages/learn/index?mode=new&id=${encodeURIComponent(this.wordId)}` });
  },

  playPronunciation(event) {
    const accent = event.currentTarget.dataset.accent;
    playAudio(accent === "uk" ? this.word.audioUk : this.word.audioUs);
  },

  playExample(event) {
    const second = event.currentTarget.dataset.second === "true";
    playAudio(second ? this.word.audioExample2 : this.word.audioExample);
  },

  openRelatedWord(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(id)}` });
  },

  openSentenceLookup(event) {
    const id = event.currentTarget.dataset.id;
    const entry = id && this.lookupCatalog?.find((item) => item.id === id);
    if (!entry) return;
    this.setData({ quickLookup: entry });
  },

  closeSentenceLookup() { this.setData({ quickLookup: null }); },
  stopLookupTap() {},

  playLookupPronunciation() {
    const entry = this.data.quickLookup;
    if (!entry) return;
    const settings = loadSettings();
    playAudio(settings.accent === "us" ? (entry.audioUs || entry.audioUk) : (entry.audioUk || entry.audioUs));
  },

  openLookupWord() {
    const entry = this.data.quickLookup;
    if (!entry?.id) return;
    this.setData({ quickLookup: null });
    wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(entry.id)}` });
  },

  navigateNeighbor(event) {
    const direction = event.currentTarget.dataset.direction;
    const target = direction === "previous" ? this.data.navigation?.previous : this.data.navigation?.next;
    if (!target?.id) return;
    wx.redirectTo({ url: `/pages/word/index?id=${encodeURIComponent(target.id)}` });
  },

  retry() { this.loadDetails(); },
});
