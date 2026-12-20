const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

function buildPracticePool(source, catalog, progress, startLevel = "all") {
  const byId = new Map((catalog || []).map((word) => [word.id, word]));
  if (source === "recent") {
    return Object.entries(progress?.cards || {})
      .sort((left, right) => (Number(right[1]?.lastReview ?? right[1]?.last) || 0) - (Number(left[1]?.lastReview ?? left[1]?.last) || 0))
      .map(([id]) => byId.get(id))
      .filter(Boolean);
  }
  if (source === "mistakes") return (progress?.incorrectIds || []).map((id) => byId.get(id)).filter(Boolean);
  if (source === "saved") return (progress?.favoriteIds || []).map((id) => byId.get(id)).filter(Boolean);
  const startIndex = LEVELS.indexOf(startLevel);
  return (catalog || [])
    .filter((word) => startIndex < 0 || LEVELS.indexOf(word.cefr) >= startIndex)
    .slice(0, 400);
}

module.exports = { buildPracticePool };
