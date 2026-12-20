function stripDoubleFinal(stem) {
  if (stem.length < 3) return "";
  const last = stem[stem.length - 1];
  const previous = stem[stem.length - 2];
  return last === previous && /[bcdfghjklmnpqrstvwxyz]/.test(last) ? stem.slice(0, -1) : "";
}

const irregularForms = new Map(
  "arise arose arisen|awake awoke awoken|bear bore borne born|beat beaten|become became|begin began begun|bend bent|bet bet|bind bound|bite bit bitten|bleed bled|blow blew blown|break broke broken|breed bred|bring brought|broadcast broadcast|build built|burn burnt burned|burst burst|buy bought|catch caught|choose chose chosen|cling clung|come came|cost cost|creep crept|cut cut|deal dealt|dig dug|do did done does|draw drew drawn|dream dreamt dreamed|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed|feel felt|fight fought|find found|flee fled|fly flew flown flies|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|go went gone goes|grow grew grown|hang hung|have had has|hear heard|hide hid hidden|hit hit|hold held|hurt hurt|keep kept|know knew known|lay laid|lead led|leave left|lend lent|let let|lie lay lain|light lit|lose lost|make made|mean meant|meet met|pay paid|put put|read read|ride rode ridden|ring rang rung|rise rose risen|run ran|say said|see saw seen|seek sought|sell sold|send sent|set set|shake shook shaken|shine shone|shoot shot|show showed shown|shrink shrank shrunk|shut shut|sing sang sung|sink sank sunk|sit sat|sleep slept|slide slid|speak spoke spoken|spend spent|spin spun|spit spat|split split|spread spread|spring sprang sprung|stand stood|steal stole stolen|stick stuck|sting stung|swim swam swum|swing swung|take took taken|teach taught|tear tore torn|tell told|think thought|throw threw thrown|understand understood|wake woke woken|wear wore worn|win won|write wrote written|be was were been is are am being|tomato tomatoes|shelf shelves|goose geese|child children|man men|woman women|foot feet|tooth teeth|mouse mice|person people|good better best|bad worse worst|far further farther furthest"
    .split("|")
    .flatMap((row) => {
      const [base, ...forms] = row.split(" ");
      return forms.map((form) => [form, base]);
    }),
);

function lookupWord(catalog, token, excludeId = "") {
  const lower = String(token || "").trim().toLowerCase();
  if (!lower) return null;
  const byWord = catalog instanceof Map
    ? catalog
    : new Map((catalog || []).map((entry) => [String(entry.word || "").toLowerCase(), entry]));
  const hit = (candidate) => {
    const entry = candidate && byWord.get(candidate);
    return entry && entry.id !== excludeId ? entry : null;
  };
  const exact = hit(lower);
  if (exact) return exact;

  const irregularHit = hit(irregularForms.get(lower));
  if (irregularHit) return irregularHit;
  if (lower.length < 3) return null;

  const candidates = [];
  if (lower.length >= 4 && (lower.endsWith("ies") || lower.endsWith("ied"))) candidates.push(`${lower.slice(0, -3)}y`);
  if (lower.length >= 5 && lower.endsWith("ing")) {
    const stem = lower.slice(0, -3);
    candidates.push(stem, `${stem}e`, stripDoubleFinal(stem));
  }
  if (lower.length >= 4 && lower.endsWith("ed")) {
    const stem = lower.slice(0, -2);
    candidates.push(lower.slice(0, -1), stem, stripDoubleFinal(stem));
  } else if (lower.length >= 4 && lower.endsWith("d")) candidates.push(lower.slice(0, -1));
  if (lower.length >= 4 && lower.endsWith("es")) candidates.push(lower.slice(0, -1), lower.slice(0, -2));
  else if (lower.endsWith("s") && !lower.endsWith("ss")) candidates.push(lower.slice(0, -1));
  for (const candidate of candidates) {
    const found = hit(candidate);
    if (found) return found;
  }
  return null;
}

function tokenizeSentence(text, catalog, excludeId = "") {
  const byWord = catalog instanceof Map
    ? catalog
    : new Map((catalog || []).map((entry) => [String(entry.word || "").toLowerCase(), entry]));
  return String(text || "").split(/([A-Za-z]+(?:-[A-Za-z]+)*)/g).filter(Boolean).flatMap((part) => {
    if (!/^[A-Za-z]/.test(part)) return [{ text: part, id: "" }];
    const match = lookupWord(byWord, part, excludeId);
    if (match) return [{ text: part, id: match.id }];
    if (!part.includes("-")) return [{ text: part, id: "" }];
    return part.split(/(-)/g).filter(Boolean).map((piece) => {
      const subMatch = /^[A-Za-z]/.test(piece) ? lookupWord(byWord, piece, excludeId) : null;
      return { text: piece, id: subMatch?.id || "" };
    });
  });
}

module.exports = { lookupWord, tokenizeSentence };
