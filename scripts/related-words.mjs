// Works out which words belong together, from the book itself: "landlord" ends up near "tenant" and "lease".
// Every word gets a direction in a space of a few dimensions, so that words used in the same entries point the same way.
// The search adds this to the plain count of shared words (see finder.js).
// The method is latent semantic analysis: the main directions of the entry-by-word table, found by repeated multiplication.
import {isSmallWord, words} from "../text.js";

const weights = {title: 3, aka: 3, plain: 2, asks: 1.5, definition: 1.5, sentence: 0.7, method: 0.7, prompt: 0.7, caution: 0.7};
const rounds = 4, fewestEntries = 500;   // a small book has too little text to learn from

export function relatedWords(entries, size = 64) {
  if (entries.length < fewestEntries) return {size, words: "", vectors: ""};
  const table = countWords(entries);
  let vectors = startVectors(table.words.length * size);
  for (let round = 0; round < rounds; round++) {
    vectors = multiply(table, vectors, size);
    straighten(vectors, size);
  }
  return {size, words: table.words.join(" "), vectors: inBytes(vectors, table.rarity, size)};
}

// The table as rows: entry i holds the words at[start[i]] to at[start[i + 1]], each with a value. Every row has length 1.
function countWords(entries) {
  const counted = entries.map(entry => {
    const counts = new Map();
    for (const [part, weight] of Object.entries(weights)) {
      for (const word of words([entry[part] || []].flat().join(" . "))) if (!isSmallWord(word)) counts.set(word, (counts.get(word) || 0) + weight);
    }
    return counts;
  });
  const usedIn = new Map();
  for (const counts of counted) for (const word of counts.keys()) usedIn.set(word, (usedIn.get(word) || 0) + 1);
  const list = [...usedIn.keys()].filter(word => usedIn.get(word) >= 3).sort();   // by code unit, the same everywhere
  const placeOf = new Map(list.map((word, place) => [word, place]));
  const rarity = list.map(word => Math.log(1 + (entries.length - usedIn.get(word) + 0.5) / (usedIn.get(word) + 0.5)));
  const start = [0], at = [], value = [];
  for (const counts of counted) {
    const from = value.length;
    let sum = 0;
    for (const [word, count] of counts) {
      const place = placeOf.get(word);
      if (place === undefined) continue;
      const amount = Math.log(1 + count) * rarity[place];
      at.push(place); value.push(amount); sum += amount * amount;
    }
    for (let i = from; i < value.length; i++) value[i] /= Math.sqrt(sum);
    start.push(value.length);
  }
  return {words: list, rarity, start, at: Int32Array.from(at), value: Float64Array.from(value)};
}

// Numbers that look random but are the same on every run.
function startVectors(length) {
  let state = 1;
  return Float64Array.from({length}, () => (state = state * 48271 % 2147483647) / 2147483647 - 0.5);
}

// Words to entries and back to words.
function multiply({start, at, value}, vectors, size) {
  const result = new Float64Array(vectors.length), entry = new Float64Array(size);
  for (let row = 0; row + 1 < start.length; row++) {
    entry.fill(0);
    for (let i = start[row]; i < start[row + 1]; i++) for (let d = 0, from = at[i] * size; d < size; d++) entry[d] += value[i] * vectors[from + d];
    for (let i = start[row]; i < start[row + 1]; i++) for (let d = 0, from = at[i] * size; d < size; d++) result[from + d] += value[i] * entry[d];
  }
  return result;
}

// Makes the dimensions independent of each other and equally long (Gram-Schmidt). One list per dimension is much quicker to go through.
function straighten(vectors, size) {
  const lists = Array.from({length: size}, (_, d) => Float64Array.from({length: vectors.length / size}, (_, i) => vectors[i * size + d]));
  const product = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; };
  lists.forEach((list, d) => {
    for (const other of lists.slice(0, d)) {
      const shared = product(list, other);
      for (let i = 0; i < list.length; i++) list[i] -= shared * other[i];
    }
    const length = Math.sqrt(product(list, list));
    for (let i = 0; i < list.length; i++) vectors[i * size + d] = list[i] /= length;
  });
}

// One byte per number, as base64. Rare words keep longer vectors, because they say more.
function inBytes(vectors, rarity, size) {
  const scaled = vectors.map((number, i) => number * rarity[Math.floor(i / size)]);
  const largest = scaled.map(Math.abs).sort()[Math.floor(scaled.length * 0.999)];
  return Buffer.from(Int8Array.from(scaled, number => Math.max(-127, Math.min(127, Math.round(number / largest * 127)))).buffer).toString("base64");
}
