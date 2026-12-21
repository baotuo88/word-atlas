const { loadProgress } = require("../../services/progress");
const { loadVocabulary } = require("../../services/atlas");
const { playCue } = require("../../services/sfx");
const { playAudio } = require("../../services/audio");
const { loadSettings } = require("../../services/settings");
const { AMBIENCE_BASE_URL } = require("../../config");
const { sharePoster } = require("../../services/poster");
const { applyTheme } = require("../../services/theme");
const { searchAtlas } = require("../../core/search");
const { aimGalaxyView, chooseGalaxyTarget, findNearestGalaxyPoint, makeGalaxyPoints, projectGalaxyPoint } = require("../../core/galaxy");

const STATE_COLORS = { new: "#77869e", seen: "#91a9c6", learning: "#83d3cf", mastered: "#f1c77f" };
const FRAME_INTERVAL = 80;

Page({
  data: { loading: true, loadError: false, total: 0, lit: 0, motionEnabled: true, themeClass: "theme-dark", quickStar: null, focusQuery: "", focusWords: [], focusedId: "" },

  onShow() {
    this.visible = true;
    this.setData({ themeClass: applyTheme() });
    this.refreshField();
    this.startAnimation();
    if (this.voicePending && this.voiceTimer == null && loadSettings().sfx) {
      this.voiceTimer = setTimeout(() => {
        this.voiceTimer = null;
        if (!this.visible || this.unloaded) return;
        this.voicePending = false;
        this.playGalaxyVoice();
      }, 900);
    }
  },

  onShareAppMessage() {
    const { lit, total } = this.data;
    return {
      title: total ? `我的词汇星图已点亮 ${lit} / ${total} 颗星` : "来点亮你的词汇星图｜宝拓开口说英语",
      path: "/pages/galaxy/index",
    };
  },

  onLoad(options = {}) {
    let focusQuery = String(options.q || "");
    try { focusQuery = decodeURIComponent(focusQuery); } catch (_) {}
    this.setData({ focusQuery: focusQuery.trim() });
    this.view = { yaw: 0.25, pitch: 0.18, zoom: 1, width: 0, height: 0, radius: 0 };
    this.drag = null;
    this.motionTime = 0;
    this.flyTimer = null;
    this.visible = false;
    this.voicePending = true;
    return this.loadField();
  },

  onHide() {
    this.visible = false;
    this.drag = null;
    this.stopAnimation();
    if (this.flyTimer != null) clearTimeout(this.flyTimer);
    this.flyTimer = null;
    if (this.voiceTimer != null) clearTimeout(this.voiceTimer);
    this.voiceTimer = null;
  },

  onUnload() {
    this.unloaded = true;
    this.onHide();
    this.canvas = null;
    this.context = null;
    this.projectedField = null;
  },

  onReady() {
    wx.createSelectorQuery().in(this).select("#galaxy-canvas").fields({ node: true, size: true, rect: true }).exec((result) => {
      if (this.unloaded) return;
      const canvas = result?.[0]?.node;
      if (!canvas) { this.setData({ loading: false }); return; }
      const { width, height, left, top } = result[0];
      const dpr = wx.getSystemInfoSync().pixelRatio || 1;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      this.canvas = canvas;
      this.context = canvas.getContext("2d");
      this.context.scale(dpr, dpr);
      this.rect = { left, top };
      this.view.width = width;
      this.view.height = height;
      this.view.radius = Math.min(width, height) * 0.43;
      this.autoFocusSearch();
      this.drawField();
      this.startAnimation();
    });
  },

  async loadField() {
    if (this.loadingField || this.unloaded) return;
    this.loadingField = true;
    this.setData({ loading: true, loadError: false });
    try {
      const catalog = await loadVocabulary();
      if (this.unloaded) return;
      this.words = catalog.words || [];
      const focusWords = this.data.focusQuery ? searchAtlas(this.words, this.data.focusQuery, 5).map(({ id, word, meaning }) => ({ id, word, meaning: meaning || "" })) : [];
      this.setData({ focusWords });
      this.refreshField();
    } catch (error) {
      if (this.unloaded) return;
      console.warn("加载词汇星图失败", error);
      this.setData({ loading: false, loadError: true });
      wx.showToast({ title: "星图加载失败，请检查词库", icon: "none" });
    } finally {
      this.loadingField = false;
    }
  },

  refreshField() {
    if (!this.words || this.unloaded) return;
    this.points = makeGalaxyPoints(this.words, loadProgress());
    this.projectedField = null;
    this.setData({ total: this.points.length, lit: this.points.filter((point) => point.state !== "new").length, loading: false, loadError: false });
    this.autoFocusSearch();
    this.drawField();
    this.startAnimation();
  },

  autoFocusSearch() {
    if (this.autoFocusedId || !this.visible || !this.context || this.unloaded) return;
    const target = this.points?.find((point) => point.id === this.data.focusWords[0]?.id);
    if (!target) return;
    this.autoFocusedId = target.id;
    this.setData({ focusedId: target.id });
    this.flyToPoint(target);
  },

  focusStar(event) {
    const id = event.currentTarget.dataset.id;
    if (!this.data.focusWords.some((word) => word.id === id)) return;
    const target = this.points?.find((point) => point.id === id);
    if (!target) return;
    this.setData({ focusedId: id });
    this.flyToPoint(target);
  },

  startAnimation() {
    if (!this.visible || this.unloaded || !this.data.motionEnabled || !this.context || !this.points?.length || this.animationTimer != null) return;
    this.lastFrameTime = Date.now();
    const frame = () => {
      this.animationTimer = null;
      if (!this.visible || this.unloaded || !this.data.motionEnabled) return;
      const now = Date.now();
      this.motionTime += Math.max(0, Math.min(0.2, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;
      this.drawField();
      this.animationTimer = setTimeout(frame, FRAME_INTERVAL);
    };
    this.animationTimer = setTimeout(frame, FRAME_INTERVAL);
  },

  stopAnimation() {
    if (this.animationTimer != null) clearTimeout(this.animationTimer);
    this.animationTimer = null;
  },

  toggleMotion() {
    this.setData({ motionEnabled: !this.data.motionEnabled }, () => {
      if (this.data.motionEnabled) this.startAnimation();
      else this.stopAnimation();
    });
    playCue("tap");
  },

  drawField() {
    if (!this.visible || this.unloaded || !this.context || !this.points) return;
    const { width, height } = this.view;
    const ctx = this.context;
    const time = this.motionTime;
    const breath = 1 + Math.sin(time * 0.65) * 0.055;
    ctx.clearRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width / 2, height / 2, 4, width / 2, height / 2, this.view.radius * 1.15 * breath);
    glow.addColorStop(0, `rgba(41,58,83,${0.5 + Math.sin(time * 0.4) * 0.04})`);
    glow.addColorStop(1, "rgba(12,20,33,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    // Cache projection and depth sorting until the camera or learning states change.
    const projectionKey = [this.view.yaw, this.view.pitch, this.view.zoom, width, height, this.view.radius].join(",");
    if (!this.projectedField || this.projectedField.points !== this.points || this.projectedField.key !== projectionKey) {
      this.projectedField = {
        points: this.points,
        key: projectionKey,
        stars: this.points.map((point, index) => ({ point, phase: index * 2.399963, speed: 1 + (index % 13) * 0.13, ...projectGalaxyPoint(point, this.view) })).sort((a, b) => b.depth - a.depth),
      };
    }
    for (const star of this.projectedField.stars) {
      const depthAlpha = Math.max(0.2, Math.min(1, 0.55 + star.depth * 0.55));
      const twinkle = 0.82 + Math.sin(time * star.speed + star.phase) * 0.18;
      const learned = star.point.state !== "new";
      const pulse = learned ? 1 + Math.sin(time * 0.6 + star.phase) * 0.07 : 0.94 + twinkle * 0.06;
      const radius = Math.max(0.65, (star.point.state === "mastered" ? 2.1 : 1.25) * star.scale * pulse);
      ctx.globalAlpha = depthAlpha * (learned ? 0.75 + twinkle * 0.25 : twinkle);
      ctx.beginPath();
      ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = STATE_COLORS[star.point.state];
      ctx.fill();
      if (star.point.id === this.data.focusedId) {
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(star.x, star.y, radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = "#f1c77f";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.globalAlpha = depthAlpha * (learned ? 0.75 + twinkle * 0.25 : twinkle);
      }
      if (star.point.state === "mastered" && radius > 1.3) {
        ctx.beginPath();
        ctx.arc(star.x, star.y, radius * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(241,199,127,.12)";
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4 * breath, 0, Math.PI * 2);
    ctx.fillStyle = "#f3d49f";
    ctx.shadowColor = "rgba(243,212,159,.9)";
    ctx.shadowBlur = 18 * breath;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.draw?.();
  },

  touchStart(event) {
    const touch = event.touches?.[0];
    if (!touch) return;
    this.drag = { x: touch.clientX, y: touch.clientY, startX: touch.clientX, startY: touch.clientY, moved: false };
  },

  touchMove(event) {
    const touch = event.touches?.[0];
    if (!touch || !this.drag) return;
    const dx = touch.clientX - this.drag.x;
    const dy = touch.clientY - this.drag.y;
    this.drag.x = touch.clientX;
    this.drag.y = touch.clientY;
    if (Math.hypot(touch.clientX - this.drag.startX, touch.clientY - this.drag.startY) > 8) this.drag.moved = true;
    this.view.yaw += dx * 0.008;
    this.view.pitch = Math.max(-1.35, Math.min(1.35, this.view.pitch + dy * 0.008));
    this.drawField();
  },

  touchEnd(event) {
    if (!this.drag) return;
    const drag = this.drag;
    this.drag = null;
    if (drag.moved || !this.points || !this.rect) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    const x = touch.clientX - this.rect.left;
    const y = touch.clientY - this.rect.top;
    const point = findNearestGalaxyPoint(this.points, this.view, x, y, 22);
    if (point) {
      playCue("fly");
      const entry = this.words.find((word) => word.id === point.id);
      this.setData({ quickStar: entry ? { id: entry.id, word: entry.word, meaning: entry.meaning || "", topic: entry.topic || point.topic || "" } : { id: point.id, word: point.word, meaning: "", topic: point.topic || "" } });
    }
  },

  touchCancel() { this.drag = null; },

  closeQuickStar() { this.setData({ quickStar: null }); },
  stopQuickStarTap() {},
  openQuickStar() {
    const point = this.data.quickStar;
    if (!point?.id) return;
    this.setData({ quickStar: null });
    wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(point.id)}` });
  },

  zoomIn() { this.view.zoom = Math.min(2.2, this.view.zoom * 1.2); this.drawField(); playCue("tap"); },
  zoomOut() { this.view.zoom = Math.max(0.55, this.view.zoom / 1.2); this.drawField(); playCue("tap"); },
  resetView() { this.view.yaw = 0.25; this.view.pitch = 0.18; this.view.zoom = 1; this.drawField(); playCue("fly"); },

  flyToLitStar() {
    const target = chooseGalaxyTarget(this.points);
    if (!target) return;
    this.setData({ focusedId: target.id });
    this.flyToPoint(target);
  },

  flyToPoint(target) {
    if (this.flyTimer != null) clearTimeout(this.flyTimer);
    const start = { ...this.view };
    const goal = aimGalaxyView(target, start);
    const yawDelta = Math.atan2(Math.sin(goal.yaw - start.yaw), Math.cos(goal.yaw - start.yaw));
    const started = Date.now();
    const duration = 480;
    const animate = () => {
      if (!this.visible || this.unloaded) { this.flyTimer = null; return; }
      const progress = Math.min(1, (Date.now() - started) / duration);
      const eased = 1 - (1 - progress) ** 3;
      this.view = {
        ...this.view,
        yaw: start.yaw + yawDelta * eased,
        pitch: start.pitch + (goal.pitch - start.pitch) * eased,
        zoom: start.zoom + (goal.zoom - start.zoom) * eased,
      };
      this.drawField();
      this.flyTimer = progress < 1 ? setTimeout(animate, 16) : null;
    };
    animate();
    playCue("fly");
    wx.showToast({ title: `飞到「${target.word}」`, icon: "none", duration: 1200 });
  },

  playGalaxyVoice() {
    playAudio(`${AMBIENCE_BASE_URL}/voice-galaxy-hello.mp3`);
  },

  createPoster() {
    const { lit, total } = this.data;
    sharePoster(this, {
      kind: "result",
      title: "我的词汇星图",
      subtitle: `${lit} / ${total} 颗星已点亮`,
      primary: "拖动旋转星空，继续点亮新的词汇",
      secondary: "每学会一个词，就点亮一颗星。",
      extra: "宝拓开口说英语 · Word Atlas",
    });
  },
});
