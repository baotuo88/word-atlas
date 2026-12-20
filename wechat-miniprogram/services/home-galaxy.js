const { projectGalaxyPoint } = require("../core/galaxy");

const COLORS = {
  new: "#91a4bd",
  learning: "#83d3cf",
  mastered: "#f1c77f",
  highlight: "#f8d58f",
};
const FRAME_INTERVAL = 64;

function samplePoints(points, limit) {
  if (!Array.isArray(points) || points.length <= limit) return points || [];
  const step = points.length / limit;
  return Array.from({ length: limit }, (_, index) => points[Math.floor(index * step)]);
}

function createHomeGalaxyPreview(canvas, options = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  const width = Math.max(1, Number(options.width) || 205);
  const height = Math.max(1, Number(options.height) || 196);
  const context = canvas.getContext("2d");
  if (!context) return null;
  const schedule = options.schedule || ((callback, delay) => setTimeout(callback, delay));
  const cancel = options.cancel || ((timer) => clearTimeout(timer));
  const maxPoints = Math.max(60, Math.min(900, Math.round(options.maxPoints || 520)));
  const view = {
    width,
    height,
    radius: Math.min(width, height) * 0.46,
    yaw: 0.42,
    pitch: 0.25,
    zoom: 1.04,
  };
  let points = samplePoints(options.points || [], maxPoints);
  let timer = null;
  let destroyed = false;
  let running = false;
  let time = 0;
  let lastTime = Date.now();

  function draw() {
    if (destroyed) return;
    const now = Date.now();
    time += Math.max(0, Math.min(0.2, (now - lastTime) / 1000));
    lastTime = now;
    view.yaw += 0.006;
    context.clearRect(0, 0, width, height);
    const glow = context.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, view.radius * 1.2);
    glow.addColorStop(0, "rgba(59,83,111,.58)");
    glow.addColorStop(1, "rgba(21,34,56,0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    const projected = points.map((point, index) => ({
      point,
      phase: index * 2.399963,
      ...projectGalaxyPoint(point, view),
    })).sort((a, b) => a.depth - b.depth);
    for (const star of projected) {
      const twinkle = 0.78 + Math.sin(time * (1 + (star.phase % 3) * 0.15) + star.phase) * 0.22;
      const radius = Math.max(0.45, (star.point.highlight ? 1.85 : star.point.state === "mastered" ? 1.55 : 0.85) * star.scale * (0.94 + twinkle * 0.08));
      const alpha = Math.max(0.18, Math.min(1, 0.52 + star.depth * 0.45)) * (star.point.highlight ? 0.92 + twinkle * 0.08 : 0.72 + twinkle * 0.28);
      context.globalAlpha = alpha;
      context.beginPath();
      context.arc(star.x, star.y, radius, 0, Math.PI * 2);
      context.fillStyle = COLORS[star.point.highlight ? "highlight" : star.point.state] || COLORS.new;
      context.fill();
      if (star.point.highlight && radius > 1) {
        context.beginPath();
        context.arc(star.x, star.y, radius * 2.7, 0, Math.PI * 2);
        context.fillStyle = "rgba(248,213,143,.12)";
        context.fill();
      }
    }
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(width / 2, height / 2, 2.4 + Math.sin(time * 0.7) * 0.25, 0, Math.PI * 2);
    context.fillStyle = "#f3d49f";
    context.shadowColor = "rgba(243,212,159,.9)";
    context.shadowBlur = 10;
    context.fill();
    context.shadowBlur = 0;
    context.draw?.();
    if (running && !destroyed && timer == null) timer = schedule(draw, FRAME_INTERVAL);
  }

  function start() {
    if (destroyed || running) return;
    running = true;
    lastTime = Date.now();
    timer = schedule(() => {
      timer = null;
      draw();
    }, FRAME_INTERVAL);
  }

  function stop() {
    running = false;
    if (timer != null) cancel(timer);
    timer = null;
  }

  function setPoints(nextPoints) {
    points = samplePoints(nextPoints || [], maxPoints);
    draw();
  }

  function destroy() {
    stop();
    destroyed = true;
    context.clearRect(0, 0, width, height);
  }

  setPoints(points);
  return { start, stop, setPoints, destroy, draw, getPointCount: () => points.length, isRunning: () => running };
}

module.exports = { createHomeGalaxyPreview, samplePoints };
