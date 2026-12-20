function buildAnkiCsv(words) {
  const escape = (value) => `"${String(value || "").replace(/"/g, '""')}"`;
  const lines = [["Word", "Meaning", "IPA", "Example", "Translation"].map(escape).join(",")];
  for (const word of words) {
    lines.push([word.word, word.meaning, word.ipa, word.example, word.exampleZh].map(escape).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

module.exports = { buildAnkiCsv };
