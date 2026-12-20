const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const LEVEL_NAMES = ["入门", "基础", "进阶", "中高", "高级", "精通"];
const BAND_WEIGHTS = [0.1, 0.13, 0.18, 0.24, 0.21, 0.14];

function shuffle(items, seed) {
  const out = items.slice();
  let state = (seed >>> 0) || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    const j = Math.floor((state / 0x100000000) * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function pickPlacementWords(words, seed) {
  const grouped = LEVELS.map((level) => words.filter((word) => word.cefr === level));
  const output = [];
  grouped.forEach((pool, level) => {
    const sorted = pool.slice().sort((a, b) => {
      const score = (word) => (/^[A-Za-z]{3,14}$/.test(word.word) ? 4 : 0)
        + (word.media & 1 ? 2 : 0) + (word.ipa ? 1 : 0) + (word.meaning ? 1 : 0);
      return score(b) - score(a);
    });
    const picked = [];
    const topics = new Set();
    for (const word of shuffle(sorted, seed + (level + 1) * 7919)) {
      if (picked.length >= 3) break;
      if (topics.has(word.topic)) continue;
      picked.push(word);
      topics.add(word.topic);
    }
    if (picked.length < 3) {
      for (const word of shuffle(sorted, seed + (level + 1) * 7919 + 31)) {
        if (picked.length >= 3) break;
        if (!picked.some((item) => item.id === word.id)) picked.push(word);
      }
    }
    output.push(...shuffle(picked, seed + level * 37));
  });
  return output;
}

function scorePlacement(words, answers, totalWords) {
  const levels = LEVELS.map((code, index) => ({ code, name: LEVEL_NAMES[index], count: 0, know: 0, fuzzy: 0, unknown: 0, mastery: 0 }));
  words.forEach((word, index) => {
    const bucket = levels[Math.max(0, LEVELS.indexOf(word.cefr))];
    const answer = answers[index] || "unknown";
    bucket.count += 1;
    if (answer === "know") bucket.know += 1;
    else if (answer === "fuzzy") bucket.fuzzy += 1;
    else bucket.unknown += 1;
  });
  for (const level of levels) {
    level.mastery = level.count ? (level.know + level.fuzzy * 0.45) / level.count : 0;
    level.percent = Math.round(level.mastery * 100);
  }
  const weighted = levels.reduce((sum, level, index) => sum + level.mastery * BAND_WEIGHTS[index], 0);
  const ceiling = Math.min(8500, Math.max(600, Math.round(totalWords || 8500)));
  const floor = Math.min(300, Math.max(50, Math.round(ceiling * 0.04)));
  const estimatedVocab = weighted <= 0 ? floor : weighted >= 1 ? ceiling : Math.max(floor, Math.min(ceiling, Math.round((floor + weighted * (ceiling - floor)) / 50) * 50));
  const firstWeak = levels.findIndex((level) => level.mastery < 0.7);
  const startLevel = firstWeak < 0 ? 5 : firstWeak;
  const masterySum = levels.reduce((sum, level) => sum + level.mastery, 0);
  const cefrLevel = Math.max(0, Math.min(5, Math.floor(masterySum - 0.25)));
  return { levels, estimatedVocab, startLevel, startCode: LEVELS[startLevel], startName: LEVEL_NAMES[startLevel], cefrLevel, cefrCode: LEVELS[cefrLevel], cefrName: LEVEL_NAMES[cefrLevel], ieltsBand: ["3.5 – 4.5", "4.5 – 5.0", "5.5 – 6.0", "6.5 – 7.0", "7.5 – 8.0", "8.5+"][cefrLevel] };
}

module.exports = { LEVELS, LEVEL_NAMES, pickPlacementWords, scorePlacement };
