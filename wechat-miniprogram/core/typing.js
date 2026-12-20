function normalizeText(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ").replace(/[’‘]/g, "'");
}

function editDistance(left, right) {
  const a = normalizeText(left);
  const b = normalizeText(right);
  let row = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

function typingStats(correctCharacters, typedCharacters, elapsedMs) {
  const minutes = Math.max(Number(elapsedMs) || 0, 1000) / 60000;
  const typed = Math.max(0, Number(typedCharacters) || 0);
  const correct = Math.max(0, Math.min(Number(correctCharacters) || 0, typed));
  return {
    wpm: Math.round((correct / 5) / minutes),
    accuracy: typed ? Math.round((correct / typed) * 100) : 0,
  };
}

module.exports = { editDistance, normalizeText, typingStats };
