const { ATLAS_BASE_URL } = require("../config");
const seedWords = require("../seed");
const { getDueIds } = require("../core/progress");
let loadPrivateCatalog = () => null;
let loadSettings = () => ({ dataset: "open" });
try { ({ loadPrivateCatalog } = require("./private-atlas")); } catch (_) { /* isolated tests can use the demo catalog */ }
try { ({ loadSettings } = require("./settings")); } catch (_) { /* isolated tests can use the open catalog */ }

let indexPromise;
const chunkPromises = new Map();

function privateCatalog() {
  try { return loadSettings().dataset === "private" ? loadPrivateCatalog() : null; } catch (_) { return null; }
}

function privateEntry(word) {
  return {
    id: word.id,
    word: word.word,
    meaning: word.meaning,
    ipa: word.ipa || "",
    cefr: word.cefr || "B1",
    topic: word.topic || "私人词库",
    image: word.image || "",
    audioUk: word.audioUk || "",
    audioUs: word.audioUs || "",
    audioExample: word.audioExample || "",
    audioExample2: word.audioExample2 || "",
    example: word.example || "",
    exampleZh: word.exampleZh || "",
    example2: word.example2 || "",
    example2Zh: word.example2Zh || "",
    senses: word.senses || [],
    families: word.families || [],
    synonyms: word.synonyms || [],
    antonyms: word.antonyms || [],
    familyText: (word.families || []).join(" · "),
    synonymText: (word.synonyms || []).join(" · "),
    antonymText: (word.antonyms || []).join(" · "),
    tip: word.tip || "",
  };
}

function cachePath(name) {
  const base = typeof wx !== "undefined" && wx.env && wx.env.USER_DATA_PATH;
  return base ? `${base}/baotuo-atlas-${name}.json` : "";
}

function readCache(name) {
  const filePath = cachePath(name);
  if (!filePath || !wx.getFileSystemManager) return Promise.resolve(null);
  return new Promise((resolve) => wx.getFileSystemManager().readFile({
    filePath,
    encoding: "utf8",
    success(result) {
      try { resolve(JSON.parse(result.data)); } catch (_) { resolve(null); }
    },
    fail() { resolve(null); },
  }));
}

function writeCache(name, value) {
  const filePath = cachePath(name);
  if (!filePath || !wx.getFileSystemManager) return Promise.resolve(false);
  return new Promise((resolve) => wx.getFileSystemManager().writeFile({
    filePath,
    data: JSON.stringify(value),
    encoding: "utf8",
    success() { resolve(true); },
    fail(error) { console.warn("缓存词库文件失败", error); resolve(false); },
  }));
}

function requestJson(url) {
  return new Promise((resolve, reject) => {
    wx.request({
      url,
      method: "GET",
      success(response) {
        if (response.statusCode >= 200 && response.statusCode < 300) resolve(response.data);
        else reject(new Error(`词库请求失败（${response.statusCode}）`));
      },
      fail: reject,
    });
  });
}

function loadIndex() {
  if (!indexPromise) {
    indexPromise = requestJson(`${ATLAS_BASE_URL.replace(/\/$/, "")}/index.json`)
      .then(async (index) => { await writeCache("index", index); return index; })
      .catch(async (error) => {
        const cached = await readCache("index");
        if (cached) return cached;
        indexPromise = null;
        throw error;
      });
  }
  return indexPromise;
}

async function getOfflineAudioPacks(accent, cachedUrls = {}) {
  const index = await loadIndex();
  const bit = accent === "us" ? 4 : 2;
  const base = ATLAS_BASE_URL.replace(/\/$/, "");
  return (index.cefr || []).map((level, levelIndex) => {
    const tasks = index.words.filter((row) => Array.isArray(row) && row[4] === levelIndex && (Number(row[6]) & bit))
      .map((row) => ({ id: row[0], url: `${base}/audio/${accent === "us" ? "us" : "uk"}/${row[0]}.mp3` }));
    const cached = tasks.filter((task) => cachedUrls[task.url]).length;
    return { level, count: tasks.length, cached, approxMb: Math.round((tasks.length * 14 / 1024) * 10) / 10 };
  });
}

async function getOfflineAudioTasks(level, accent) {
  const index = await loadIndex();
  const levelIndex = (index.cefr || []).indexOf(level);
  if (levelIndex < 0) return [];
  const selectedAccent = accent === "us" ? "us" : "uk";
  const bit = selectedAccent === "us" ? 4 : 2;
  const base = ATLAS_BASE_URL.replace(/\/$/, "");
  return index.words.filter((row) => Array.isArray(row) && row[4] === levelIndex && (Number(row[6]) & bit))
    .map((row) => ({ id: row[0], url: `${base}/audio/${selectedAccent}/${row[0]}.mp3` }));
}

async function getOfflineMediaTasks(level) {
  const index = await loadIndex();
  const levelIndex = (index.cefr || []).indexOf(level);
  if (levelIndex < 0) return [];
  const base = ATLAS_BASE_URL.replace(/\/$/, "");
  return index.words.filter((row) => Array.isArray(row) && row[4] === levelIndex)
    .flatMap((row) => {
      const media = Number(row[6]) || 0;
      const id = row[0];
      const result = [];
      if (media & 1) {
        result.push({ id, kind: "thumb", url: `${base}/thumb/${id}.webp` });
        result.push({ id, kind: "image", url: `${base}/img/${id}.webp` });
      }
      if (media & 8) result.push({ id, kind: "example", url: `${base}/audio/ex/${id}.mp3` });
      if (media & 16) result.push({ id, kind: "example2", url: `${base}/audio/ex2/${id}.mp3` });
      return result;
    });
}

async function getOfflineMediaPacks(cachedUrls = {}) {
  const index = await loadIndex();
  const base = ATLAS_BASE_URL.replace(/\/$/, "");
  return Promise.all((index.cefr || []).map(async (level) => {
    const tasks = await getOfflineMediaTasks(level);
    const cached = tasks.filter((task) => cachedUrls[task.url]).length;
    return { level, count: tasks.length, cached, approxMb: Math.round((tasks.length * 90 / 1024) * 10) / 10 };
  }));
}

function loadChunk(chunk) {
  if (!chunkPromises.has(chunk)) {
    const promise = requestJson(`${ATLAS_BASE_URL.replace(/\/$/, "")}/entries/${chunk}.json`)
      .then(async (entries) => { await writeCache(`entries-${chunk}`, entries); return entries; })
      .catch(async (error) => {
        const cached = await readCache(`entries-${chunk}`);
        if (cached) return cached;
        chunkPromises.delete(chunk);
        throw error;
      });
    chunkPromises.set(chunk, promise);
  }
  return chunkPromises.get(chunk);
}

async function downloadOfflineAtlas(onProgress) {
  const index = await loadIndex();
  const count = Math.ceil(index.words.length / index.chunk);
  let completed = 0;
  const examples = {};
  for (let start = 0; start < count; start += 3) {
    const ids = Array.from({ length: Math.min(3, count - start) }, (_, offset) => start + offset);
    await Promise.all(ids.map(async (chunk) => {
      const entries = await loadChunk(chunk);
      if (!(await writeCache(`entries-${chunk}`, entries))) throw new Error("当前微信环境无法写入完整离线词库");
      for (const entry of entries || []) {
        if (entry?.id && entry.ex?.[0]) examples[entry.id] = { en: entry.ex[0].en || "", zh: entry.ex[0].zh || "" };
      }
      completed += 1;
      if (typeof onProgress === "function") onProgress({ completed, total: count, percent: Math.round((completed / count) * 100) });
    }));
  }
  if (!(await writeCache("examples", examples))) throw new Error("当前微信环境无法保存例句搜索索引");
  return { chunks: count, words: index.words.length };
}

function mapIndexRow(row, index, order) {
  const media = Number(row[6]) || 0;
  const base = ATLAS_BASE_URL.replace(/\/$/, "");
  return {
    id: row[0],
    word: row[1],
    meaning: row[2],
    more: row[7] || "",
    ipa: row[3],
    cefr: index.cefr?.[row[4]] || "",
    topic: index.topics?.[row[5]]?.[1] || "",
    example: row[8] || "",
    exampleZh: row[9] || "",
    order,
    media,
    image: media & 1 ? `${base}/thumb/${row[0]}.webp` : "",
    audioUk: media & 2 ? `${base}/audio/uk/${row[0]}.mp3` : "",
    audioUs: media & 4 ? `${base}/audio/us/${row[0]}.mp3` : "",
    audioExample: media & 8 ? `${base}/audio/ex/${row[0]}.mp3` : "",
  };
}

async function loadVocabulary() {
  const custom = privateCatalog();
  if (custom?.words?.length) {
    return {
      source: "private",
      name: custom.name,
      topics: [...new Set(custom.words.map((word) => word.topic).filter(Boolean))].map((topic) => [topic, topic]),
      cefr: ["A1", "A2", "B1", "B2", "C1", "C2"].filter((level) => custom.words.some((word) => word.cefr === level)),
      words: custom.words.map((word, order) => ({ ...word, order })),
    };
  }
  if (!ATLAS_BASE_URL) {
    return { source: "sample", words: seedWords, topics: [], cefr: ["A1", "A2", "B1", "B2", "C1", "C2"] };
  }
  try {
    const index = await loadIndex();
    const available = index.words.filter((row) => Array.isArray(row) && typeof row[0] === "string");
    const searchExamples = await readCache("examples");
    return {
      source: "remote",
      topics: index.topics || [],
      cefr: index.cefr || [],
      words: available.map((row, order) => {
        const word = mapIndexRow(row, index, order);
        const example = searchExamples?.[word.id];
        return example ? { ...word, example: example.en, exampleZh: example.zh } : word;
      }),
    };
  } catch (error) {
    console.warn("完整词库索引加载失败，使用离线演示词库", error);
    return { source: "sample", words: seedWords, topics: [], cefr: ["A1", "A2", "B1", "B2", "C1", "C2"] };
  }
}

async function loadWordEntries(ids) {
  const requested = [...new Set((ids || []).filter((id) => typeof id === "string"))];
  if (!requested.length) return [];
  const custom = privateCatalog();
  if (custom?.words?.length) {
    const byId = new Map(custom.words.map((word) => [word.id, word]));
    return requested.map((id) => byId.get(id)).filter(Boolean).map(privateEntry);
  }
  const loadDemoEntries = () => {
    const byId = new Map(seedWords.map((word) => [word.id, word]));
    return requested.map((id) => byId.get(id)).filter(Boolean)
      .map((word) => ({ ...word, senses: [], families: [], synonyms: [], antonyms: [] }));
  };
  if (!ATLAS_BASE_URL) {
    return loadDemoEntries();
  }
  try {
    const index = await loadIndex();
    const wanted = new Set(requested);
    const refs = [];
    index.words.forEach((row, order) => {
      if (wanted.has(row[0])) refs.push({ id: row[0], row, order, chunk: Math.floor(order / index.chunk) });
    });
    const chunks = await Promise.all([...new Set(refs.map((ref) => ref.chunk))].map(loadChunk));
    const entries = new Map(chunks.flat().map((entry) => [entry.id, entry]));
    const base = ATLAS_BASE_URL.replace(/\/$/, "");
    return refs.map(({ id, row }) => {
      const entry = entries.get(id);
      if (!entry) return null;
      const media = Number(row[6]) || 0;
      return {
        id,
        word: row[1],
        meaning: [row[2], ...(row[7] ? row[7].split("|") : [])].filter(Boolean).join("；"),
        ipa: row[3],
        cefr: index.cefr?.[row[4]] || "",
        topic: index.topics?.[row[5]]?.[1] || "",
        image: media & 1 ? `${base}/img/${id}.webp` : "",
        audioUk: media & 2 ? `${base}/audio/uk/${id}.mp3` : "",
        audioUs: media & 4 ? `${base}/audio/us/${id}.mp3` : "",
        audioExample: media & 8 ? `${base}/audio/ex/${id}.mp3` : "",
        audioExample2: media & 16 ? `${base}/audio/ex2/${id}.mp3` : "",
        example: entry.ex?.[0]?.en || "",
        exampleZh: entry.ex?.[0]?.zh || "",
        example2: entry.ex?.[1]?.en || "",
        example2Zh: entry.ex?.[1]?.zh || "",
        audioExample2: media & 16 ? `${base}/audio/ex2/${id}.mp3` : "",
        senses: entry.senses || [],
        families: entry.fam || [],
        synonyms: entry.syn || [],
        antonyms: entry.ant || [],
        familyText: (entry.fam || []).join(" · "),
        synonymText: (entry.syn || []).join(" · "),
        antonymText: (entry.ant || []).join(" · "),
        tip: entry.tip || "",
      };
    }).filter(Boolean);
  } catch (error) {
    console.warn("完整词条加载失败，尝试打开离线演示词条", error);
    return loadDemoEntries();
  }
}

async function loadWordEntry(id) {
  return (await loadWordEntries([id]))[0] || null;
}

function localStudySet(progress, limit, mode, targetId, catalogWords = seedWords, source = "sample") {
  const seenIds = new Set([...progress.seenIds, ...(progress.knownIds || [])]);
  const incorrectIds = new Set(progress.incorrectIds);
  const dueIds = mode === "due" ? new Set(getDueIds(progress)) : null;
  let pool = targetId
    ? catalogWords.filter((word) => word.id === targetId)
    : mode === "review" || mode === "due"
    ? catalogWords.filter((word) => (mode === "due" ? dueIds.has(word.id) : incorrectIds.has(word.id)))
    : catalogWords;
  if (!targetId && mode !== "review" && mode !== "due" && progress.startLevel && progress.startLevel !== "all") {
    const atLevel = pool.filter((word) => word.cefr === progress.startLevel);
    if (atLevel.length) pool = atLevel;
  }
  const unseen = pool.filter((word) => !seenIds.has(word.id));
  const selected = mode === "review" || mode === "due" ? pool : (unseen.length ? unseen : pool);
  return {
    source,
    words: selected.slice(0, limit),
    choices: catalogWords.map((word) => ({ id: word.id, word: word.word, meaning: word.meaning })),
  };
}

async function loadStudySet(progress, limit, mode, targetId) {
  const custom = privateCatalog();
  if (custom?.words?.length) return localStudySet(progress, limit, mode, targetId, custom.words, "private");
  if (!ATLAS_BASE_URL) return localStudySet(progress, limit, mode, targetId);
  try {
    const index = await loadIndex();
    if (!index || !Array.isArray(index.words) || !index.chunk) throw new Error("词库索引格式无效");
    const available = index.words.filter((row) => Array.isArray(row) && typeof row[0] === "string");
    const seenIds = new Set([...progress.seenIds, ...(progress.knownIds || [])]);
    const incorrectIds = new Set(progress.incorrectIds);
    const dueIds = mode === "due" ? new Set(getDueIds(progress)) : null;
    let pool = targetId
      ? available.filter((row) => row[0] === targetId)
      : mode === "review" || mode === "due"
      ? available.filter((row) => (mode === "due" ? dueIds.has(row[0]) : incorrectIds.has(row[0])))
      : available;
    if (!targetId && mode !== "review" && mode !== "due" && progress.startLevel && progress.startLevel !== "all") {
      const levelIndex = index.cefr.indexOf(progress.startLevel);
      const atLevel = pool.filter((row) => row[4] === levelIndex);
      if (atLevel.length) pool = atLevel;
    }
    const unseen = pool.filter((row) => !seenIds.has(row[0]));
    const selected = mode === "review" || mode === "due" ? pool : (unseen.length ? unseen : pool);
    const refs = selected.slice(0, limit).map((row) => ({
      id: row[0],
      word: row[1],
      meaning: row[2],
      ipa: row[3],
      cefr: index.cefr[row[4]] || "",
      order: available.indexOf(row),
      hasImage: Boolean(Number(row[6]) & 1),
      media: Number(row[6]) || 0,
    }));
    const chunkIds = [...new Set(refs.map((ref) => Math.floor(ref.order / index.chunk)))];
    const chunks = await Promise.all(chunkIds.map((chunk) => loadChunk(chunk)));
    const entries = new Map(chunks.flat().map((entry) => [entry.id, entry]));
    const words = refs.map((ref) => {
      const entry = entries.get(ref.id);
      if (!entry) return null;
      return {
        id: ref.id,
        word: ref.word,
        meaning: ref.meaning,
        ipa: ref.ipa,
        cefr: ref.cefr,
        example: entry.ex?.[0]?.en || "",
        exampleZh: entry.ex?.[0]?.zh || "",
        example2: entry.ex?.[1]?.en || "",
        example2Zh: entry.ex?.[1]?.zh || "",
        image: ref.hasImage ? `${ATLAS_BASE_URL.replace(/\/$/, "")}/img/${ref.id}.webp` : "",
        audioUk: ref.media & 2 ? `${ATLAS_BASE_URL.replace(/\/$/, "")}/audio/uk/${ref.id}.mp3` : "",
        audioUs: ref.media & 4 ? `${ATLAS_BASE_URL.replace(/\/$/, "")}/audio/us/${ref.id}.mp3` : "",
        audioExample: ref.media & 8 ? `${ATLAS_BASE_URL.replace(/\/$/, "")}/audio/ex/${ref.id}.mp3` : "",
        audioExample2: ref.media & 16 ? `${ATLAS_BASE_URL.replace(/\/$/, "")}/audio/ex2/${ref.id}.mp3` : "",
      };
    }).filter((word) => word && word.example);
    if (!words.length) throw new Error("词库暂时没有可用词条");
    return {
      source: "remote",
      words,
      choices: available.map((row) => ({ id: row[0], word: row[1], meaning: row[2] })),
    };
  } catch (error) {
    console.warn("远程词库加载失败，暂时使用演示词库", error);
    return localStudySet(progress, limit, mode, targetId);
  }
}

module.exports = { downloadOfflineAtlas, getOfflineAudioPacks, getOfflineAudioTasks, getOfflineMediaPacks, getOfflineMediaTasks, loadStudySet, loadVocabulary, loadWordEntry, loadWordEntries, mapIndexRow };
