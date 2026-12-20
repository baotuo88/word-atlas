const STORAGE_KEY = "baotuo:private-vocabulary-v1";
const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

function text(value) { return typeof value === "string" ? value.trim() : ""; }
function slug(value, index) {
  const base = text(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return base || `private-${index + 1}`;
}

function normalizeWord(raw, index) {
  if (!raw || typeof raw !== "object") return null;
  const word = text(raw.word || raw.w || raw.headword);
  if (!word) return null;
  const meaning = text(raw.meaning || raw.zh || raw.definition || raw.translation);
  if (!meaning) return null;
  const id = text(raw.id) || slug(word, index);
  const example = text(raw.example || raw.sentence || raw.exampleEn);
  const exampleZh = text(raw.exampleZh || raw.translation || raw.sentenceZh);
  const cefr = LEVELS.includes(raw.cefr) ? raw.cefr : "B1";
  const topic = text(raw.topic || raw.category) || "私人词库";
  return {
    id, word, meaning, more: text(raw.more), ipa: text(raw.ipa || raw.phonetic), cefr, topic,
    example, exampleZh, example2: text(raw.example2), example2Zh: text(raw.example2Zh),
    image: text(raw.image || raw.imageUrl), audioUk: text(raw.audioUk || raw.uk), audioUs: text(raw.audioUs || raw.us),
    audioExample: text(raw.audioExample || raw.sentenceAudio), audioExample2: text(raw.audioExample2),
    media: Number(raw.media) || 0,
    senses: Array.isArray(raw.senses) ? raw.senses : [],
    families: Array.isArray(raw.families || raw.fam) ? (raw.families || raw.fam) : [],
    synonyms: Array.isArray(raw.synonyms || raw.syn) ? (raw.synonyms || raw.syn) : [],
    antonyms: Array.isArray(raw.antonyms || raw.ant) ? (raw.antonyms || raw.ant) : [],
    tip: text(raw.tip || raw.hint),
  };
}

function normalizePrivateCatalog(input) {
  const list = Array.isArray(input) ? input : input?.words;
  if (!Array.isArray(list)) throw new Error("词库需要是数组，或包含 words 数组的对象");
  const words = list.map(normalizeWord).filter(Boolean);
  if (!words.length) throw new Error("词库里没有有效词条");
  const ids = new Set();
  for (const word of words) {
    if (ids.has(word.id)) word.id = `${word.id}-${ids.size + 1}`;
    ids.add(word.id);
  }
  return { id: text(input?.id) || "word-atlas-private", name: text(input?.name) || "私人词库", words };
}

function loadPrivateCatalog() {
  try {
    const raw = wx.getStorageSync(STORAGE_KEY);
    return raw && Array.isArray(raw.words) ? normalizePrivateCatalog(raw) : null;
  } catch (_) { return null; }
}

function savePrivateCatalog(input) {
  const catalog = normalizePrivateCatalog(input);
  try { wx.setStorageSync(STORAGE_KEY, catalog); } catch (_) { throw new Error("私人词库太大，无法保存到当前设备"); }
  return catalog;
}

function clearPrivateCatalog() {
  try { wx.removeStorageSync(STORAGE_KEY); } catch (_) { /* optional */ }
}

module.exports = { clearPrivateCatalog, loadPrivateCatalog, normalizePrivateCatalog, savePrivateCatalog };
