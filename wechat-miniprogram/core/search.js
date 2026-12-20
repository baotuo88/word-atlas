function isChinese(query) { return /[\u4e00-\u9fff]/.test(query); }

function sensesOf(word) {
  return [word.meaning || "", ...(word.more ? word.more.split("|") : [])].filter(Boolean);
}

function matchSense(word, query) {
  let best = null;
  sensesOf(word).forEach((sense, index) => {
    const bare = sense.replace(/^[a-z]+\.\s*/i, "");
    const at = bare.indexOf(query);
    if (at < 0) return;
    let score = bare === query ? 900 : at === 0 ? 700 : 450 - Math.min(100, at);
    score -= index * 30 + Math.min(60, bare.length * 0.8);
    if (!best || score > best.score) best = { score, sense };
  });
  return best;
}

function damerauLevenshtein(a, b, maxDist) {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > maxDist) return maxDist + 1;
  const rows = [Array.from({ length: n + 1 }, (_, i) => i), new Array(n + 1), new Array(n + 1)];
  let prev2 = rows[2];
  let prev1 = rows[0];
  let curr = rows[1];
  const inf = maxDist + 1;
  for (let i = 1; i <= m; i += 1) {
    curr[0] = i;
    let rowMin = inf;
    const start = Math.max(1, i - maxDist);
    const end = Math.min(n, i + maxDist);
    if (start > 1) curr[start - 1] = inf;
    for (let j = start; j <= end; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(prev1[j] + 1, curr[j - 1] + 1, prev1[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) value = Math.min(value, prev2[j - 2] + 1);
      curr[j] = value;
      rowMin = Math.min(rowMin, value);
    }
    if (end < n) curr[end + 1] = inf;
    if (rowMin > maxDist) return inf;
    const recycled = prev2;
    prev2 = prev1;
    prev1 = curr;
    curr = recycled;
  }
  return prev1[n] <= maxDist ? prev1[n] : inf;
}

function searchAtlas(words, raw, limit = 5000) {
  const query = (raw || "").trim().toLowerCase();
  if (!query) return words.slice(0, limit);
  const chinese = isChinese(query);
  const hits = [];
  for (const word of words) {
    let score = 0;
    if (chinese) {
      score = matchSense(word, query)?.score || 0;
      if (!score && (word.exampleZh || "").includes(query)) score = 60;
    }
    else {
      const value = (word.word || "").toLowerCase();
      if (value === query) score = 1000;
      else if (value.startsWith(query)) score = 500 - value.length;
      else if (value.includes(query)) score = 200 - value.indexOf(query) - value.length;
      if (!score && (word.example || "").toLowerCase().includes(query)) score = 80;
    }
    if (score > 0) hits.push({ score, word });
  }
  if (!chinese && query.length >= 3 && hits.length < 5) {
    const maxDist = query.length <= 5 ? 1 : 2;
    const seen = new Set(hits.map((hit) => hit.word.id));
    for (const word of words) {
      const value = (word.word || "").toLowerCase();
      const lengthDiff = Math.abs(value.length - query.length);
      if (lengthDiff > maxDist || seen.has(word.id)) continue;
      const distance = damerauLevenshtein(query, value, maxDist);
      if (distance <= maxDist) hits.push({ score: 120 - distance * 40 - lengthDiff, word });
    }
  }
  hits.sort((a, b) => b.score - a.score || (a.word.order || 0) - (b.word.order || 0));
  return hits.slice(0, limit).map((hit) => hit.word);
}

module.exports = { damerauLevenshtein, isChinese, matchSense, searchAtlas, sensesOf };
