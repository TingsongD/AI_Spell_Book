// Finds cards from a description in everyday words ("my ad stopped working because people are tired of it").
// Every card is scored on the words it shares with the question. Rare words count more, repeated words count less
// and less, and long entries get no advantage. This is the usual BM25 formula.
// Then come related words: a question about a "landlord" also fits a card that only says "tenant" and "lease".
// scripts/related-words.mjs worked out from the whole book which words belong together.
import {isSmallWord} from "./text.js";

const weights = {names: 3, plain: 2, definition: 1, more: 1};
const repeats = 1.2, lengthEffect = 0.5, closeLine = 0.5, relatedEffect = 1;

export function createFinder(related = null) {
  const cards = [], lengths = [], uses = new Map();   // uses: word -> the cards that use it, and how strongly
  const near = related?.words ? wordSpace(related) : null, directions = [];
  let sumOfLengths = 0;

  // How strongly a card uses each word. The card has to be prepared: its texts are kept there as words already.
  function countWords(card) {
    const counts = new Map();
    const count = (text, weight) => {
      for (const word of text.split(" ")) if (word && !isSmallWord(word)) counts.set(word, (counts.get(word) || 0) + weight);
    };
    for (const name of card.names) count(name.words, weights.names);
    for (const line of card.lines) count(line.words, weights.plain);
    count(card.definitionWords, weights.definition);
    if (card.more) count(card.more, weights.more);
    return counts;
  }

  function add(card) {
    const at = cards.length;
    let length = 0;
    for (const [word, weight] of countWords(card)) {
      const use = uses.get(word);
      if (use) { use.at.push(at); use.weight.push(weight); } else uses.set(word, {at: [at], weight: [weight]});
      length += weight;
    }
    cards.push(card);
    lengths.push(length);
    sumOfLengths += length;
  }

  // Worked out when a card is first in reach of a question: doing it for every card would make the start slower.
  const directionOf = at => directions[at] ??= near(countWords(cards[at]), weight => Math.log(1 + weight));

  const rarity = word => {
    const found = uses.get(word)?.at.length || 0;
    return Math.log(1 + (cards.length - found + 0.5) / (found + 0.5));
  };

  const mostPerWord = () => Math.log(cards.length + 1);   // what the rarest word is worth
  const startingWith = start => [...uses.keys()].filter(word => word.startsWith(start)).slice(0, 40);

  // The best cards first. "share" says how much of the question's weight the card covers, "fromWords" what the shared words alone are worth.
  // Each item of the question is a list of words that count as the same one: ["zoom"], or every word that starts with "zo".
  // "among" is a set of cards to choose from.
  function rank(question, {limit = 50, among = null} = {}) {
    const points = new Float64Array(cards.length), covered = new Float64Array(cards.length);
    const average = sumOfLengths / (cards.length || 1);
    let total = 0;
    for (const alike of question) {
      const best = new Map(), rare = Math.max(0, ...alike.map(rarity));
      for (const word of alike) uses.get(word)?.at.forEach((at, i) => {
        const weight = uses.get(word).weight[i];
        const sum = rare * weight * (repeats + 1) / (weight + repeats * (1 - lengthEffect + lengthEffect * lengths[at] / average));
        if (sum > (best.get(at) || 0)) best.set(at, sum);
      });
      for (const [at, sum] of best) { points[at] += sum; covered[at] += rare; }
      total += rare;
    }
    let hits = [];
    points.forEach((sum, at) => { if (sum && (!among || among.has(cards[at]))) hits.push(at); });
    hits = hits.sort((a, b) => points[b] - points[a]).slice(0, Math.max(limit, 200));
    const meant = near && near(new Map(question.filter(alike => alike.length === 1).map(([word]) => [word, 1])));
    const fromWords = new Map();
    for (const at of hits) {
      points[at] *= (1 + closeLine * closest(cards[at], question, total)) * (covered[at] / total);
      fromWords.set(at, points[at]);
      if (meant) points[at] += relatedEffect * mostPerWord() * Math.max(0, likeness(meant, directionOf(at)));
    }
    return hits.sort((a, b) => points[b] - points[a]).slice(0, limit)
      .map(at => ({card: cards[at], points: points[at], fromWords: fromWords.get(at), share: covered[at] / total}));
  }

  // How much the question and the card's most similar plain description overlap: 1 when both use the same words.
  function closest(card, question, total) {
    let most = 0;
    for (const line of card.lines) {
      const shared = question.reduce((sum, alike) => alike.some(word => line.words.includes(` ${word} `)) ? sum + Math.max(...alike.map(rarity)) : sum, 0);
      if (!shared) continue;
      line.weight ??= line.words.trim().split(" ").reduce((sum, word) => sum + rarity(word), 0);
      most = Math.max(most, shared * shared / (total * line.weight));
    }
    return most;
  }

  return {add, rank, startingWith, mostPerWord};
}

// Returns a function that adds up the directions of some words, and gives the result length 1.
function wordSpace({size, words, vectors}) {
  const placeOf = new Map(words.split(" ").map((word, place) => [word, place]));
  const bytes = Int8Array.from(atob(vectors), letter => letter.charCodeAt(0));
  return (counts, effect = weight => weight) => {
    const sum = new Float32Array(size);
    for (const [word, weight] of counts) {
      const place = placeOf.get(word);
      if (place === undefined) continue;
      const much = effect(weight);
      for (let d = 0, from = place * size; d < size; d++) sum[d] += much * bytes[from + d];
    }
    const length = Math.sqrt(likeness(sum, sum)) || 1;
    for (let d = 0; d < size; d++) sum[d] /= length;
    return sum;
  };
}

// 1 when two directions of length 1 are the same, 0 when they have nothing in common.
function likeness(a, b) {
  let sum = 0;
  for (let d = 0; d < a.length; d++) sum += a[d] * b[d];
  return sum;
}
