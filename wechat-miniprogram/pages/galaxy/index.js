const { loadProgress } = require("../../services/progress");
const { loadVocabulary } = require("../../services/atlas");
const { playCue } = require("../../services/sfx");
const { playAudio } = require("../../services/audio");
const { loadSettings } = require("../../services/settings");
const { AMBIENCE_BASE_URL } = require("../../config");
const { sharePoster } = require("../../services/poster");
const { applyTheme } = require("../../services/theme");
const { findNearestGalaxyPoint, makeGalaxyPoints, projectGalaxyPoint } = require("../../core/galaxy");

const STATE_COLORS = { new: "#77869e", seen: "#91a9c6", learning: "#83d3cf", mastered: "#f1c77f" };

Page({
  data: { loading: true, total: 0, lit: 0, themeClass: "theme-dark" },

  onShow() { this.setData({ themeClass: applyTheme() }); },

  onShareAppMessage() {
    const { lit, total } = this.data;
    return {
      title: total ? `我的词汇星图已点亮 ${lit} / ${total} 颗星` : "来点亮你的词汇星图｜宝拓开口说英语",
      path: "/pages/galaxy/index",
    };
  },

  onLoad() {
    this.view = { yaw: 0.25, pitch: 0.18, zoom: 1, width: 0, height: 0, radius: 0 };
    this.drag = null;
    if (loadSettings().sfx) {
      this.voiceTimer = setTimeout(() => this.playGalaxyVoice(), 900);
    }
    this.loadField();
  },

  onUnload() {
    if (this.voiceTimer) clearTimeout(this.voiceTimer);
  },

  onReady() {
    wx.createSelectorQuery().in(this).select("#galaxy-canvas").fields({ node: true, size: true, rect: true }).exec((result) => {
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
      this.drawField();
    });
  },

  async loadField() {
    try {
      const [catalog, progress] = await Promise.all([loadVocabulary(), Promise.resolve(loadProgress())]);
      this.points = makeGalaxyPoints(catalog.words || [], progress);
      this.setData({ total: this.points.length, lit: new Set([...(progress.seenIds || []), ...(progress.knownIds || [])]).size, loading: false });
      this.drawField();
    } catch (error) {
      console.warn("加载词汇星图失败", error);
      this.setData({ loading: false });
      wx.showToast({ title: "星图加载失败，请检查词库", icon: "none" });
    }
  },

  drawField() {
    if (!this.context || !this.points) return;
    const { width, height } = this.view;
    const ctx = this.context;
    ctx.clearRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width / 2, height / 2, 4, width / 2, height / 2, this.view.radius * 1.15);
    glow.addColorStop(0, "rgba(41,58,83,.54)");
    glow.addColorStop(1, "rgba(12,20,33,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);
    const projected = this.points.map((point, index) => ({ point, index, ...projectGalaxyPoint(point, this.view) })).sort((a, b) => a.depth - b.depth);
    for (const star of projected) {
      const depthAlpha = Math.max(0.2, Math.min(1, 0.55 + star.depth * 0.55));
      const radius = Math.max(0.65, (star.point.state === "mastered" ? 2.1 : 1.25) * star.scale);
      ctx.globalAlpha = depthAlpha;
      ctx.beginPath();
      ctx.arc(star.x, star.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = STATE_COLORS[star.point.state];
      ctx.fill();
      if (star.point.state === "mastered" && radius > 1.3) {
        ctx.beginPath();
        ctx.arc(star.x, star.y, radius * 2.8, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(241,199,127,.12)";
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f3d49f";
    ctx.shadowColor = "rgba(243,212,159,.9)";
    ctx.shadowBlur = 18;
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
    if (drag.moved || !this.points) return;
    const touch = event.changedTouches?.[0];
    if (!touch) return;
    const x = touch.clientX - this.rect.left;
    const y = touch.clientY - this.rect.top;
    const point = findNearestGalaxyPoint(this.points, this.view, x, y, 22);
    if (point) {
      playCue("fly");
      wx.navigateTo({ url: `/pages/word/index?id=${encodeURIComponent(point.id)}` });
    }
  },

  touchCancel() { this.drag = null; },

  zoomIn() { this.view.zoom = Math.min(2.2, this.view.zoom * 1.2); this.drawField(); playCue("tap"); },
  zoomOut() { this.view.zoom = Math.max(0.55, this.view.zoom / 1.2); this.drawField(); playCue("tap"); },
  resetView() { this.view.yaw = 0.25; this.view.pitch = 0.18; this.view.zoom = 1; this.drawField(); playCue("fly"); },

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
