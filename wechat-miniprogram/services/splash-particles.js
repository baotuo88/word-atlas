const FRAME_INTERVAL = 32;
const PALETTE = [
  [243, 236, 223],
  [230, 180, 87],
  [229, 124, 90],
  [151, 184, 142],
  [143, 178, 204],
];

function ease(value) {
  const t = Math.max(0, Math.min(1, value));
  return 1 - Math.pow(1 - t, 3);
}

function addRing(targets, cx, cy, radius, count, start = 0) {
  for (let index = 0; index < count; index += 1) {
    const angle = start + (index / count) * Math.PI * 2;
    targets.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
}

function addLine(targets, x1, y1, x2, y2, count) {
  for (let index = 0; index < count; index += 1) {
    const ratio = count === 1 ? 0 : index / (count - 1);
    targets.push({ x: x1 + (x2 - x1) * ratio, y: y1 + (y2 - y1) * ratio });
  }
}

function addGlyph(targets, glyph, left, top, scale) {
  for (let row = 0; row < glyph.length; row += 1) {
    for (let column = 0; column < glyph[row].length; column += 1) {
      if (glyph[row][column] !== "1") continue;
      const x = left + column * scale;
      const y = top + row * scale;
      targets.push({ x: x + scale * 0.36, y: y + scale * 0.36 });
    }
  }
}

const WORDMARK = {
  W: ["10001", "10001", "10001", "10101", "10101", "10101", "01010"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
};

function addWordmark(targets, centerX, top, scale) {
  const letters = "WORD ATLAS";
  const advance = scale * 6.2;
  let x = centerX - (letters.length * advance - scale * 1.2) / 2;
  for (const letter of letters) {
    if (letter !== " ") addGlyph(targets, WORDMARK[letter], x, top, scale);
    x += advance;
  }
}

/** Build deterministic particle targets around the splash logo and wordmark. */
function makeSplashTargets(width, height, count = 320) {
  const targets = [];
  const unit = Math.max(3, Math.min(width, height) / 92);
  const cx = width / 2;
  const compassY = height * 0.24;
  addRing(targets, cx, compassY, unit * 8.2, 44, Math.PI / 4);
  addLine(targets, cx, compassY - unit * 6.2, cx, compassY + unit * 6.2, 22);
  addLine(targets, cx - unit * 5.3, compassY, cx + unit * 5.3, compassY, 20);
  addGlyph(targets, ["11110", "10001", "11110", "10001", "11110", "00100", "01010"], cx - unit * 8, compassY + unit * 11, unit);
  addGlyph(targets, ["00100", "11111", "10101", "00100", "01110", "10101", "00100"], cx + unit * 1.3, compassY + unit * 11, unit);
  const wordmarkY = compassY + unit * 23;
  addWordmark(targets, cx, wordmarkY, unit * 0.72);

  const seed = targets.slice();
  let index = 0;
  while (targets.length < count) {
    const base = seed[index % seed.length] || { x: cx, y: compassY };
    const angle = index * 2.399963;
    const spread = (index % 9) * 0.45;
    targets.push({ x: base.x + Math.cos(angle) * spread, y: base.y + Math.sin(angle) * spread });
    index += 1;
  }
  return targets.slice(0, count);
}

function pickColor(index) {
  return PALETTE[index % PALETTE.length];
}

function createSplashParticleField(canvas, options = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  const width = Math.max(1, Number(options.width) || 320);
  const height = Math.max(1, Number(options.height) || 640);
  const count = Math.max(48, Math.min(520, Math.round(options.count || 320)));
  const context = canvas.getContext("2d");
  if (!context) return null;
  const schedule = options.schedule || ((callback, delay) => setTimeout(callback, delay));
  const cancel = options.cancel || ((timer) => clearTimeout(timer));
  const random = options.random || Math.random;
  const targets = makeSplashTargets(width, height, count);
  const centerX = width / 2;
  const centerY = height * 0.24;
  const particles = targets.map((target, index) => {
    const startX = -width * 0.1 + random() * width * 1.2;
    const startY = -height * 0.1 + random() * height * 1.2;
    return {
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: target.x + (random() - 0.5) * 1.4,
      targetY: target.y + (random() - 0.5) * 1.4,
      vx: 0,
      vy: 0,
      radius: 0.7 + random() * 1.4,
      delay: random() * 0.45,
      phase: random() * Math.PI * 2,
      color: pickColor(index),
    };
  });
  let phase = "gather";
  let elapsed = 0;
  let lastTime = Date.now();
  let timer = null;
  let destroyed = false;
  let openedAt = 0;

  function draw() {
    if (destroyed) return;
    const now = Date.now();
    const delta = Math.max(0, Math.min(0.08, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += delta;
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    for (const particle of particles) {
      if (phase === "open") {
        particle.x += particle.vx;
        particle.y += particle.vy;
        particle.vx *= 0.985;
        particle.vy = particle.vy * 0.985 + 0.04;
      } else {
        const progress = ease((elapsed - 0.08 - particle.delay) / 1.7);
        const swirl = (1 - progress) * (18 + particle.phase * 5);
        const angle = (1 - progress) * 3.2 + particle.phase;
        particle.x = particle.startX + (particle.targetX - particle.startX) * progress + Math.cos(angle) * swirl;
        particle.y = particle.startY + (particle.targetY - particle.startY) * progress + Math.sin(angle) * swirl;
        if (progress >= 1) {
          particle.x += Math.sin(elapsed * 2 + particle.phase) * 0.35;
          particle.y += Math.cos(elapsed * 1.7 + particle.phase) * 0.35;
        }
      }
      const fade = phase === "open" ? Math.max(0, 1 - Math.max(0, elapsed - openedAt) / 1.1) : 1;
      const twinkle = 0.75 + 0.25 * Math.sin(elapsed * 3 + particle.phase * 3);
      const alpha = twinkle * fade;
      const [red, green, blue] = particle.color;
      context.fillStyle = `rgba(${red},${green},${blue},${alpha})`;
      context.fillRect(particle.x - particle.radius / 2, particle.y - particle.radius / 2, particle.radius, particle.radius);
    }
    context.globalCompositeOperation = "source-over";
    if (!destroyed) timer = schedule(draw, FRAME_INTERVAL);
  }

  function start() {
    if (destroyed || timer != null) return;
    lastTime = Date.now();
    timer = schedule(() => {
      timer = null;
      draw();
    }, FRAME_INTERVAL);
  }

  function open() {
    if (destroyed || phase === "open") return;
    phase = "open";
    elapsed = 0;
    openedAt = elapsed;
    for (const particle of particles) {
      const dx = particle.x - centerX;
      const dy = particle.y - centerY;
      const distance = Math.hypot(dx, dy) || 1;
      const speed = 4 + random() * 9;
      particle.vx = (dx / distance) * speed + (random() - 0.5) * 3;
      particle.vy = (dy / distance) * speed + (random() - 0.5) * 3 - 1;
    }
    start();
  }

  function stop() {
    if (timer != null) cancel(timer);
    timer = null;
  }

  function destroy() {
    stop();
    destroyed = true;
    context.clearRect(0, 0, width, height);
  }

  start();
  return { count: particles.length, targets, start, open, stop, destroy, getPhase: () => phase };
}

module.exports = { createSplashParticleField, makeSplashTargets };
