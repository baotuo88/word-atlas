function normalizeRelationWord(value) {
  return String(value || "")
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim()
    .toLowerCase();
}

function resolveWordRelations(word, catalogWords) {
  const byWord = new Map();
  for (const item of catalogWords || []) {
    const key = normalizeRelationWord(item?.word);
    if (key && item?.id && !byWord.has(key)) byWord.set(key, item.id);
  }
  const currentId = word?.id;
  const mapRelations = (values) => (Array.isArray(values) ? values : []).map((label) => {
    const cleanLabel = String(label || "").trim();
    const id = byWord.get(normalizeRelationWord(cleanLabel));
    return { label: cleanLabel, id: id && id !== currentId ? id : "" };
  }).filter((item) => item.label);
  return {
    familyLinks: mapRelations(word?.families),
    synonymLinks: mapRelations(word?.synonyms),
    antonymLinks: mapRelations(word?.antonyms),
  };
}

module.exports = { normalizeRelationWord, resolveWordRelations };
