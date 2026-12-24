import test from "node:test";
import assert from "node:assert/strict";
import {buildBook, cachedReader, cardsOf, directionsTopic, fieldIds, findCards, loadBook, loadDetails, prepare, sameNamed, topicIn, topicsOf} from "../catalog.js";
import {seed, t} from "../locales/en.js";
import {noteCard} from "../notes.js";
import {books, fixtureBook, goesBy, openBook, readerFor} from "./helpers.js";

const book = await openBook(fixtureBook);
const titles = cards => cards.map(card => card.title);
const search = (query, filters = {}) => findCards(book, {query, ...filters});

for (const [name, folder] of books) {
  test(`${name}: ids are unique, fields have labels, and details load`, async () => {
    const book = await openBook(folder);
    assert.ok(book.entries.length >= 50);
    assert.equal(new Set(book.entries.map(card => card.id)).size, book.entries.length);
    const read = readerFor(folder);
    for (const id of fieldIds) {
      assert.ok(t.fieldLabels[id], `label for ${id}`);
      const [first] = cardsOf(book, id);
      if (!first) continue;   // a field may still be empty while the book is being written
      const card = await loadDetails(read, first);
      assert.ok(card.sentence && card.method && card.prompt && card.use, first.id);
      assert.ok(t.pasteInto[card.use]);
    }
  });

  test(`${name}: every entry can be found by its own title and other names`, async () => {
    const book = await openBook(folder);
    const step = Math.ceil(book.entries.length / 300);   // a sample is enough for a big book
    for (const card of book.entries.filter((_, at) => at % step === 0)) {
      for (const name of [card.title, ...card.aka]) {
        assert.ok(findCards(book, {query: name}).slice(0, 12).some(hit => goesBy(hit, name)), `${card.id}: ${name}`);
      }
    }
  });
}

// ---------- Browsing ----------

test("a field lists its topics by name and keeps the order of the file", () => {
  assert.deepEqual(topicsOf(book, "video"), ["Camera movement", "Common directions", "Editing", "Framing and angles", "Story and hooks"]);
  assert.deepEqual(titles(findCards(book, {field: "video", topic: "Editing"})), ["J-cut", "Match on action", "Match cut"]);
});

test("all fields and a chosen letter are alphabetical", () => {
  const all = titles(findCards(book));
  assert.equal(all.length, book.entries.length);
  assert.deepEqual(all.slice(0, 3), ["Anchoring", "Attention", "Bokeh"]);
  assert.deepEqual(titles(findCards(book, {letter: "l"})).slice(0, 3), ["Leading", "Less is more", "Loss aversion"]);
  assert.deepEqual(titles(findCards(book, {field: "gtm", letter: "c"})),
    ["Call to action", "Cart abandonment", "Conversion rate", "Cost per mille", "Creative fatigue", "Customer acquisition cost"]);
  assert.deepEqual(findCards(book, {letter: "0"}), []);
});

test("a cross-listed entry counts and shows in the other field, once in the whole book", () => {
  const hook = book.byId.get("video:hook");
  assert.ok(cardsOf(book, "gtm").includes(hook));
  assert.equal(findCards(book, {field: "gtm", topic: "Ads and creative"}).at(-1), hook, "after the topic's own entries");
  assert.equal(topicIn(hook, "gtm"), "Ads and creative");
  assert.equal(topicIn(hook, "video"), "Story and hooks");
  assert.equal(findCards(book, {query: "hook"}).filter(card => card === hook).length, 1);
});

test("Common directions gathers sayings from every field", () => {
  const directions = findCards(book, {field: "directions"});
  assert.ok(directions.every(card => card.topic === directionsTopic));
  assert.deepEqual([...new Set(directions.map(card => card.fieldId))], ["video", "design", "coding", "gtm", "business", "consumer"]);
  assert.deepEqual(titles(findCards(book, {field: "directions", query: "shift left"})), ["Shift left"]);
});

test("the same title in two fields gives two entries that point to each other", () => {
  const video = book.byId.get("video:low-angle-shot"), image = book.byId.get("image:low-angle-shot");
  assert.ok(video && image);
  assert.deepEqual(sameNamed(book, video), [image]);
  assert.deepEqual(sameNamed(book, image), [video]);
});

// ---------- Starter plates ----------

test("starter plates keep their short ids and link to an entry when there is one", () => {
  assert.deepEqual(book.starters.map(card => [card.id, card.entryId]), [
    ["matched", undefined], ["margin", "business:contribution-margin"], ["anchor", "psychology:anchoring"],
    ["state", "coding:state-machine"], ["hierarchy", "design:visual-hierarchy"], ["cut", "video:match-on-action"],
  ]);
  assert.ok(book.starters.every(card => card.example && card.source && card.recall && card.trap && card.method));
  assert.equal(findCards(book, {field: "starter"}).length, 6);
  assert.deepEqual(search("visual hierarchy").slice(0, 2).map(card => card.id).sort(), ["design:visual-hierarchy", "image:visual-hierarchy"]);
  assert.ok(search("matched comparison").some(card => card.id === "matched"), "a plate without an entry can still be found");
});

test("without a book the starter plates still work", async () => {
  const empty = await buildBook([], seed, t.fieldLabels);
  assert.equal(findCards(empty).length, 6);
  assert.equal(findCards(empty, {query: "anchoring"})[0].id, "anchor");
});

// ---------- Loading ----------

test("a failed file is asked for again, a good one is read once", async () => {
  const asked = [];
  let broken = true;
  const good = readerFor(fixtureBook);
  const read = cachedReader(async path => {
    asked.push(path);
    if (broken && path === "index/ai.json") throw new Error("offline");
    return good(path);
  });
  await assert.rejects(loadBook(read, seed, t.fieldLabels), /offline/);
  broken = false;
  assert.equal((await loadBook(read, seed, t.fieldLabels)).entries.length, book.entries.length);
  assert.equal(asked.filter(path => path === "index/ai.json").length, 2);
  assert.equal(asked.length, fieldIds.length + 2);   // every field, the related words, and the failed one again
});

test("a card that its topic file no longer holds is an error, not a half-empty card", async () => {
  await assert.rejects(loadDetails(async () => ({entries: []}), book.entries[0]), /is not in/);
});

// ---------- Search ----------

const firstHits = [
  ["RAG", "Retrieval-augmented generation"],
  ["rag", "Retrieval-augmented generation"],
  ["POV", "Point-of-view shot"],
  ["CPM", "Cost per mille"],
  ["orbit", "Orbit shot"],
  ["dolly z", "Dolly zoom"],
  ["zoom", "Dolly zoom"],
  ["jcut", "J-cut"],
  ["j cut", "J-cut"],
  ["match-on-action", "Match on action"],
  ["low angle", "Low-angle shot"],
  ["few shot", "Few-shot prompting"],
  ["dont tell", "Show, don't tell"],
  ["idempotent", "Idempotency"],
  ["the camera circles around her", "Orbit shot"],
  ["the sound of the next scene starts early", "J-cut"],
  ["AI makes things up", "Hallucination"],
  ["people add to cart but never pay", "Cart abandonment"],
  ["ad stops working after people see it too many times", "Creative fatigue"],
  ["warm light before sunset", "Golden hour"],
  ["months until we run out of money", "Runway"],
];
test("search finds names, short forms and plain descriptions", () => {
  for (const [query, title] of firstHits) assert.equal(search(query)[0]?.title, title, query);
});

test("a short form in capitals prefers the exact other name", () => {
  assert.deepEqual(titles(search("CI")).slice(0, 2).sort(), ["Confidence interval", "Continuous integration"]);
});

test("names come before descriptions, and definitions come last", () => {
  assert.deepEqual(titles(search("hook")).slice(0, 1), ["Hook"]);
  const found = titles(search("model"));
  assert.ok(found.indexOf("Attention") < found.indexOf("State machine"), "plain description before definition");
});

test("spelling and word endings do not matter in search", () => {
  for (const [a, b] of [["grey centre", "gray center"], ["optimisation", "optimization"], ["kernings", "kerning"]]) {
    assert.deepEqual(titles(search(a)), titles(search(b)), `${a} = ${b}`);
  }
});

test("nonsense finds nothing, and an empty search lists everything", () => {
  assert.deepEqual(search("zzzzzzzzzz"), []);
  assert.equal(search("  ").length, book.entries.length);
});

test("search in one field can miss what the whole book has", () => {
  assert.deepEqual(search("kerning", {field: "coding"}), []);
  assert.equal(search("kerning")[0].title, "Kerning");
});

test("saved notes are found under all fields and in their own tab", () => {
  const notes = [prepare(noteCard({id: "n1", title: "Dress rehearsal light", definition: "Light a rehearsal like the real take."}))];
  assert.equal(findCards(book, {query: "dress rehearsal"}, notes)[0].id, "n1");
  assert.equal(findCards(book, {field: "notes"}, notes).length, 1);
});
