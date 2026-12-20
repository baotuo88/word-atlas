const { makeGalaxyPoints, projectGalaxyPoint } = require("../core/galaxy");

const FRAME_INTERVAL = 64;
const IGNITE_DELAY = 180;

function createSessionGalaxy(canvas, words, options = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  const context = canvas.getContext("2d");
  if (!context) return null;
  const width = Math.max(1, Number(options.width) || 280);
  const height = Math.max(1, Number(options.height) || 140);
  const schedule = options.schedule || ((callback, delay) => setTimeout(callback, delay));
  const cancel = options.cancel || ((timer) => clearTimeout(timer));
  const now = options.now || (() => Date.now());
  const onIgnite = typeof options.onIgnite === "function" ? options.onIgnite : () => {};
  const onComplete = typeof options.onComplete === "function" ? options.onComplete : () => {};
  const uniqueWords = [...new Map((words || []).filter((word) => word?.id).map((word) => [word.id, word])).values()];
  const points = makeGalaxyPoints(uniqueWords, {});
  const view = { width, height, radius: Math.min(width, height) * 0.36, yaw: 0.2, pitch: 0.22, zoom: 1 };
  const projected = points.map((point, index) => ({
    point,
    phase: index * 2.399963,
    ...projectGalaxyPoint(point, view),
  }));
  let timer = null;
  let frameCount = 0;
  let destroyed = false;
  let finished = false;
  let startedAt = 0;

  function draw() {
    if (destroyed) return;
    const elapsed = Math.max(0, now() - startedAt);
    const readyCount = Math.min(points.length, Math.max(0, Math.floor((elapsed - 360) / IGNITE_DELAY) + 1));
    while (frameCount < readyCount) {
      onIgnite(points[frameCount], frameCount);
      frameCount += 1;
    }
    context.clearRect(0, 0, width, height);
    const glow = context.createRadialGradient(width / 2, height / 2, 2, width / 2, height / 2, view.radius * 1.8);
    glow.addColorStop(0, "rgba(59,83,111,.42)");
    glow.addColorStop(1, "rgba(21,34,56,0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
    for (const [index, star] of projected.entries()) {
      const lit = index < frameCount;
      const twinkle = 0.85 + Math.sin(elapsed / 520 + star.phase) * 0.15;
      context.globalAlpha = (lit ? 0.9 : 0.32) * twinkle;
      context.beginPath();
      context.arc(star.x, star.y, Math.max(0.8, (lit ? 2.3 : 1.2) * star.scale), 0, Math.PI * 2);
      context.fillStyle = lit ? "#f1c77f" : "#91a4bd";
      context.fill();
      if (lit) {
        context.beginPath();
        context.arc(star.x, star.y, 4.5 * star.scale, 0, Math.PI * 2);
        context.fillStyle = "rgba(241,199,127,.12)";
        context.fill();
      }
    }
    context.globalAlpha = 1;
    context.beginPath();
    context.arc(width / 2, height / 2, 2.5, 0, Math.PI * 2);
    context.fillStyle = "#f3d49f";
    context.fill();
    context.draw?.();

    if (frameCount >= points.length) {
      if (!finished) {
        finished = true;
        onComplete();
      }
      return;
    }
    timer = schedule(draw, FRAME_INTERVAL);
  }

  function start() {
    if (destroyed || timer != null || finished || !points.length) return;
    startedAt = now();
    timer = schedule(() => {
      timer = null;
      draw();
    }, FRAME_INTERVAL);
  }

  function destroy() {
    destroyed = true;
    if (timer != null) cancel(timer);
    timer = null;
    context.clearRect(0, 0, width, height);
  }

  return { start, destroy, getCount: () => points.length, isFinished: () => finished };
}

module.exports = { createSessionGalaxy };
