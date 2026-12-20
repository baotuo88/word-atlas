const CEFR_RANK = { A1: 0, A2: 1, B1: 2, B2: 3, C1: 4, C2: 5 };

function hashSeed(value) {
  let hash = 2166136261;
  const text = String(value || "");
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  }
  return hash >>> 0;
}

function cefrRank(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  return CEFR_RANK[String(value || "").trim().toUpperCase()] ?? -1;
}

function hasImage(word) {
  return Boolean((Number(word?.media) & 1) || word?.image);
}

function selectDailyWord(words, day) {
  const all = Array.isArray(words) ? words.filter(Boolean) : [];
  if (!all.length) return null;
  const pool = all.filter((word) => cefrRank(word.cefr) >= CEFR_RANK.B1 && hasImage(word));
  const list = pool.length ? pool : all;
  const index = hashSeed(day) % list.length;
  return list[index] || null;
}

module.exports = { cefrRank, hasImage, hashSeed, selectDailyWord };
