const { loadVocabulary } = require("../../services/atlas");
const { isChinese, matchSense, searchAtlas } = require("../../core/search");
const { playCue } = require("../../services/sfx");
const { applyTheme } = require("../../services/theme");

const PAGE_SIZE = 30;

Page({
  data: {
    query: "",
    items: [],
    total: 0,
    wordCount: 0,
    source: "sample",
    hasExamples: false,
    hasMore: false,
    loading: true,
    loadError: false,
    themeClass: "theme-dark",
  },

  onLoad() {
    this.allItems = [];
    this.visibleLimit = PAGE_SIZE;
    return this.loadData();
  },

  onShow() { this.setData({ themeClass: applyTheme() }); },
  onUnload() { this.unloaded = true; },

  async loadData() {
    if (this.loadingData) return;
    this.loadingData = true;
    this.setData({ loading: true, loadError: false });
    try {
      const catalog = await loadVocabulary();
      if (this.unloaded) return;
      this.allItems = catalog.words || [];
      this.setData({
        wordCount: this.allItems.length,
        source: catalog.source,
        hasExamples: this.allItems.some((word) => word.example || word.exampleZh),
        loading: false,
      }, () => this.refresh());
    } catch (error) {
      console.warn("加载全局搜索词库失败", error);
      if (!this.unloaded) this.setData({ loading: false, loadError: true });
    } finally {
      this.loadingData = false;
    }
  },

  refresh() {
    const query = this.data.query.trim().toLowerCase();
    const matches = searchAtlas(this.allItems, query, this.allItems.length);
    const items = matches.slice(0, this.visibleLimit).map((word) => {
      const sense = query && isChinese(query) ? matchSense(word, query)?.sense : "";
      const example = query && (word.example || "").toLowerCase().includes(query)
        ? word.example : query && (word.exampleZh || "").includes(query) ? word.exampleZh : "";
      return { id: word.id, word: word.word, ipa: word.ipa || "", cefr: word.cefr || "", meaning: sense || word.meaning, example };
    });
    this.setData({ items, total: matches.length, hasMore: items.length < matches.length });
  },

  onSearch(event) {
    this.visibleLimit = PAGE_SIZE;
    this.setData({ query: event.detail.value }, () => this.refresh());
  },

  clearSearch() {
    this.visibleLimit = PAGE_SIZE;
    this.setData({ query: "" }, () => this.refresh());
  },

  onConfirm() {
    if (this.data.loading || this.data.loadError) return;
    const first = this.data.items[0];
    if (first) this.openWord({ currentTarget: { dataset: { id: first.id } } });
  },

  loadMore() {
    this.visibleLimit += PAGE_SIZE;
    this.refresh();
  },

  onReachBottom() { if (this.data.hasMore) this.loadMore(); },

  openWord(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    playCue("fly");
    wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(id)}` });
  },
});
