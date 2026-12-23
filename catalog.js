// The book in memory: loading, browsing and searching.
// Nothing here touches the page, so the tests can run it in Node on the real book.
import {createFinder} from "./finder.js";
import {isAcronym, isSmallWord, keyOf, nameKey, normalize, slug, words} from "./text.js";

// Fields by tab. To add one: a line here, its label in locales/en.js, and a folder in the book.
export const fieldGroups = [
  {id: "create", fields: [
    {id: "video", ink: "#7a4348", tint: "#ede0df"},
    {id: "image", ink: "#67446d", tint: "#ede3ec"},
    {id: "design", ink: "#8a4a2b", tint: "#f3e4d9"},
    {id: "writing", ink: "#3b4a78", tint: "#e3e6f1"},
    {id: "fiction", ink: "#7b3f63", tint: "#f0e0ea"},
  ]},
  {id: "build", fields: [
    {id: "coding", ink: "#315843", tint: "#dfebe1"},
    {id: "ai", ink: "#345569", tint: "#e3e8eb"},
    {id: "data", ink: "#1f5c55", tint: "#d9ebe7"},
    {id: "tech", ink: "#4a4f57", tint: "#e6e8ea"},
  ]},
  {id: "work", fields: [
    {id: "gtm", ink: "#725217", tint: "#f1e8d4"},
    {id: "business", ink: "#3f4f63", tint: "#e4e7ec"},
    {id: "consumer", ink: "#2d5f5f", tint: "#dcebea"},
    {id: "careers", ink: "#5a5220", tint: "#ecead2"},
    {id: "productivity", ink: "#446018", tint: "#e6edd6"},
    {id: "law", ink: "#5c3d2e", tint: "#ede3dc"},
  ]},
  {id: "learn", fields: [
    {id: "learning", ink: "#1e5a7a", tint: "#dbe9f1"},
    {id: "research", ink: "#4d4783", tint: "#e5e3f2"},
    {id: "languages", ink: "#7a3a2f", tint: "#f2dfda"},
    {id: "psychology", ink: "#5b4a7a", tint: "#e8e4f0"},
  ]},
  {id: "life", fields: [
    {id: "health", ink: "#8a2f45", tint: "#f5dfe4"},
    {id: "relationships", ink: "#8b3d5d", tint: "#f5e0e9"},
    {id: "cooking", ink: "#85461a", tint: "#f5e5d3"},
    {id: "home", ink: "#5d4b1c", tint: "#eee6cf"},
  ]},
];
export const fields = fieldGroups.flatMap(group => group.fields);
export const fieldIds = fields.map(field => field.id);
export const directionsTopic = "Common directions";

// ---------- Loading ----------

// Reads each file once. A file that failed is forgotten, so asking again tries again.
export function cachedReader(readJson) {
  const files = new Map();
  return path => {
    if (!files.has(path)) {
      const file = readJson(path);
      files.set(path, file);
      file.catch(() => files.delete(path));
    }
    return files.get(path);
  };
}

// pause() is awaited between steps, so that the page can keep responding to typing.
// onListed(book) is called as soon as the book can be browsed. The search is ready when the promise resolves.
export async function loadBook(read, starters, labels, {pause, onListed} = {}) {
  const [related, ...indexes] = await Promise.all([
    read("index/related.json").catch(() => null),   // the search also works without it, only less well
    ...fieldIds.map(id => read(`index/${id}.json`)),
  ]);
  return buildBook(indexes, starters, labels, {related, pause, onListed});
}

// The index holds only what lists, search and matching need. The rest of a card is in its topic file.
export async function loadDetails(read, card) {
  if (card.kind !== "entry") return card;
  const {entries} = await read(card.file);
  const entry = entries.find(item => item.title === card.title);
  if (!entry) throw new Error(`"${card.title}" is not in ${card.file}`);
  return {...card, ...entry};
}

// With no indexes this is a working book that holds only the starter plates.
export async function buildBook(indexes, starters, labels, {related = null, pause = async () => {}, onListed = () => {}} = {}) {
  const entries = indexes.flatMap(index => index.entries.map(row => entryCard(row, index, labels)));
  const byId = new Map(entries.map(card => [card.id, card]));
  const plates = starters.map(seed => ({
    ...seed, kind: "starter", use: "chat", caution: seed.trap,
    entryId: seed.entries.find(id => byId.has(id)),
  }));
  const cards = [...entries, ...plates], cardsWith = new Map(), names = new Map(), finder = createFinder(related);
  const book = {
    entries, byId, starters: plates,
    // A plate whose concept has a full entry would only show the same thing twice.
    alphabetical: sortByTitle(entries), lonePlates: plates.filter(plate => !plate.entryId),
    directions: entries.filter(card => card.places.some(place => place.topic === directionsTopic)),
    shelves: buildShelves(indexes, entries),
    everyday: new Map(indexes.map(index => [index.field, new Set(index.everyday)])),
    cardsWith,   // word -> the cards that use it anywhere
    names,       // name key -> the cards that answer to it
    weigh: rarity(cardsWith, cards.length),
    finder,      // ranks cards by a description in everyday words
    searchable: false,
  };
  onListed(book);

  const forAll = async work => {
    for (let at = 0; at < cards.length; at += 200) {
      await pause();
      cards.slice(at, at + 200).forEach(work);
    }
  };
  await forAll(card => {
    prepare(card);
    for (const word of wordsIn(card.allWords)) add(cardsWith, word, card);
    if (!card.entryId) finder.add(card);
  });
  await forAll(card => addNames(book, names, card));   // needs to know how rare every word is
  book.searchable = true;
  return book;
}

function entryCard([title, aka, plain, definition, topicAt, more, also = []], index, labels) {
  const [topic, topicSlug, art] = index.topics[topicAt];
  return {
    id: `${index.field}:${slug(title)}`, kind: "entry",
    title, aka, plain, definition, more, topic, art,
    fieldId: index.field, field: labels[index.field],
    file: `${index.field}/${topicSlug}.json`,
    places: [[index.field, topic], ...also].map(([field, topic]) => ({field, topic})),
  };
}

// field -> topic -> cards. A cross-listed card follows the topic's own cards.
function buildShelves(indexes, entries) {
  const shelves = new Map(fieldIds.map(id => [id, new Map()]));
  for (const {field, topics} of indexes) for (const [name] of topics) shelves.get(field).set(name, []);
  for (const card of entries) shelves.get(card.fieldId).get(card.topic).push(card);
  for (const card of entries) for (const {field, topic} of card.places.slice(1)) shelves.get(field)?.get(topic)?.push(card);
  return shelves;
}

// The title without spaces and accents, for sorting and first letters.
const startOf = card => card.start ??= normalize(card.title).replaceAll(" ", "");
const sortByTitle = cards => [...cards].sort((a, b) => startOf(a) < startOf(b) ? -1 : 1);
function add(map, key, item) {
  const list = map.get(key);
  if (list) list.push(item); else map.set(key, [item]);
}

// ---------- Words worked out once per card ----------

// Word lists are kept as text with spaces around every word, so that text.includes(" word ") finds whole words.
const padded = list => ` ${list.join(" ")} `;
const wordsIn = text => text.slice(1, -1).split(" ");

export function prepare(card) {
  const topic = words([card.topic, card.field].filter(Boolean).join(" ")), definition = words(card.definition || "");
  const all = new Set([...topic, ...definition]);
  card.names = [card.title, ...(card.aka || [])].map(text => {
    const list = words(text);
    list.forEach(word => all.add(word));
    return {text, key: keyOf(list), start: normalize(text).replaceAll(" ", ""), words: padded(list), size: list.length};
  });
  card.lines = (card.plain || []).map(text => {
    const list = [...new Set(words(text).filter(word => !isSmallWord(word)))];
    list.forEach(word => all.add(word));
    return {words: padded(list)};
  });
  card.topicWords = padded(topic);
  card.definitionWords = padded(definition);
  card.allWords = padded([...all]);
  return card;
}

// How telling a word is: near 0 when most cards use it, 1 when hardly any card does.
function rarity(cardsWith, total) {
  const top = Math.log(total + 1);
  return word => isSmallWord(word) ? 0 : 1 - Math.log(cardsWith.get(word)?.length || 1) / top;
}

const weightOf = (book, text) => wordsIn(text).reduce((sum, word) => sum + book.weigh(word), 0);

// A weak name does not pick a card alone: an everyday word, one or two letters ("ac"), or a phrase of very common words.
export function addNames(book, names, card) {
  // A plate or a note has no field list of its own, so it is checked against all of them.
  const lists = card.kind === "entry" ? [book.everyday.get(card.fieldId)] : [...book.everyday.values()];
  const everyday = name => lists.some(list => list.has(name));
  for (const name of card.names) {
    const {text, key, size} = name;
    if (!key) continue;
    const weight = weightOf(book, name.words), telling = wordsIn(name.words).filter(word => !isSmallWord(word)).length;
    add(names, key, {
      card, size,
      weight: weight + 0.1 * Math.max(0, telling - 1),   // words that stand together say more than the same words apart
      weak: everyday(text.toLowerCase()) || key.length < 3 || (size > 1 && weight < (telling > 1 ? 0.4 : 0.5)),
      weakInCapitals: !isAcronym(text) || everyday(text),
      isIng: /ing\b/i.test(text),
    });
  }
  return names;
}

// ---------- Browsing ----------

export const groupOf = field => fieldGroups.find(group => group.id === field || group.fields.some(({id}) => id === field));
export const topicsOf = (book, field) => [...(book.shelves.get(field)?.keys() || [])];

// The cards of a field, or of all fields in a group. Each card once.
export function cardsOf(book, id) {
  const ids = book.shelves.has(id) ? [id] : fieldGroups.find(group => group.id === id)?.fields.map(field => field.id) || [];
  return [...new Set(ids.flatMap(field => [...book.shelves.get(field).values()].flat()))];
}

// The topic a card is listed under in the field that is open.
export const topicIn = (card, field) => card.places?.find(place => place.field === field)?.topic || card.topic;

// Entries of other fields that go by this card's title.
export const sameNamed = (book, card) => [...new Set((book.names.get(nameKey(card.title)) || []).map(hit => hit.card))]
  .filter(other => other.kind === "entry" && other.fieldId !== card.fieldId);

function choosePool(book, {field, topic}, searching, notes) {
  if (field === "starter") return book.starters;
  if (field === "notes") return notes;
  if (field === "directions") return book.directions;
  if (topic) return book.shelves.get(field)?.get(topic) || [];
  if (field) return cardsOf(book, field);
  if (searching) return [...book.alphabetical, ...book.lonePlates, ...notes];
  return book.entries.length ? book.alphabetical : book.starters;
}

// "a" to "z", or "0" for titles that start with anything else.
const firstLetter = card => startOf(card).match(/^[a-z]/)?.[0] || "0";

export function findCards(book, {field = "", topic = "", letter = "", query = ""} = {}, notes = []) {
  const asked = readQuery(book, query);
  let cards = choosePool(book, {field, topic}, !!asked, notes);
  if (letter) cards = sortByTitle(cards.filter(card => firstLetter(card) === letter));
  if (!asked) return cards;
  if (!book.searchable) return byTitle(cards, query);
  const described = asDescribed(book, asked, new Set(cards)), hits = [];
  for (const card of cards) {
    const points = rank(card, asked) || described.get(card) || (card.kind === "note" ? 200 * (cover(asked, card.allWords) >= 0.5) : 0);
    if (points) hits.push({card, points});
  }
  return hits.sort((a, b) => b.points - a.points).map(hit => hit.card);
}

// ---------- Searching ----------

// All there is while the search is still being prepared: titles that contain the text, those that start with it first.
function byTitle(cards, query) {
  const text = normalize(query).replaceAll(" ", ""), at = card => startOf(card).indexOf(text);
  return cards.filter(card => at(card) >= 0).sort((a, b) => (at(a) > 0) - (at(b) > 0));
}

function readQuery(book, query) {
  const text = query.trim(), all = words(text);
  if (!all.length) return null;
  const list = [...new Set(all.filter(word => !isSmallWord(word)))];   // may be empty: "the" only finds names
  const last = list.at(-1);
  if (last?.length < 3 && !book.cardsWith.has(last)) list.pop();       // too short to guess the rest of the word
  const terms = list.map((word, at) => {
    // The last word may still be half typed, so a word the book does not know may be the start of one.
    const halfTyped = at === list.length - 1 && !book.cardsWith.has(word);
    return {word, halfTyped, find: halfTyped ? ` ${word}` : ` ${word} `, weight: halfTyped ? 0.5 : book.weigh(word) || 0.05};   // 0.05: used by every card
  });
  // Only cards that use the rarest word can hold all of them. Without a whole word, every card may.
  const whole = terms.filter(term => !term.halfTyped).map(term => book.cardsWith.get(term.word) || []);
  const likely = whole.length ? new Set(whole.reduce((least, list) => list.length < least.length ? list : least)) : null;
  return {
    text, terms, likely, key: keyOf(all), words: all.join(" "), start: normalize(text).replaceAll(" ", ""),
    weight: terms.reduce((sum, term) => sum + term.weight, 0) || 1,
  };
}

// Which share of the question a piece of text covers, counting rare words more.
function cover(asked, text) {
  let sum = 0;
  for (const term of asked.terms) if (text.includes(term.find)) sum += term.weight;
  return sum / asked.weight;
}

// Cards that fit the question as a description, with 100 to 499 points. Far weaker ones than the best are left out.
function asDescribed(book, asked, pool) {
  const alike = asked.terms.map(({word, halfTyped}) => halfTyped ? book.finder.startingWith(word) : [word]);
  const hits = book.finder.rank(alike, {limit: 400, among: pool}), top = hits[0]?.points;
  return new Map(hits.filter(hit => hit.points > 0.4 * top && hit.share > 0.25).map(hit => [hit.card, 100 + 399 * hit.points / top]));
}

const isAll = share => share > 0.999;   // shares are sums of fractions

// Steps, best first: exact name, first words of a name, all words in a name, first letters of a name, all words in the topic. Then come descriptions.
function rank(card, asked) {
  const likely = !asked.likely || asked.likely.has(card);
  let best = 0;
  for (const name of card.names) {
    let points = 0;
    if (name.key === asked.key) points = 1000 + (isAcronym(asked.text) && name.text === asked.text ? 20 : 0);
    else if (name.words.startsWith(` ${asked.words} `) || (asked.words.includes(" ") && name.start.startsWith(asked.start))) points = 900 - Math.min(name.start.length, 80);
    else if (likely && isAll(cover(asked, name.words))) points = 800 - Math.min(name.words.length, 80);
    else if (name.start.startsWith(asked.start)) points = 700 - Math.min(name.start.length, 80);   // "pric"
    if (points && name !== card.names[0]) points -= 10;
    if (points > best) best = points;
  }
  return best || (likely && isAll(cover(asked, card.topicWords)) ? 500 : 0);
}
