const { applySpellSetting, buildSession, buildStudySession, queueRetry } = require("../../services/quiz");
const { playAudio } = require("../../services/audio");
const { loadStudySet } = require("../../services/atlas");
const { getTodayNewWords } = require("../../core/progress");
const { gradeFor } = require("../../core/srs");
const { acceptsSpelling } = require("../../core/spelling");
const { loadProgress, recordAnswer, saveActiveSession } = require("../../services/progress");
const { loadSettings } = require("../../services/settings");
const { playCue } = require("../../services/sfx");
const { sharePoster } = require("../../services/poster");
const { resolveMediaSource } = require("../../services/media");
const { applyTheme } = require("../../services/theme");
const { createSessionGalaxy } = require("../../services/session-galaxy");
const { AMBIENCE_BASE_URL } = require("../../config");

Page({
  data: {
    questions: [],
    index: 0,
    question: null,
    answered: false,
    selectedId: "",
    correct: false,
    finished: false,
    emptySession: false,
    completed: 0,
    total: 0,
    progressPercent: 0,
    sessionCorrect: 0,
    sessionAccuracy: 0,
    sessionTitle: "今日学习",
    mode: "new",
    loading: true,
    loadError: false,
    source: "sample",
    inputValue: "",
    spellHint: "",
    hintCount: 0,
    themeClass: "theme-dark",
  },

  onLoad(options) {
    this.progress = loadProgress();
    this.spellEnabled = loadSettings().spell;
    this.mode = options.mode || "new";
    this.extraNew = Math.max(0, Math.min(100, Number(options.extra) || 0));
    this.targetId = options.id || "";
    const saved = this.progress.session;
    if (saved && saved.mode === this.mode && saved.targetId === this.targetId) {
      this.questions = saved.questions;
      this.sessionCorrect = saved.sessionCorrect;
      const index = Math.min(saved.index, saved.questions.length);
      this.questionStartedAt = Date.now();
      const finished = index >= saved.questions.length;
      this.setData({
        mode: this.mode,
        sessionTitle: this.sessionTitle(),
        questions: saved.questions,
        total: saved.questions.length,
        index,
        completed: saved.completed,
        sessionCorrect: saved.sessionCorrect,
        sessionAccuracy: saved.completed ? Math.round((saved.sessionCorrect / saved.completed) * 100) : 0,
        question: finished ? null : saved.questions[index],
        inputValue: saved.answered && saved.questions[index]?.mode === "spell" ? saved.selectedId : "",
        answered: saved.answered,
        selectedId: saved.selectedId,
        correct: saved.correct,
        finished,
        progressPercent: finished ? 100 : Math.round((index / saved.questions.length) * 100),
        loading: false,
        summaryWords: finished ? [...new Map(saved.questions.map((question) => [question.id, question])).values()] : [],
      }, () => { if (finished) this.setupSessionGalaxy(); });
      this.sessionReady = true;
      return;
    }
    const dailyNew = loadSettings().dailyNew;
    const limit = this.targetId ? 1 : this.mode === "new"
      ? Math.max(0, dailyNew - getTodayNewWords(this.progress) + this.extraNew)
      : this.mode === "newOnly"
        ? Math.max(0, dailyNew - getTodayNewWords(this.progress) + this.extraNew)
      : 10;
    this.setData({
      mode: this.mode,
      sessionTitle: this.sessionTitle(),
    });
    const loadPlan = (this.mode === "new" || this.mode === "newOnly") && !this.targetId
      ? Promise.all([
        loadStudySet(this.progress, this.mode === "new" ? 120 : 0, "due"),
        loadStudySet(this.progress, limit, "new"),
      ]).then(([reviews, fresh]) => ({ reviews, fresh, source: fresh.source, choices: fresh.choices }))
      : loadStudySet(this.progress, limit, this.mode, this.targetId).then((studySet) => ({
        reviews: this.mode === "due" ? studySet : { words: [] },
        fresh: this.mode === "due" ? { words: [], choices: studySet.choices, source: studySet.source } : studySet,
        source: studySet.source,
        choices: studySet.choices,
      }));
    loadPlan.then((studySet) => {
      const settings = loadSettings();
      const attachCards = (words) => words.map((word) => ({ ...word, card: this.progress.cards[word.id] || null }));
      const reviews = attachCards(studySet.reviews.words || []);
      const fresh = attachCards(studySet.fresh.words || []);
      const questions = this.mode === "new" && !this.targetId
        ? buildStudySession(reviews, fresh, studySet.choices, settings.accent, settings)
        : buildSession(this.mode === "due" || this.mode === "review" ? reviews : fresh, studySet.choices, settings.accent, settings);
      const resolvedQuestions = questions.map((question) => ({ ...question, image: resolveMediaSource(question.image) }));
      this.questions = resolvedQuestions;
      this.setData({ questions: resolvedQuestions, total: resolvedQuestions.length, source: studySet.source, loading: false, emptySession: resolvedQuestions.length === 0 });
      this.progress = saveActiveSession(this.progress, {
        mode: this.mode,
        targetId: this.targetId,
        questions,
        index: 0,
        completed: 0,
        sessionCorrect: 0,
        answered: false,
        selectedId: "",
        correct: false,
      });
      this.sessionReady = true;
      this.showQuestion(0);
    }).catch(() => this.setData({ loading: false, loadError: true }));
  },

  onUnload() {
    this.unloaded = true;
    this.sessionGalaxyVisible = false;
    this.sessionGalaxy?.destroy();
    this.sessionGalaxy = null;
  },

  onShow() {
    this.sessionGalaxyVisible = true;
    this.setData({ themeClass: applyTheme() });
    if (this.data.finished) this.setupSessionGalaxy();
    if (this.sessionReady) this.syncSpellSetting();
  },

  onHide() {
    this.sessionGalaxyVisible = false;
    this.sessionGalaxy?.destroy();
    this.sessionGalaxy = null;
  },

  async syncSpellSetting() {
    const settings = loadSettings();
    if (settings.spell === this.spellEnabled) return;
    const wasEnabled = this.spellEnabled;
    this.spellEnabled = settings.spell;
    if (!wasEnabled || settings.spell || this.syncingSpellSetting) return;
    this.syncingSpellSetting = true;
    try {
      const catalog = await loadVocabulary();
      const choices = catalog.words.map((word) => ({ id: word.id, word: word.word, meaning: word.meaning }));
      const session = this.progress.session;
      if (!session || session.mode !== this.mode || session.targetId !== this.targetId) return;
      const startIndex = session.answered ? session.index + 1 : session.index;
      const questions = applySpellSetting(session.questions, false, choices, settings.accent, startIndex)
        .map((question) => ({ ...question, image: resolveMediaSource(question.image) }));
      if (questions === session.questions) return;
      this.questions = questions;
      this.progress = saveActiveSession(this.progress, { ...session, questions });
      const currentQuestion = questions[session.index] || null;
      this.setData({ questions, question: currentQuestion, total: questions.length });
      getApp().globalData.progress = this.progress;
    } catch (error) {
      console.warn("同步拼写设置失败", error);
    } finally {
      this.syncingSpellSetting = false;
    }
  },

  sessionTitle() {
    return this.mode === "review" ? "错题复习" : this.mode === "due" ? "到期复习" : this.mode === "newOnly" ? "新词学习" : this.targetId ? "单词练习" : "今日学习";
  },

  onShareAppMessage() {
    if (this.data.finished) {
      return { title: `我完成了一组「${this.data.sessionTitle}」，一起来学英语吧`, path: "/pages/today/index" };
    }
    return { title: "和我一起用宝拓开口说英语练词汇", path: "/pages/today/index" };
  },

  createPoster() {
    if (!this.data.finished) return;
    const date = new Date();
    sharePoster(this, {
      kind: "result",
      title: `${this.data.completed} 道练习完成`,
      subtitle: `${this.data.sessionTitle} · ${date.getMonth() + 1}月${date.getDate()}日`,
      primary: `答对 ${this.data.sessionCorrect} 道 · 正确率 ${this.data.sessionAccuracy}%`,
      secondary: "坚持学习，让每个单词都逐渐成为熟悉的朋友。",
      extra: "宝拓开口说英语 · 今日学习记录",
    });
  },

  showQuestion(index) {
    const questions = this.data.questions;
    if (index >= questions.length) {
      this.progress = saveActiveSession(this.progress, {
        ...this.progress.session,
        index,
        completed: this.data.completed,
        sessionCorrect: this.sessionCorrect || 0,
        answered: false,
        selectedId: "",
        correct: false,
      });
      this.setData({
        finished: true,
        question: null,
        progressPercent: 100,
        sessionCorrect: this.sessionCorrect || 0,
        sessionAccuracy: this.data.completed ? Math.round(((this.sessionCorrect || 0) / this.data.completed) * 100) : 0,
        summaryWords: [...new Map(questions.map((question) => [question.id, question])).values()],
      }, () => this.setupSessionGalaxy());
      return;
    }
    this.setData({
      index,
      question: questions[index],
      inputValue: "",
      spellHint: "",
      hintCount: 0,
      answered: false,
      selectedId: "",
      correct: false,
      progressPercent: Math.round((index / questions.length) * 100),
    });
    this.questionStartedAt = Date.now();
    this.progress = saveActiveSession(this.progress, {
      ...this.progress.session,
      index,
      completed: this.data.completed,
      sessionCorrect: this.sessionCorrect || 0,
      answered: false,
      selectedId: "",
      correct: false,
    });
    const question = questions[index];
    if ((question.mode === "listen" || question.mode === "listen-us" || question.mode === "intro") && loadSettings().autoplay) {
      const accent = loadSettings().accent;
      playAudio(accent === "us" ? (question.audioUs || question.audioUk) : (question.audioUk || question.audioUs));
    }
  },

  setupSessionGalaxy() {
    if (this.sessionGalaxy || !this.sessionGalaxyVisible || this.unloaded || !this.data.finished || typeof wx.createSelectorQuery !== "function") return;
    wx.createSelectorQuery().in(this).select("#session-galaxy-canvas").fields({ node: true, size: true }).exec((result) => {
      if (this.sessionGalaxy || !this.sessionGalaxyVisible || this.unloaded || !this.data.finished) return;
      const canvas = result?.[0]?.node;
      if (!canvas) return;
      const width = result[0].width;
      const height = result[0].height;
      const dpr = wx.getSystemInfoSync?.().pixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.getContext("2d")?.scale(dpr, dpr);
      const settings = loadSettings();
      this.sessionGalaxy = createSessionGalaxy(canvas, this.data.summaryWords, {
        width,
        height,
        onIgnite: (_point, index) => { if (settings.sfx && index < 12) playCue("ignite"); },
        onComplete: () => { if (settings.sfx) playAudio(`${AMBIENCE_BASE_URL}/voice-galaxy-lit.mp3`); },
      });
      this.sessionGalaxy?.start();
    });
  },

  chooseAnswer(event) {
    if (this.data.answered) return;
    const selectedId = event.currentTarget.dataset.id;
    const question = this.data.question;
    const correct = selectedId === question.answerId;
    this.submitResponse(selectedId, correct);
  },

  onSpellingInput(event) { this.setData({ inputValue: event.detail.value }); },

  revealSpellingHint() {
    const count = Math.min(this.data.hintCount + 1, Math.max(0, this.data.question.word.length - 1));
    this.setData({ hintCount: count, spellHint: `${this.data.question.word.slice(0, count)}${count ? "…" : ""}` });
    playCue("tap");
  },

  submitSpelling() {
    if (this.data.answered) return;
    const value = (this.data.inputValue || "").trim();
    if (!value) { wx.showToast({ title: "先输入单词拼写", icon: "none" }); return; }
    this.submitResponse(value, acceptsSpelling(value, this.data.question.word));
  },

  submitResponse(selectedId, correct) {
    if (this.data.answered) return;
    const question = this.data.question;
    const firstAttempt = !question.retry;
    const elapsed = Math.max(0, Date.now() - (this.questionStartedAt || Date.now()));
    const grade = gradeFor(correct, elapsed, question.mode, this.data.hintCount > 0);
    if (firstAttempt) this.progress = recordAnswer(this.progress, question.id, correct, undefined, grade, elapsed);
    if (firstAttempt && correct) this.sessionCorrect = (this.sessionCorrect || 0) + 1;
    const questions = firstAttempt && !correct
      ? queueRetry(this.data.questions, this.data.index)
      : this.data.questions;
    const completed = this.data.completed + (firstAttempt ? 1 : 0);
    this.questions = questions;
    getApp().globalData.progress = this.progress;
    this.progress = saveActiveSession(this.progress, {
      ...this.progress.session,
      questions,
      completed,
      sessionCorrect: this.sessionCorrect || 0,
      answered: true,
      selectedId,
      inputValue: question.mode === "spell" ? selectedId : this.data.inputValue,
      correct,
    });
    getApp().globalData.progress = this.progress;
    this.setData({
      answered: true,
      selectedId,
      correct,
      questions,
      total: questions.length,
      completed,
    });
    playCue(correct ? "correct" : "wrong");
  },

  nextQuestion() {
    this.showQuestion(this.data.index + 1);
  },

  replayIntro(event) {
    const accent = event.currentTarget.dataset.accent || loadSettings().accent;
    const question = this.data.question;
    playAudio(accent === "us" ? (question.audioUs || question.audioUk) : (question.audioUk || question.audioUs));
  },

  finish() {
    playCue("complete");
    this.progress = saveActiveSession(this.progress, null);
    getApp().globalData.progress = this.progress;
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.switchTab({ url: "/pages/today/index" });
  },

  backToHome() {
    this.progress = saveActiveSession(this.progress, null);
    getApp().globalData.progress = this.progress;
    wx.switchTab({ url: "/pages/today/index" });
  },

  replayQuestion(event) {
    const accent = event.currentTarget.dataset.accent;
    const question = this.data.question;
    playAudio(accent === "us" ? (question.audioUs || question.audioUk) : (question.audioUk || question.audioUs));
  },
});
