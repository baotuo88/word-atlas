const { getDueIds } = require("../../core/progress");
const { loadProgress } = require("../../services/progress");
const { loadVocabulary } = require("../../services/atlas");
const { playCue } = require("../../services/sfx");
const { AudioPlaylist } = require("../../services/playlist");
const { resolveAudioSource } = require("../../services/media");
const { loadSettings } = require("../../services/settings");
const { searchAtlas } = require("../../core/search");
const { applyTheme } = require("../../services/theme");
const MASTERED_STABILITY_DAYS = 21;

function isMastered(card) {
  if (!card) return false;
  const state = Number(card.state ?? card.st);
  const stability = Number(card.stability ?? card.s);
  return state === 2 && stability >= MASTERED_STABILITY_DAYS;
}

const FILTERS = [
  { id: "all", label: "全部" },
  { id: "new", label: "未学习" },
  { id: "learned", label: "学过" },
  { id: "learning", label: "学习中" },
  { id: "mastered", label: "已掌握" },
  { id: "favorite", label: "收藏" },
  { id: "due", label: "待复习" },
  { id: "wrong", label: "错题" },
];
const PAGE_SIZE = 60;

Page({
  data: {
    query: "",
    filter: "all",
    filters: FILTERS,
    items: [],
    total: 0,
    learned: 0,
    source: "sample",
    topics: [{ key: "", label: "全部话题" }],
    topicIndex: 0,
    levels: ["全部级别"],
    levelIndex: 0,
    hasMore: false,
    loading: true,
    showStarMap: false,
    starTopics: [],
    playlistOpen: false,
    playlistPlaying: false,
    playlistIndex: 0,
    playlistCount: 0,
    playlistWord: "",
    playlistRepeat: "all",
    viewMode: "list",
    themeClass: "theme-dark",
  },

  onLoad() {
    this.allItems = [];
    try {
      const savedView = wx.getStorageSync("baotuo:vocabulary:view");
      if (savedView === "grid" || savedView === "list") this.setData({ viewMode: savedView });
    } catch (_) { /* optional view preference */ }
    this.loadData();
  },

  onUnload() { this.playlist?.destroy(); this.playlist = null; },

  onShow() {
    this.setData({ themeClass: applyTheme() });
    this.progress = loadProgress();
    let pending = null;
    try {
      pending = wx.getStorageSync("baotuo:vocabulary:pendingFilter") || null;
      if (pending) wx.removeStorageSync("baotuo:vocabulary:pendingFilter");
    } catch (_) { /* optional cross-tab filter */ }
    if (pending) this.pendingFilter = pending;
    if (this.allItems?.length) {
      if (this.pendingFilter) this.applyPendingFilter();
      else this.refresh();
    }
  },

  onPullDownRefresh() { this.loadData(true); },

  async loadData(force) {
    if (this.loadingData) return;
    this.loadingData = true;
    this.progress = loadProgress();
    this.setData({ loading: true });
    const result = await loadVocabulary();
    this.allItems = result.words || [];
    this.source = result.source;
    const topics = [{ key: "", label: "全部话题" }, ...(result.topics || []).map(([key, label]) => ({ key, label }))];
    const levels = ["全部级别", ...(result.cefr || [])];
    this.topicKeys = topics.map((item) => item.label);
    this.topicValues = topics.map((item) => item.key);
    const topicIndex = this.pendingFilter?.topic
      ? Math.max(0, topics.findIndex((item) => item.label === this.pendingFilter.topic))
      : force ? 0 : this.data.topicIndex;
    const levelIndex = this.pendingFilter?.level
      ? Math.max(0, levels.indexOf(this.pendingFilter.level))
      : force ? 0 : this.data.levelIndex;
    this.setData({
      source: result.source,
      topics,
      levels,
      topicIndex,
      levelIndex,
      loading: false,
    }, () => {
      this.pendingFilter = null;
      this.refresh();
    });
    this.loadingData = false;
    wx.stopPullDownRefresh();
  },

  applyPendingFilter() {
    const pending = this.pendingFilter;
    if (!pending) return this.refresh();
    const topicIndex = pending.topic ? Math.max(0, this.topicKeys.indexOf(pending.topic)) : this.data.topicIndex;
    const levelIndex = pending.level ? Math.max(0, this.data.levels.indexOf(pending.level)) : this.data.levelIndex;
    this.pendingFilter = null;
    this.setData({ topicIndex, levelIndex }, () => this.refresh());
  },

  refresh() {
    const query = (this.data.query || "").trim().toLowerCase();
    const { filter } = this.data;
    const progress = this.progress || loadProgress();
    const due = new Set(getDueIds(progress));
    const seen = new Set(progress.seenIds);
    const favorites = new Set(progress.favoriteIds);
    const incorrect = new Set(progress.incorrectIds);
    const known = new Set(progress.knownIds || []);
    const topicCounts = new Map();
    for (const word of this.allItems) {
      const stat = topicCounts.get(word.topic) || { total: 0, learned: 0 };
      stat.total += 1;
      if (seen.has(word.id)) stat.learned += 1;
      topicCounts.set(word.topic, stat);
    }
    const starTopics = [...topicCounts.entries()].map(([topic, stat]) => ({
      topic,
      total: stat.total,
      learned: stat.learned,
      percent: stat.total ? Math.round((stat.learned / stat.total) * 100) : 0,
      active: topic === (this.topicKeys?.[this.data.topicIndex] || ""),
    }));
    const topic = this.topicValues?.[this.data.topicIndex] || "";
    const level = this.data.levelIndex ? this.data.levels[this.data.levelIndex] : "";
    const filtered = this.allItems.filter((word) => {
      const isLearned = seen.has(word.id);
      if (filter === "new" && isLearned) return false;
      if (filter === "learned" && !isLearned) return false;
      const mastered = known.has(word.id) || isMastered(progress.cards?.[word.id]);
      if (filter === "learning" && (!progress.cards?.[word.id] || mastered)) return false;
      if (filter === "mastered" && !mastered) return false;
      if (filter === "favorite" && !favorites.has(word.id)) return false;
      if (filter === "due" && !due.has(word.id)) return false;
      if (filter === "wrong" && !incorrect.has(word.id)) return false;
      if (topic && word.topic !== topic) return false;
      if (level && word.cefr !== level) return false;
      return true;
    });
    const matches = query ? searchAtlas(filtered, query) : filtered;
    const visible = matches.slice(0, this.visibleLimit || PAGE_SIZE);
    this.filteredWords = matches;
    if (this.playlist) this.playlist.setTracks(this.playlistTracks(matches));
    this.setData({
      items: visible,
      total: matches.length,
      learned: progress.seenIds.length,
      starTopics,
      hasMore: visible.length < matches.length,
      loading: false,
    });
  },

  onSearch(event) {
    this.visibleLimit = PAGE_SIZE;
    this.setData({ query: event.detail.value }, () => this.refresh());
  },

  clearSearch() {
    this.visibleLimit = PAGE_SIZE;
    this.setData({ query: "" }, () => this.refresh());
  },

  playlistTracks(words) {
    const accent = loadSettings().accent;
    return (words || []).map((word) => ({
      id: word.id,
      word: word.word,
      url: resolveAudioSource(accent === "us" ? (word.audioUs || word.audioUk) : (word.audioUk || word.audioUs)),
    })).filter((track) => track.url);
  },

  syncPlaylist(state) {
    this.setData({
      playlistIndex: state.index,
      playlistCount: state.count,
      playlistPlaying: state.playing,
      playlistWord: state.track?.word || "",
      playlistRepeat: state.repeat,
      playlistOpen: state.count > 0 && Boolean(this.playlistVisible),
    });
  },

  togglePlaylist() {
    if (!this.playlist) {
      this.playlist = new AudioPlaylist(() => {
        const player = wx.createInnerAudioContext();
        player.obeyMuteSwitch = true;
        return player;
      });
      this.playlist.onChange = (state) => this.syncPlaylist(state);
    }
    if (this.data.playlistOpen) {
      this.playlist.toggle();
      return;
    }
    const tracks = this.playlistTracks(this.filteredWords || this.allItems || []);
    if (!tracks.length) {
      wx.showToast({ title: "当前筛选结果没有可播放的发音", icon: "none" });
      return;
    }
    this.playlistVisible = true;
    this.setData({ playlistOpen: true });
    this.playlist.setTracks(tracks);
    this.playlist.play(0);
  },

  playlistPrevious() { this.playlist?.prev(); },
  playlistNext() { this.playlist?.next(); },
  togglePlaylistRepeat() { this.playlist?.setRepeat(this.data.playlistRepeat === "one" ? "all" : "one"); },
  closePlaylist() {
    this.playlistVisible = false;
    this.playlist?.stop();
    this.setData({ playlistOpen: false });
  },

  chooseFilter(event) {
    this.visibleLimit = PAGE_SIZE;
    playCue("tap");
    this.setData({ filter: event.currentTarget.dataset.filter }, () => this.refresh());
  },

  chooseView(event) {
    const viewMode = event.currentTarget.dataset.view;
    if (viewMode !== "grid" && viewMode !== "list") return;
    try { wx.setStorageSync("baotuo:vocabulary:view", viewMode); } catch (_) { /* optional view preference */ }
    this.setData({ viewMode });
    playCue("tap");
  },

  chooseTopic(event) {
    this.visibleLimit = PAGE_SIZE;
    playCue("page");
    this.setData({ topicIndex: Number(event.detail.value) }, () => this.refresh());
  },

  chooseLevel(event) {
    this.visibleLimit = PAGE_SIZE;
    playCue("page");
    this.setData({ levelIndex: Number(event.detail.value) }, () => this.refresh());
  },

  toggleStarMap() { this.setData({ showStarMap: !this.data.showStarMap }); },

  openGalaxy() {
    playCue("fly");
    const query = String(this.data.query || "").trim();
    wx.navigateTo({ url: query ? `/pages/galaxy/index?q=${encodeURIComponent(query)}` : "/pages/galaxy/index" });
  },

  chooseStarTopic(event) {
    const topic = event.currentTarget.dataset.topic;
    const topicIndex = Math.max(0, this.topicKeys.indexOf(topic));
    this.visibleLimit = PAGE_SIZE;
    playCue("fly");
    this.setData({ topicIndex, showStarMap: false }, () => this.refresh());
  },

  loadMore() {
    this.visibleLimit = (this.visibleLimit || PAGE_SIZE) + PAGE_SIZE;
    this.refresh();
  },

  openWord(event) {
    const id = event.currentTarget.dataset.id;
    playCue("fly");
    wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(id)}` });
  },
});
