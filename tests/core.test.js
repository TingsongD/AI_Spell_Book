import test from "node:test";
import assert from "node:assert/strict";
import {compile, fillTheGap, validSource} from "../core.js";
import {t} from "../locales/en.js";
import {loadDetails} from "../catalog.js";
import {books, fixtureBook, openBook, readerFor} from "./helpers.js";

const book = await openBook(fixtureBook), read = readerFor(fixtureBook);
const card = id => loadDetails(read, book.byId.get(id));

test("a prompt for a video generator is the task and the direction, nothing else", async () => {
  const orbit = await card("video:orbit-shot");
  assert.equal(compile({ask: " Orbit shot of the model in the red dress ", card: orbit}, t), [
    "Orbit shot of the model in the red dress",
    `Approach (Orbit shot): ${orbit.method}`,
    `Watch out: ${orbit.caution}`,
  ].join("\n\n"));
});

test("a caution that only explains the word stays out of a generator prompt", async () => {
  const dolly = await card("video:dolly-in");
  assert.match(dolly.caution, /^A zoom/);
  assert.ok(!compile({ask: "Move closer", card: dolly}, t).includes(dolly.caution));
});

test("a prompt for a chat assistant names the concept and asks for one check", async () => {
  const aversion = await card("psychology:loss-aversion");
  assert.equal(compile({ask: "Write a renewal email", card: aversion}, t), [
    "Task: Write a renewal email",
    `Approach (Loss aversion): ${aversion.method}`,
    `Watch out: ${aversion.caution}`,
    t.closing,
  ].join("\n\n"));
});

for (const [name, folder] of books) {
  test(`${name}: the card's own example never enters the prompt`, async () => {
    const book = await openBook(folder), read = readerFor(folder), step = Math.ceil(book.entries.length / 200);
    for (const entry of book.entries.filter((_, at) => at % step === 0)) {
      const full = await loadDetails(read, entry), prompt = compile({ask: "My own task", card: full}, t);
      assert.ok(prompt.includes(full.method) && prompt.includes(full.title), entry.id);
      assert.ok(!prompt.includes(full.sentence) && !prompt.includes(full.prompt), entry.id);
    }
  });
}

test("attachments are named with the person's notes, without orders about reading them", () => {
  const items = [{name: "clip.mp4", note: " lamp changes at 1s "}, {name: "photo.jpg", note: ""}];
  const prompt = compile({ask: "Compare the lamps", items}, t);
  assert.ok(prompt.includes("Attached material:\n- clip.mp4: lamp changes at 1s\n- photo.jpg\n"));
  assert.doesNotMatch(prompt, /do not infer|separately|undefined/i);
});

test("a note without a task still reads naturally, and nothing at all gives nothing", () => {
  assert.ok(compile({ask: "", items: [{name: "a.png", note: "the logo is crooked"}]}, t).startsWith("Task: Work from the attached material described below."));
  assert.equal(compile({ask: " ", items: [{name: "a.png", note: ""}]}, t), "");
});

test("without a card the prompt uses general framing", () => {
  assert.ok(compile({ask: "hello"}, t).includes(t.generalApproach));
});

test("the recall question blanks out every form of the term", () => {
  const ask = (title, sentence, aka = []) => fillTheGap({title, aka, sentence, definition: "A dolly zoom keeps the size."});
  assert.deepEqual(ask("Dolly zoom", "Use a dolly-zoom here, then two Dolly zooms."), {question: "Use a _____ here, then two _____.", from: "sentence"});
  assert.deepEqual(ask("Continuous integration", "Set up CI today.", ["CI"]), {question: "Set up _____ today.", from: "sentence"});
  assert.deepEqual(ask("Pan", "The panel is full of pans."), {question: "The panel is full of _____.", from: "sentence"});
  assert.deepEqual(ask("Dolly zoom", "We dollied and zoomed."), {question: "A _____ keeps the size.", from: "definition"});
});

test("only https links count as sources", () => {
  assert.ok(validSource("https://example.org"));
  for (const link of ["http://example.org", "bad link", "javascript:alert(1)", undefined]) assert.equal(validSource(link), false);
});
