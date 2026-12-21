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

function typingDelta(previous, next, target) {
  const clean = (value) => String(value || "").normalize("NFKC").replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑–—]/g, "-").replace(/\s/g, " ");
  const before = Array.from(clean(previous));
  const after = Array.from(clean(next));
  const expected = Array.from(clean(target));
  let prefix = 0;
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1;
  let suffix = 0;
  while (suffix < before.length - prefix && suffix < after.length - prefix && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]) suffix += 1;
  const added = after.slice(prefix, after.length - suffix);
  const correct = added.filter((character, index) => character.toLowerCase() === (expected[prefix + index] || "").toLowerCase()).length;
  return { total: added.length, correct };
}

module.exports = { editDistance, normalizeText, typingDelta, typingStats };
