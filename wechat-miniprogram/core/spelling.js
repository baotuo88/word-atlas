const GROUPS = `litre liter|metre meter|centre center|theatre theater|fibre fiber|colour color|favour favor|honour honor|labour labor|neighbour neighbor|behaviour behavior|humour humor|flavour flavor|harbour harbor|armour armor|vapour vapor|odour odor|tumour tumor|endeavour endeavor|realise realize|organise organize|recognise recognize|apologise apologize|criticise criticize|summarise summarize|maximise maximize|stabilise stabilize|specialise specialize|characterise characterize|analyse analyze|paralyse paralyze|utilise utilize|travelling traveling|woollen woolen|jewellery jewelry|marvellous marvelous|counsellor counselor|catalogue catalog|dialogue dialog|analogue analog|monologue monolog|grey gray|aluminium aluminum|moustache mustache|sceptical skeptical|cosy cozy|pyjamas pajamas|mould mold|plough plow|gaol jail|gram gramme|kilometre kilometer|loath loth|despatch dispatch|judgement judgment|acknowledgement acknowledgment|fulfil fulfill|enrol enroll|instal install|defence defense|offence offense`.split("|");
const VARIANTS = new Map();
for (const group of GROUPS) {
  const spellings = group.split(" ");
  for (const spelling of spellings) VARIANTS.set(spelling, new Set(spellings));
}

function normalizeSpelling(value) {
  return String(value || "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

function acceptsSpelling(input, target) {
  const typed = normalizeSpelling(input);
  const expected = normalizeSpelling(target);
  return typed === expected || VARIANTS.get(expected)?.has(typed) === true;
}

function acceptsSentence(input, target) {
  const typed = normalizeSpelling(input).split(" ").filter(Boolean);
  const expected = normalizeSpelling(target).split(" ").filter(Boolean);
  if (typed.length !== expected.length) return false;
  return typed.every((token, index) => {
    if (token === expected[index]) return true;
    const typedMatch = token.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    const expectedMatch = expected[index].match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
    if (!typedMatch || !expectedMatch) return false;
    return typedMatch[1] === expectedMatch[1]
      && typedMatch[3] === expectedMatch[3]
      && acceptsSpelling(typedMatch[2], expectedMatch[2]);
  });
}

module.exports = { acceptsSentence, acceptsSpelling, normalizeSpelling };
