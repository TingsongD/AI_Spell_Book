import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {buildIndexes, findEverydayNames, readBook, staleFiles} from "../scripts/build-index.mjs";
import {relatedWords} from "../scripts/related-words.mjs";
import {books, fixtureBook, hasRealBook} from "./helpers.js";

test("the real book is present", {skip: hasRealBook ? false : "book/en has no topic files yet"}, () => assert.ok(hasRealBook));

for (const [name, folder] of books) {
  test(`${name}: every topic file follows docs/entry-format.md`, () => {
    assert.deepEqual(readBook(folder).problems, []);
  });
  test(`${name}: the index is up to date (npm run index)`, () => {
    assert.deepEqual(staleFiles(folder, buildIndexes(folder).files), []);
  });
}

const entry = (title, change = {}) => ({
  title, aka: [], plain: ["one way to say it", "another way to say it"],
  definition: "What it is.", sentence: "How it sounds.", method: "What to do.", prompt: "A prompt.", use: "chat", ...change,
});

// Writes {"video/pans.json": {...}} to a new temporary folder.
function writeBook(files) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "spell-book-"));
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(folder, name)), {recursive: true});
    fs.writeFileSync(path.join(folder, name), typeof content === "string" ? content : JSON.stringify(content));
  }
  return folder;
}
const pans = entries => ({"video/pans.json": {topic: "Pans", art: "rig", entries}});

test("bad data is refused with a message that says where and what", () => {
  const cases = [
    [pans([entry("Pan", {method: ""})]), /pans\.json, "Pan": "method" is missing/],
    [pans([entry("Pan", {plain: ["only one"]})]), /"plain" must be a list of 2 to 4/],
    [pans([entry("Pan", {aka: undefined})]), /"aka" must be a list/],
    [pans([entry("Pan", {use: "movie"})]), /unknown use "movie"/],
    [pans([entry("Pan", {evidence: "E"})]), /unknown evidence "E"/],
    [pans([entry("Pan", {source: "http://example.org"})]), /bad source link/],
    [pans([entry("Pan", {listed: ["example.org"]})]), /"listed" must be a list of https links/],
    [pans([entry("Pan", {cautoin: "x"})]), /unknown key "cautoin"/],
    [pans([entry("Pan", {also: [{field: "knitting", topic: "Pans"}]})]), /unknown field "knitting"/],
    [pans([entry("Pan", {also: [{field: "video", topic: "Pots"}]})]), /unknown topic "Pots" in video/],
    [pans([entry("Whip pan"), entry("Whip-pan")]), /"Whip-pan": the title is already used in video\/pans\.json/],
    [{"video/pans.json": {topic: "Pans", art: "frying", entries: []}}, /unknown art key "frying"/],
    [{"video/pan.json": {topic: "Pans", art: "rig", entries: []}}, /belongs in pans\.json/],
    [{"video/pans.json": "{"}, /not valid JSON/],
    [{"knitting/pans.json": {topic: "Pans", art: "rig", entries: []}}, /knitting\/: not a field/],
  ];
  for (const [files, message] of cases) {
    const {problems, files: written} = buildIndexes(writeBook(files));
    assert.match(problems.join("\n"), message);
    assert.equal(problems.length, 1, problems.join("\n"));
    assert.equal(written.size, 0);
  }
});

test("the same title may exist in two fields", () => {
  const topic = {topic: "Pans", art: "rig", entries: [entry("Pan")]};
  assert.deepEqual(readBook(writeBook({"video/pans.json": topic, "image/pans.json": topic})).problems, []);
});

test("a changed entry makes the index stale", () => {
  const folder = writeBook(pans([entry("Pan")]));
  const {files} = buildIndexes(folder);
  assert.equal(staleFiles(folder, files).length, files.size);
  fs.mkdirSync(path.join(folder, "index"));
  for (const [name, text] of files) fs.writeFileSync(path.join(folder, "index", name), text);
  assert.deepEqual(staleFiles(folder, buildIndexes(folder).files), []);
  fs.writeFileSync(path.join(folder, "video/pans.json"), JSON.stringify(pans([entry("Pan"), entry("Tilt")])["video/pans.json"]));
  assert.deepEqual(staleFiles(folder, buildIndexes(folder).files), ["video.json"]);
});

test("the index is the same on every run", () => {
  assert.deepEqual([...buildIndexes(fixtureBook).files], [...buildIndexes(fixtureBook).files]);
});

test("everyday names are found by counting their use in other fields", () => {
  let number = 0;
  const say = sentence => entry(`Example ${++number}`, {sentence});
  const topic = (...entries) => [{entries}];
  const book = new Map([
    ["coding", topic(entry("Set"), entry("Idempotency"), entry("DRY"))],
    ["video", topic(say("set the lamp down"), entry("Bokeh"), say("dry leaves"))],
    ["image", topic(say("set of three"), say("bokeh"), say("soft bokeh"), say("bokeh again"), say("a dry field"))],
    ["gtm", topic(say("set a price"), say("AI and more AI"))],
    ["business", topic(say("sets of numbers"), say("AI"))],
    ["ai", topic(entry("AI"), entry("Token"), say("idempotency"))],
    ["psychology", topic(say("the AI said so"), say("a sage"))],
    ["consumer", topic(entry("Sage"))],
  ]);
  const everyday = findEverydayNames(book, ["sage"]);
  assert.deepEqual(everyday.get("coding"), ["dry", "set"], "DRY stays a term in capitals, dry is a word");
  assert.deepEqual(everyday.get("video"), [], "bokeh is used by one sister field only");
  assert.deepEqual(everyday.get("ai"), ["AI", "ai"], "AI is everyday even in capitals");
  assert.deepEqual(everyday.get("consumer"), ["sage"], "from everyday-words.txt");
});

test("words that are used together end up close to each other", () => {
  const entries = Array.from({length: 600}, (_, at) => {
    const home = at % 2 === 0;
    return entry(`Thing ${at}`, {
      definition: home ? "A landlord and a tenant sign a lease." : "A baker and a cook knead the dough.",
      prompt: home ? "Ask the tenant about the lease." : "Ask the cook about the dough.",
    });
  });
  const {size, words: list, vectors} = relatedWords(entries, 2);
  const bytes = new Int8Array(Buffer.from(vectors, "base64")), names = list.split(" ");
  const direction = word => { const from = names.indexOf(word) * size; assert.ok(from >= 0, word); return [...bytes.slice(from, from + size)]; };
  const likeness = (a, b) => { const [x, y] = [direction(a), direction(b)], dot = (p, q) => p.reduce((sum, n, i) => sum + n * q[i], 0); return dot(x, y) / Math.sqrt(dot(x, x) * dot(y, y)); };
  assert.ok(likeness("landlord", "tenant") > likeness("landlord", "baker") + 0.5);
  assert.deepEqual(relatedWords(entries.slice(0, 10)), {size: 64, words: "", vectors: ""}, "a small book has too little text");
});
