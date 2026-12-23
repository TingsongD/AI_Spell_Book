// Shared word handling for the index builder, search and matching.
// Everything that compares words goes through words(), so that "Colour grading",
// "color grade" and "color-graded" all end up as the same two stems.

export const normalize = value => value
  .normalize("NFKD").replace(/\p{M}+/gu, "")
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ")
  .trim();

// Used for ids and file names. "+" and "#" are spelled out so B-tree and B+ tree stay apart.
export const slug = title =>
  normalize(title.replaceAll("+", " plus ").replaceAll("#", " sharp ")).replaceAll(" ", "-");

const small = new Set(("a an the and or but if so as at by for from in into is it its of off on onto out over per than that " +
  "then there these they this those to too up us was we were what when where which while who why will with without you your " +
  "i me my mine our he him his she her them their am are be been being can could did do does had has have how may might must " +
  "no nor not should would about after again all also any around because before both each either else ever every here just " +
  "only other own same some such through under until very via yet").split(" "));
export const isSmallWord = stem => small.has(stem);

// US and UK spelling meet in one form. The result does not have to be a real word, only the same for both.
const spelling = word => word
  .replace(/^grey/, "gray")
  .replace(/^(\w{3,})our(?=$|s$|ed$|ing$|al$|ful$|less$|ist$|ite|able$|er)/, "$1or")
  .replace(/([bt])re(s?)$/, "$1er$2")
  .replace(/([bt])red$/, "$1ered")
  .replace(/^(\w{3,})is(e|es|ed|er|ers|ing|ation|ations)$/, "$1iz$2")
  .replace(/lys(e|es|ed|er|ers|ing)$/, "lyz$1")
  .replace(/ogue(s?)$/, "og$1")
  .replace(/^(lic|def|off)ence(s?)$/, "$1ense$2");

// Words whose last letters only look like an ending.
const wholeWords = new Set(("lens bias canvas atlas gas alias axis basis analysis thesis synthesis hypothesis emphasis crisis " +
  "chaos series species news embed hundred marketing lighting building meeting morning evening wedding clothing engineering").split(" "));

// Forms that no ending explains. Left out on purpose: left, felt, saw, led, shot, rose, which are also other words.
const irregular = new Map(Object.entries({
  begin: "began begun", blow: "blew blown", break: "broke broken", bring: "brought", build: "built", buy: "bought",
  catch: "caught", choose: "chose chosen", come: "came", deal: "dealt", draw: "drew drawn", drink: "drank drunk", drive: "drove driven",
  eat: "ate eaten", fall: "fell fallen", fight: "fought", find: "found", fly: "flew flown", forget: "forgot forgotten", freeze: "froze frozen",
  get: "got gotten", give: "gave given", go: "went gone", grow: "grew grown", hang: "hung", hear: "heard", hide: "hid hidden", hold: "held",
  keep: "kept", know: "knew known", light: "lit", lose: "lost", make: "made", mean: "meant", meet: "met", pay: "paid", prove: "proven",
  run: "ran", say: "said", see: "seen", sell: "sold", send: "sent", shake: "shook shaken", show: "shown", sleep: "slept", speak: "spoke spoken",
  spend: "spent", stand: "stood", steal: "stole stolen", stick: "stuck", take: "took taken", teach: "taught", tear: "tore torn", tell: "told",
  think: "thought", throw: "threw thrown", understand: "understood", wear: "wore worn", win: "won", write: "wrote written",
  child: "children", foot: "feet", man: "men", person: "people", tooth: "teeth", woman: "women",
}).flatMap(([word, forms]) => forms.split(" ").filter(Boolean).map(form => [form, word])));
const stems = new Map();

export function stem(word) {
  let known = stems.get(word);
  if (known === undefined) {
    known = cutEnding(irregular.get(word) || spelling(word));
    stems.set(word, known);
  }
  return known;
}

function cutEnding(word) {
  if (word.length < 4 || wholeWords.has(word) || small.has(word)) return word;
  let short = word
    .replace(/ie[sd]$/, "y")
    .replace(/(ss|sh|ch|x|z)es$/, "$1")
    .replace(/([^su])s$/, "$1");
  if (wholeWords.has(short)) return short;
  const bare = short.replace(/ing$|(?<!e)ed$/, "");
  if (bare !== short && bare.length >= 3 && /[aeiouy]/.test(bare)) {
    if (/^[^aeiou][aeiou][^aeiouwxy]$/.test(bare)) short = bare + "e";                // timing -> time, coding -> code
    else short = bare.length > 3 ? bare.replace(/([bdgmnprt])\1$/, "$1") : bare;      // cutting -> cut, adding -> add
  }
  if (short.length > 5) short = short.replace(/ll$/, "l");                            // modelling and modeling -> model
  return short.length > 4 ? short.replace(/e$/, "") : short;
}

// Splits text into the words as typed. Contractions lose their tail ("she'll" -> "she").
export function rawWords(text) {
  let plain = /[^\x00-\x7f]/.test(text) ? text.replaceAll("’", "'").normalize("NFKD").replace(/\p{M}+/gu, "") : text;
  if (plain.includes("'")) plain = plain.replace(/n't\b/gi, "nt").replace(/'(s|d|ll|re|ve|m)\b/gi, "").replaceAll("'", "");
  if (/[+#]/.test(plain)) plain = plain.replace(/\bc\+\+/gi, "cpp").replace(/\b([cf])#/gi, "$1sharp");
  return plain.match(/[\p{L}\p{N}]+/gu) || [];
}

export const words = text => rawWords(text).map(word => stem(word.toLowerCase()));

// One key per name, without spaces, so that B-roll, b roll and broll are the same name.
export const keyOf = list => (list.length > 1 && /^(the|an?)$/.test(list[0]) ? list.slice(1) : list).join("");
export const nameKey = name => keyOf(words(name));

// RAG, CI, B2B, 4K, KPIs: short forms that people write in capitals.
export const isAcronym = word => /^(?=.*[A-Z])[A-Z0-9]{2,}s?$/.test(word);
