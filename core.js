// Picks a card for the person's text and writes the prompt. No page access here either.
import {isAcronym, isSmallWord, rawWords, stem, words} from "./text.js";
import {addNames} from "./catalog.js";

export function validSource(link) {
  try { return new URL(link).protocol === "https:"; } catch { return false; }
}

// ---------- Choosing a card ----------

const longestName = 12;   // words: long sayings are matched whole
const longestPart = 30;   // words: keeps far-apart words from adding up to a description

// Names and descriptions have to sit inside one sentence of the text.
function sentences(text) {
  return text.split(/[.!?;:]+(?=\s|$)|\n+/).flatMap(sentence => {
    const typed = rawWords(sentence), parts = [];
    for (let at = 0; at < typed.length; at += longestPart) parts.push(typed.slice(at, at + longestPart));
    return parts;
  });
}

// Returns the best card for the text, or null. A wrong card is worse than none, so weak signals never win alone:
// - a name found in the text wins, unless it is an everyday word ("set", "state") or a very ordinary phrase;
// - such a weak name needs support: the text shares telling words with the card or describes it, or its field is open;
// - a description wins only if one card fits it far better than the next, otherwise suggest() offers a few;
// - a starter plate needs two of its tags.
// Between cards the longest and rarest name wins, then the one whose field fits the rest of the text.
// The numbers below were settled by trying the asks in tests/match.test.js. Run those after any change.
export function match(book, text, {field = "", notes = []} = {}) {
  const found = new Map(), asked = new Set();
  const signsOf = card => {
    if (!found.has(card)) found.set(card, {card, name: 0, weakName: 0, nameWords: [], tags: 0});
    return found.get(card);
  };
  const noteNames = new Map();
  for (const note of notes) addNames(book, noteNames, note);

  for (const typed of sentences(text)) {
    const list = typed.map(word => stem(word.toLowerCase()));
    list.forEach(word => asked.add(word));
    findNames(text, typed, list, key => [...(book.names.get(key) || []), ...(noteNames.get(key) || [])], signsOf);
  }
  for (const plate of book.starters) {
    const tags = new Set(rawWords(plate.tags).map(stem).filter(word => asked.has(word)));
    if (tags.size >= 2) signsOf(plate).tags = tags.size;
  }

  const described = byDescription(book, asked), fitting = new Set(described.slice(0, 3).map(hit => hit.card));
  const fits = fieldFit(book, asked);
  let best = null, most = 0;
  for (const signs of found.values()) {
    const {card, name, weakName, tags} = signs;
    const shared = sharedWeight(book, signs, asked);
    const open = field !== "" && card.places?.some(place => place.field === field);
    const points = 1.5 * name + (open || shared >= (fitting.has(card) ? 0.5 : 0.9) ? weakName : 0) + 0.5 * tags;
    if (!points) continue;
    const total = points + 0.1 * shared + (open ? 0.3 : 0) + 0.3 * (fits.get(card.fieldId) || 0);
    if (total > most) { most = total; best = card; }
  }
  return best || clearWinner(book, described);
}

// A few cards that may be meant when the text names no term, best first.
export const suggest = (book, text, count = 5) => byDescription(book, words(text)).slice(0, count).map(hit => hit.card);

const longestDescription = 40;   // telling words: a pasted page is not a description

function byDescription(book, asked) {
  const telling = [...new Set(asked)].filter(word => !isSmallWord(word)).slice(0, longestDescription);
  return book.finder.rank(telling.map(word => [word]), {limit: 12}).filter(hit => hit.share > 0.3);
}

function clearWinner(book, [first, second]) {
  const clear = first && first.fromWords >= 1.9 * book.finder.mostPerWord() && first.share >= 0.6 && first.points >= 1.5 * (second?.points || 0);
  return clear ? first.card : null;
}

function findNames(text, typed, list, cardsNamed, signsOf) {
  const shouting = typed.length > 2 && typed.every(word => word === word.toUpperCase());
  for (let from = 0; from < list.length; from++) {
    let key = "";
    for (let to = from; to < Math.min(list.length, from + longestName); to++) {
      key += list[to];
      if (isSmallWord(key)) continue;
      const size = to - from + 1, inCapitals = size === 1 && !shouting && isAcronym(typed[from]);
      for (const hit of cardsNamed(key)) {
        // "broll" may stand for "B-roll", but "is a" is not "ISA" and "me track" is not "M&E track".
        if (hit.size !== size && (key.length < 4 || list.slice(from, to + 1).some(isSmallWord))) continue;
        // "Posting" is a term where "post" may be anything, "plugging in" is no plug-in, and a dark room is rarely a darkroom.
        const otherForm = size > hit.size || hit.isIng !== typed.slice(from, to + 1).some(word => /ing$/i.test(word));
        // Someone who writes "push-in" with a hyphen means the term, although "push in" could be anything.
        const hyphened = size > 1 && hit.weight > 0.25 && text.includes(typed.slice(from, to + 1).join("-"));
        const weak = otherForm || (!hyphened && (inCapitals ? hit.weakInCapitals : hit.weak));
        const signs = signsOf(hit.card), kind = weak ? "weakName" : "name";
        const weight = hit.weight + (inCapitals ? 0.25 : 0);   // a short form in capitals is meant as one
        if (weight <= signs[kind]) continue;
        signs[kind] = weight;
        signs.nameWords = list.slice(from, to + 1);
      }
    }
  }
}

// Weight of the telling words that the text shares with the card, apart from the card's name itself.
function sharedWeight(book, {card, nameWords}, asked) {
  let sum = 0;
  for (const word of asked) {
    if (!isSmallWord(word) && !nameWords.includes(word) && card.allWords.includes(` ${word} `)) sum += book.weigh(word);
  }
  return sum;
}

// How well the text's words fit each field, as shares that add up to 1. It only decides between equal names.
function fieldFit(book, asked) {
  const fits = new Map();
  let total = 0;
  for (const word of asked) {
    const cards = book.cardsWith.get(word) || [], weight = book.weigh(word);
    for (const card of cards) fits.set(card.fieldId, (fits.get(card.fieldId) || 0) + weight / cards.length);
    if (cards.length) total += weight;
  }
  for (const [field, sum] of fits) fits.set(field, sum / total);
  return fits;
}

// ---------- Writing the prompt ----------

// Uses the card's method only. Its example sentence and example prompt never enter the person's prompt.
export function compile({ask, items = [], card = null}, t) {
  const task = ask.trim();
  if (!task && !items.some(item => item.note.trim())) return "";
  const forGenerator = card?.use === "video" || card?.use === "image";
  const attached = items.map(item => `- ${item.name}${item.note.trim() ? `: ${item.note.trim()}` : ""}`);
  return [
    (forGenerator ? "" : `${t.task}: `) + (task || t.taskFromAttachments),
    attached.length ? `${t.attachedMaterial}:\n${attached.join("\n")}` : "",
    card ? `${t.approach} (${card.title}): ${card.method}` : `${t.approach}: ${t.generalApproach}`,
    card?.caution && (!forGenerator || isInstruction(card.caution)) ? `${t.watchOut}: ${card.caution}` : "",
    forGenerator ? "" : t.closing,
  ].filter(Boolean).join("\n\n");
}

// "Keep the pose fixed" helps a generator. "Often confused with a pan" only helps a person.
const isInstruction = text => /^(avoid|do not|don't|never|always|keep|use|limit|hold|leave|stay)\b/i.test(text);

// ---------- Recall ----------

// The example sentence with the term left out, or the definition when the sentence never says the term.
export function fillTheGap({title, aka = [], sentence, definition}) {
  const names = [title, ...aka].sort((a, b) => b.length - a.length);
  const blankOut = text => names.reduce((result, name) => result.replace(namePattern(name), "_____"), text);
  const question = blankOut(sentence);
  return question === sentence ? {question: blankOut(definition), from: "definition"} : {question, from: "sentence"};
}

// Finds a name with any spacing or hyphens and simple endings: "Dolly zoom" also finds "dolly-zooms".
function namePattern(name) {
  const parts = name.match(/[\p{L}\p{N}]+/gu) || [name.replace(/[^\p{L}\p{N}]/gu, "\\$&")];
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join("[^\\p{L}\\p{N}]{0,3}")}(?:e?s|e?d|ing)?(?![\\p{L}\\p{N}])`, "giu");
}
