const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function makeGalaxyPoints(words, progress = {}) {
  const topicCounts = new Map();
  for (const word of words || []) topicCounts.set(word.topic || "", (topicCounts.get(word.topic || "") || 0) + 1);
  const topicOffsets = new Map();
  const seen = new Set(progress.seenIds || []);
  const known = new Set(progress.knownIds || []);
  const cards = progress.cards || {};
  return (words || []).map((word, index) => {
    const topic = word.topic || "";
    const count = topicCounts.get(topic) || 1;
    const localIndex = topicOffsets.get(topic) || 0;
    topicOffsets.set(topic, localIndex + 1);
    const band = (localIndex + 0.5) / count;
    const topicIndex = [...topicCounts.keys()].indexOf(topic);
    const centerYaw = topicIndex * GOLDEN_ANGLE;
    const latitude = (band - 0.5) * 1.25;
    const longitude = localIndex * GOLDEN_ANGLE + centerYaw;
    const radius = 0.42 + ((index * 37) % 19) / 100;
    const state = known.has(word.id) ? "mastered" : cards[word.id] || seen.has(word.id) ? "learning" : "new";
    return {
      id: word.id,
      word: word.word,
      topic,
      x: Math.cos(latitude) * Math.cos(longitude) * radius,
      y: Math.sin(latitude) * radius,
      z: Math.cos(latitude) * Math.sin(longitude) * radius,
      state,
    };
  });
}

function projectGalaxyPoint(point, view) {
  const yaw = view.yaw || 0;
  const pitch = view.pitch || 0;
  const zoom = view.zoom || 1;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const x1 = point.x * cosYaw - point.z * sinYaw;
  const z1 = point.x * sinYaw + point.z * cosYaw;
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  const y2 = point.y * cosPitch - z1 * sinPitch;
  const z2 = point.y * sinPitch + z1 * cosPitch;
  const perspective = 2.2 / (2.2 + z2);
  return {
    x: view.width / 2 + x1 * view.radius * zoom * perspective,
    y: view.height / 2 + y2 * view.radius * zoom * perspective,
    depth: z2,
    scale: perspective,
  };
}

function findNearestGalaxyPoint(points, view, x, y, maxDistance = 24) {
  let nearest = null;
  let distance = maxDistance;
  for (const point of points || []) {
    const projected = projectGalaxyPoint(point, view);
    const current = Math.hypot(projected.x - x, projected.y - y);
    if (current < distance) { nearest = point; distance = current; }
  }
  return nearest;
}

module.exports = { findNearestGalaxyPoint, makeGalaxyPoints, projectGalaxyPoint };
