const words = require("../../seed");
const { editDistance, typingDelta, typingStats } = require("../../core/typing");
const { acceptsSentence, acceptsSpelling } = require("../../core/spelling");
const { loadProgress, recordSpeaking, recordTyping } = require("../../services/progress");
const { loadVocabulary, loadWordEntry } = require("../../services/atlas");
const { playAudio } = require("../../services/audio");
const { playCue } = require("../../services/sfx");
const { buildPracticePool } = require("../../core/practice");
const { applyTheme } = require("../../services/theme");

const MODES = [
  { id: "word", label: "单词拼写", hint: "根据中文释义写出英文" },
  { id: "sentence", label: "例句抄写", hint: "照着例句输入，练习拼写" },
  { id: "dictation", label: "听音听写", hint: "只听例句发音，写下整句" },
  { id: "speaking", label: "开口跟读", hint: "朗读例句、录下自己的声音并回听" },
];
const SOURCES = [
  { id: "path", label: "学习路线" },
  { id: "recent", label: "最近学过" },
  { id: "mistakes", label: "错题本" },
  { id: "saved", label: "我的收藏" },
];

function shuffle(items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

Page({
  data: {
    mode: "word",
    source: "path",
    modes: MODES,
    sources: SOURCES,
    poolCount: words.length,
    round: false,
    finished: false,
    index: 0,
    total: 0,
    current: null,
    value: "",
    submitted: false,
    itemCorrect: false,
    itemHint: "",
    roundCorrect: 0,
    stats: null,
    bestWpm: 0,
    roundCount: 0,
    speakingCount: 0,
    speakingMinutes: 0,
    recording: false,
    hasRecording: false,
    playingRecording: false,
    spokenItems: 0,
    spokenSeconds: 0,
    catalogLoading: true,
    catalogSource: "sample",
    themeClass: "theme-dark",
  },

  onShow() {
    this.setData({ themeClass: applyTheme() });
    this.progress = loadProgress();
    this.ensureAudioTools();
    this.loadCatalog();
    this.refreshPoolInfo();
  },

  async loadCatalog() {
    if (this.catalogLoadPromise) return this.catalogLoadPromise;
    this.setData({ catalogLoading: true });
    this.catalogLoadPromise = loadVocabulary().then((catalog) => {
      this.allWords = catalog.words?.length ? catalog.words : words;
      this.wordsById = new Map(this.allWords.map((word) => [word.id, word]));
      this.setData({
        catalogLoading: false,
        catalogSource: catalog.source || "sample",
      }, () => this.refreshPoolInfo());
    }).catch((error) => {
      console.warn("练习词库加载失败，使用离线演示词库", error);
      this.allWords = words;
      this.wordsById = new Map(words.map((word) => [word.id, word]));
      this.setData({ catalogLoading: false, catalogSource: "sample" }, () => this.refreshPoolInfo());
    }).finally(() => {
      this.catalogLoadPromise = null;
    });
    return this.catalogLoadPromise;
  },

  onUnload() {
    if (this.data.recording && this.recorder) {
      this.discardRecordingOnStop = true;
      this.recorder.stop();
    }
    if (this.playback) this.playback.destroy();
    this.clearRecordingFile();
  },

  clearRecordingFile() {
    if (!this.recordingPath) return;
    const filePath = this.recordingPath;
    this.recordingPath = "";
    wx.getFileSystemManager().unlink({ filePath, fail: (error) => console.warn("清理临时跟读录音失败", error) });
  },

  ensureAudioTools() {
    if (this.recorder) return;
    this.recorder = wx.getRecorderManager();
    this.recorder.onStop((result) => {
      if (this.discardRecordingOnStop) {
        this.discardRecordingOnStop = false;
        if (result.tempFilePath) wx.getFileSystemManager().unlink({ filePath: result.tempFilePath });
        this.setData({ recording: false, hasRecording: false });
        return;
      }
      this.recordingPath = result.tempFilePath;
      this.recordingDuration = Math.max(1, Math.ceil((result.duration || 1000) / 1000));
      this.setData({ recording: false, hasRecording: Boolean(result.tempFilePath) });
    });
    this.recorder.onError((error) => {
      this.setData({ recording: false });
      console.warn("跟读录音失败", error);
      wx.showToast({ title: "录音没有成功，请检查麦克风权限", icon: "none" });
    });
  },

  refreshPoolInfo() {
    const pool = this.getPool();
    const rounds = this.progress.typing.filter((round) => round.mode === this.data.mode);
    const speakingRounds = this.progress.speaking || [];
    this.setData({
      poolCount: pool.length,
      bestWpm: rounds.reduce((best, round) => Math.max(best, round.wpm), 0),
      roundCount: this.data.mode === "speaking" ? speakingRounds.length : rounds.length,
      speakingCount: speakingRounds.reduce((sum, round) => sum + round.items, 0),
      speakingMinutes: Math.round(speakingRounds.reduce((sum, round) => sum + round.seconds, 0) / 60),
    });
  },

  getPool() {
    const progress = this.progress || loadProgress();
    const catalog = this.allWords || words;
    return buildPracticePool(this.data.source, catalog, progress, progress.startLevel);
  },

  chooseMode(event) {
    this.setData({ mode: event.currentTarget.dataset.mode }, () => this.refreshPoolInfo());
  },

  chooseSource(event) {
    this.setData({ source: event.currentTarget.dataset.source }, () => this.refreshPoolInfo());
  },

  async startRound() {
    if (this.data.catalogLoading || this.startingRound) return;
    this.startingRound = true;
    const batch = shuffle(this.getPool()).slice(0, 10);
    if (!batch.length) {
      this.startingRound = false;
      wx.showToast({ title: "这个分类还没有可练习的词", icon: "none" });
      return;
    }
    try {
      this.roundWords = this.data.mode === "word"
        ? batch
      : (await Promise.all(batch.map(async (word) => {
          const detail = await loadWordEntry(word.id).catch(() => words.find((sample) => sample.id === word.id));
          return detail ? { ...word, ...detail } : null;
        }))).filter((word) => word?.example);
    } catch (error) {
      console.warn("加载练习例句失败", error);
      this.startingRound = false;
      wx.showToast({ title: "例句加载失败，请检查网络后重试", icon: "none" });
      return;
    }
    if (!this.roundWords.length) {
      this.startingRound = false;
      wx.showToast({ title: "当前分类没有可用例句", icon: "none" });
      return;
    }
    this.roundStartedAt = Date.now();
    this.metrics = { typed: 0, correctCharacters: 0, correct: 0 };
    this.speakingStats = { items: 0, seconds: 0 };
    this.setData({ round: true, finished: false, index: 0, total: this.roundWords.length, roundCorrect: 0, spokenItems: 0, spokenSeconds: 0 }, () => this.showCurrent());
    this.startingRound = false;
  },

  showCurrent() {
    this.clearRecordingFile();
    const word = this.roundWords[this.data.index];
    const mode = this.data.mode;
    const target = mode === "word" ? word.word : word.example;
    const prompt = mode === "word" ? word.meaning : mode === "dictation" ? "播放英文例句后，写下听到的内容" : word.example;
    this.setData({
      current: { ...word, target, prompt },
      value: "",
      submitted: false,
      itemCorrect: false,
      itemHint: "",
      hasRecording: false,
      playingRecording: false,
    });
    this.recordingPath = "";
    this.recordingDuration = 0;
    if (mode === "dictation" && word.audioExample) playAudio(word.audioExample);
  },

  onInput(event) {
    const value = event.detail.value;
    if (this.data.current && typingDelta(this.data.value, value, this.data.current.target).total > 0) playCue("key");
    this.setData({ value });
  },

  submitAnswer() {
    if (this.data.submitted || !this.data.current) return;
    const typed = String(this.data.value || "").trim();
    if (!typed) {
      wx.showToast({ title: "先输入你的答案", icon: "none" });
      return;
    }
    const target = this.data.current.target;
    const distance = editDistance(typed, target);
    const accepted = this.data.mode === "word"
      ? acceptsSpelling(typed, target)
      : acceptsSentence(typed, target);
    this.metrics.typed += typed.length;
    this.metrics.correctCharacters += accepted ? target.length : Math.max(0, target.length - distance);
    if (accepted) this.metrics.correct += 1;
    playCue(accepted ? "correct" : "wrong");
    this.setData({
      submitted: true,
      itemCorrect: accepted,
      itemHint: accepted ? "完全正确" : `参考答案：${target}`,
      roundCorrect: this.metrics.correct,
    });
  },

  nextItem() {
    if (this.data.mode === "speaking") {
      if (this.data.recording) {
        wx.showToast({ title: "请先结束录音", icon: "none" });
        return;
      }
      if (!this.data.hasRecording) {
        wx.showToast({ title: "先录下这一句，再继续", icon: "none" });
        return;
      }
      if (this.playback) this.playback.stop();
      this.clearRecordingFile();
      this.speakingStats.items += 1;
      this.speakingStats.seconds += this.recordingDuration;
      this.setData({ spokenItems: this.speakingStats.items, spokenSeconds: this.speakingStats.seconds });
    }
    if (this.data.index + 1 >= this.data.total) {
      this.finishRound();
      return;
    }
    this.setData({ index: this.data.index + 1 }, () => this.showCurrent());
  },

  finishRound() {
    playCue("complete");
    if (this.data.mode === "speaking") {
      const progress = recordSpeaking(this.progress, {
        at: Date.now(),
        items: this.speakingStats.items,
        seconds: this.speakingStats.seconds,
      });
      this.progress = progress;
      getApp().globalData.progress = progress;
      this.setData({
        finished: true,
        round: false,
        stats: null,
        spokenItems: this.speakingStats.items,
        spokenSeconds: this.speakingStats.seconds,
      }, () => this.refreshPoolInfo());
      return;
    }
    const elapsed = Math.max(1000, Date.now() - this.roundStartedAt);
    const stats = typingStats(this.metrics.correctCharacters, this.metrics.typed, elapsed);
    const progress = recordTyping(this.progress, {
      at: Date.now(),
      mode: this.data.mode,
      items: this.data.total,
      ...stats,
    });
    this.progress = progress;
    getApp().globalData.progress = progress;
    this.setData({ finished: true, round: false, stats }, () => this.refreshPoolInfo());
  },

  leaveRound() {
    if (this.data.recording && this.recorder) {
      this.discardRecordingOnStop = true;
      this.recorder.stop();
    }
    if (this.playback) this.playback.stop();
    this.clearRecordingFile();
    this.setData({ round: false, finished: false });
    this.refreshPoolInfo();
  },

  async toggleRecording() {
    if (this.data.recording) {
      this.recorder.stop();
      return;
    }
    try {
      await new Promise((resolve, reject) => wx.authorize({ scope: "scope.record", success: resolve, fail: reject }));
    } catch (_) {
      wx.showModal({
        title: "需要麦克风权限",
        content: "开口跟读需要使用麦克风录下你的朗读。你可以在设置中开启录音权限。",
        confirmText: "去设置",
        success: (result) => { if (result.confirm) wx.openSetting({}); },
      });
      return;
    }
    this.clearRecordingFile();
    this.setData({ hasRecording: false, playingRecording: false, recording: true });
    this.recorder.start({ duration: 60000, sampleRate: 16000, numberOfChannels: 1, encodeBitRate: 96000, format: "mp3" });
  },

  playRecording() {
    if (!this.recordingPath) return;
    if (!this.playback) {
      this.playback = wx.createInnerAudioContext();
      this.playback.onEnded(() => this.setData({ playingRecording: false }));
      this.playback.onError(() => {
        this.setData({ playingRecording: false });
        wx.showToast({ title: "录音暂时无法播放", icon: "none" });
      });
    }
    this.playback.stop();
    this.playback.src = this.recordingPath;
    this.playback.play();
    this.setData({ playingRecording: true });
  },

  playReference() {
    const current = this.data.current;
    playAudio(this.data.mode === "dictation" ? current?.audioExample || "" : current?.audioUk || "");
  },

  stopRecordingPlayback() {
    if (this.playback) this.playback.stop();
    this.setData({ playingRecording: false });
  },
});
