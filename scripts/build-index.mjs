// Checks every topic file and writes the small index the app loads first.
//   npm run index              write <book>/index/<field>.json and <book>/index/related.json
//   npm run index -- --check   only say whether the committed index is up to date
//   npm run index -- path      use another book folder (default: book/en)
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {artKeys} from "../art.js";
import {fieldIds} from "../catalog.js";
import {validSource} from "../core.js";
import {isAcronym, isSmallWord, nameKey, rawWords, slug, stem, words} from "../text.js";
import {relatedWords} from "./related-words.mjs";

const uses = ["video", "image", "audio", "chat", "code"];
const evidenceGrades = ["A", "B", "C", "D"];
const requiredText = ["title", "definition", "sentence", "method", "prompt"];
const knownKeys = new Set([...requiredText, "aka", "plain", "use", "caution", "evidence", "source", "listed", "also", "asks"]);
const isText = value => typeof value === "string" && value.trim() !== "";
const isTextList = value => Array.isArray(value) && value.every(isText);

// Reads <book>/<field>/<topic-slug>.json. Returns the topics per field and every problem found.
export function readBook(folder) {
  const problems = [];
  const book = new Map(fieldIds.map(field => [field, readField(folder, field, problems)]));
  for (const name of fs.readdirSync(folder, {withFileTypes: true})) {
    if (name.isDirectory() && name.name !== "index" && !book.has(name.name)) problems.push(`${name.name}/: not a field listed in catalog.js`);
  }
  for (const [field, topics] of book) checkField(field, topics, book, problems);
  return {book, problems};
}

function readField(folder, field, problems) {
  const dir = path.join(folder, field), topics = [];
  if (!fs.existsSync(dir)) return topics;
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith(".json")).sort()) {
    const where = `${field}/${file}`;
    try {
      const {topic, art, entries} = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      if (!isText(topic) || !Array.isArray(entries)) problems.push(`${where}: needs "topic", "art" and a list of "entries"`);
      else topics.push({where, topic, art, entries, slug: file.slice(0, -".json".length)});
    } catch (error) {
      problems.push(`${where}: not valid JSON (${error.message})`);
    }
  }
  return topics.sort((a, b) => a.topic < b.topic ? -1 : 1);
}

function checkField(field, topics, book, problems) {
  const seen = new Map();
  for (const {where, topic, art, entries, slug: fileSlug} of topics) {
    if (fileSlug !== slug(topic)) problems.push(`${where}: topic "${topic}" belongs in ${slug(topic)}.json`);
    if (!artKeys.includes(art)) problems.push(`${where}: unknown art key "${art}" (see docs/art-keys.md)`);
    entries.forEach((entry, at) => {
      const say = text => problems.push(`${where}, ${isText(entry?.title) ? `"${entry.title}"` : `entry ${at + 1}`}: ${text}`);
      if (typeof entry !== "object" || entry === null) return say("is not an entry");
      checkEntry(entry, field, topic, book, say);
      if (!isText(entry.title)) return;
      const id = slug(entry.title);
      if (!id) say("the title has no letters or digits");
      if (seen.has(id)) say(`the title is already used in ${seen.get(id)}`);
      seen.set(id, where);
    });
  }
}

function checkEntry(entry, field, topic, book, say) {
  for (const key of requiredText) if (!isText(entry[key])) say(`"${key}" is missing`);
  for (const key of Object.keys(entry)) if (!knownKeys.has(key)) say(`unknown key "${key}"`);
  if (!isTextList(entry.aka)) say('"aka" must be a list of names ([] if there are none)');
  if (!isTextList(entry.plain) || entry.plain.length < 2 || entry.plain.length > 4) say('"plain" must be a list of 2 to 4 descriptions');
  if (entry.asks !== undefined && !(isTextList(entry.asks) && entry.asks.length)) say('"asks" must be a list of things people type: leave it out if there are none');
  if (!uses.includes(entry.use)) say(`unknown use "${entry.use}" (${uses.join(", ")})`);
  if (entry.evidence !== undefined && !evidenceGrades.includes(entry.evidence)) say(`unknown evidence "${entry.evidence}" (${evidenceGrades.join(", ")})`);
  if (entry.caution !== undefined && !isText(entry.caution)) say('"caution" is empty: leave it out instead');
  if (entry.source !== undefined && !validSource(entry.source)) say(`bad source link "${entry.source}" (https only)`);
  if (entry.listed !== undefined && !(isTextList(entry.listed) && entry.listed.every(validSource))) say('"listed" must be a list of https links');
  if (entry.also === undefined) return;
  if (!Array.isArray(entry.also)) return say('"also" must be a list of {field, topic}');
  for (const place of entry.also) {
    if (!book.has(place?.field)) say(`"also" names an unknown field "${place?.field}"`);
    else if (!book.get(place.field).some(other => other.topic === place.topic)) say(`"also" names an unknown topic "${place.topic}" in ${place.field}`);
    else if (place.field === field && place.topic === topic) say('"also" repeats the entry\'s own place');
  }
}

// ---------- Everyday words ----------
// Names such as "Set", "State" or "Hook" are also ordinary words, so the matcher must not trust them alone.
// A name of one word is everyday when entries of other fields keep using that word. The one other field that
// uses it most is left out of the count, because sister fields share real terms (bokeh in video and in image).
// Short forms are counted as typed: "RICE" can be a rare term although "rice" is an ordinary word. In small letters
// they are everyday when other fields write them that way, unless capitals are far more usual: "seo" still means SEO.
// everyday-words.txt adds words that the count misses.

export function findEverydayNames(book, extraWords = []) {
  const used = countUses(book), extra = new Set(extraWords.map(nameKey));
  const outside = (word, field) => {
    const counts = [...(used.byWord.get(word) || [])].filter(([other]) => other !== field).map(([, count]) => count).sort((a, b) => b - a);
    return counts.slice(1).reduce((sum, count) => sum + count, 0);
  };
  const often = Math.max(2, used.totalWords / 100000);
  const total = counts => [...(counts?.values() || [])].reduce((sum, count) => sum + count, 0);
  const isOrdinary = (lower, name, field) => {
    const small = used.lowerCase.get(lower), all = total(small);
    return all - (small?.get(field) || 0) >= 2 && all >= total(used.byWord.get(name)) / 2;
  };
  return new Map([...book].map(([field, topics]) => {
    const everyday = new Set();
    for (const {title, aka} of topics.flatMap(topic => topic.entries)) for (const name of [title, ...aka]) {
      const lower = name.toLowerCase(), parts = rawWords(name);
      if (extra.has(nameKey(name))) everyday.add(lower);
      if (parts.length !== 1) continue;
      if (isAcronym(name)) {
        if (outside(name, field) >= often) everyday.add(name).add(lower);
        else if (isOrdinary(lower, name, field)) everyday.add(lower);
      } else if (outside(stem(lower), field) >= often) everyday.add(lower);
    }
    return [field, [...everyday].sort()];
  }));
}

// In how many entries of each field a word is used: by stem, and for short forms as typed.
function countUses(book) {
  const byWord = new Map(), lowerCase = new Map();   // word -> field -> entries
  const add = (map, word, field) => {
    if (!map.has(word)) map.set(word, new Map());
    map.get(word).set(field, (map.get(word).get(field) || 0) + 1);
  };
  let totalWords = 0;
  for (const [field, topics] of book) for (const entry of topics.flatMap(topic => topic.entries)) {
    const typed = rawWords([entry.title, ...entry.aka, ...entry.plain, entry.definition, entry.sentence, entry.method, entry.prompt].join("\n"));
    totalWords += typed.length;
    const seen = new Set();
    for (const word of typed) {
      if (isAcronym(word)) seen.add(word);
      else seen.add(stem(word.toLowerCase()));
    }
    for (const word of seen) add(byWord, word, field);
    for (const word of new Set(typed.filter(item => item === item.toLowerCase()))) add(lowerCase, word, field);
  }
  return {byWord, lowerCase, totalWords};
}

// ---------- Writing ----------

// One entry per line keeps changes readable in git. The row order is explained in docs/entry-format.md.
function indexText(field, topics, everyday) {
  const rows = topics.flatMap(({entries}, at) => entries.map(entry => {
    const {title, aka, plain, definition, also = []} = entry;
    return [title, aka, plain, definition, at, moreWords(entry), ...(also.length ? [also.map(place => [place.field, place.topic])] : [])];
  }));
  const list = items => items.length ? `[\n${items.map(item => JSON.stringify(item)).join(",\n")}\n]` : "[]";
  return `{"field":${JSON.stringify(field)},\n"topics":${list(topics.map(topic => [topic.topic, topic.slug, topic.art]))},\n` +
    `"everyday":${JSON.stringify(everyday)},\n"entries":${list(rows)}}\n`;
}

// What "asks" adds to the words that the search already gets from the rest of the row, as stems.
function moreWords({title, aka, plain, definition, asks = []}) {
  const known = new Set(words([title, ...aka, ...plain, definition].join(" . ")));
  return [...new Set(words(asks.join(" . ")))].filter(word => !isSmallWord(word) && !known.has(word)).join(" ");
}

export function buildIndexes(folder) {
  const {book, problems} = readBook(folder);
  if (problems.length) return {problems, files: new Map()};
  const extraWords = fs.readFileSync(new URL("./everyday-words.txt", import.meta.url), "utf8")
    .replace(/^#.*$/gm, "").split(/[,\n]/).map(name => name.trim()).filter(Boolean);
  const everyday = findEverydayNames(book, extraWords);
  const files = new Map([...book].map(([field, topics]) => [`${field}.json`, indexText(field, topics, everyday.get(field))]));
  const entries = [...book.values()].flatMap(topics => topics.flatMap(topic => topic.entries));
  files.set("related.json", JSON.stringify(relatedWords(entries)) + "\n");
  return {problems, files};
}

export function staleFiles(folder, files) {
  return [...files].filter(([name, text]) => {
    const file = path.join(folder, "index", name);
    return !fs.existsSync(file) || fs.readFileSync(file, "utf8") !== text;
  }).map(([name]) => name);
}

function main(args) {
  const check = args.includes("--check");
  const folder = args.find(arg => !arg.startsWith("--")) || fileURLToPath(new URL("../book/en", import.meta.url));
  if (!fs.existsSync(folder)) throw new Error(`No book folder at ${folder}`);
  const {problems, files} = buildIndexes(folder);
  if (problems.length) {
    console.error(problems.slice(0, 100).join("\n"));
    throw new Error(`${problems.length} problem${problems.length === 1 ? "" : "s"} found. The index was not changed.`);
  }
  const stale = staleFiles(folder, files);
  if (check) {
    if (stale.length) throw new Error(`The index is out of date: ${stale.join(", ")}. Run "npm run index".`);
    return console.log("The index is up to date.");
  }
  fs.mkdirSync(path.join(folder, "index"), {recursive: true});
  for (const name of stale) fs.writeFileSync(path.join(folder, "index", name), files.get(name));
  console.log(`${files.size} index files checked, ${stale.length} written.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; }
}
