import test from "node:test";
import assert from "node:assert/strict";
import {isReadable, loadNotes, noteCard, notesKey, saveNote, spareKey, withNote} from "../notes.js";

function fakeStorage(start = {}) {
  const items = new Map(Object.entries(start));
  return {getItem: key => items.get(key) ?? null, setItem: (key, text) => { items.set(key, text); }};
}
const note = (id, change = {}) => ({id, title: `Title ${id}`, field: "Marketing", definition: "A definition.", example: "An example.", trap: "A trap.", source: "https://example.org", ...change});
const ids = storage => loadNotes(storage).notes.map(card => card.id);

test("two open tabs both keep their note", () => {
  const storage = fakeStorage();
  loadNotes(storage); loadNotes(storage);   // both tabs start with an empty list
  saveNote(storage, note("from tab one"));
  saveNote(storage, note("from tab two"));
  assert.deepEqual(ids(storage), ["from tab one", "from tab two"]);
});

test("saving the same id again replaces that note only", () => {
  const storage = fakeStorage();
  for (const item of [note("a"), note("b"), note("a", {title: "New title"})]) saveNote(storage, item);
  assert.deepEqual(loadNotes(storage).notes.map(card => card.title), ["Title b", "New title"]);
});

test("there is no limit that drops the oldest note", () => {
  const storage = fakeStorage();
  for (let at = 0; at < 150; at++) saveNote(storage, note(`n${at}`));
  assert.equal(ids(storage).length, 150);
  assert.equal(ids(storage)[0], "n0");
});

test("a note that cannot be read is counted, hidden and kept", () => {
  const odd = [{id: "x"}, null, 42, {title: "no id", definition: "d", extra: [1, 2]}];
  const storage = fakeStorage({[notesKey]: JSON.stringify([...odd, note("ok")])});
  assert.deepEqual(ids(storage), ["ok"]);
  assert.equal(loadNotes(storage).unreadable, 4);
  saveNote(storage, note("new"));
  assert.deepEqual(JSON.parse(storage.getItem(notesKey)).slice(0, 4), odd);
  assert.deepEqual(ids(storage), ["ok", "new"]);
});

test("damaged text is never overwritten; new notes go next to it", () => {
  for (const damaged of ['[{"id":"cut off', '{"not":"a list"}', "null"]) {
    const storage = fakeStorage({[notesKey]: damaged});
    assert.equal(loadNotes(storage).unreadable, 1);
    saveNote(storage, note("new"));
    assert.equal(storage.getItem(notesKey), damaged);
    assert.deepEqual(ids(storage), ["new"]);
  }
  const both = fakeStorage({[notesKey]: "damaged", [spareKey]: "damaged"});
  assert.throws(() => saveNote(both, note("new")));
  assert.equal(both.getItem(spareKey), "damaged");
});

test("notes from the old version still show", () => {
  const old = {...note("old"), tags: "Title old Marketing", cue: "Title old", recall: "When?", answer: "Because.", art: "note", method: "A definition. A trap."};
  const card = noteCard(old);
  assert.equal(card.method, "A definition.", "the trap is added by the prompt itself, once");
  assert.equal(card.caution, "A trap.");
  const bare = noteCard({id: "b", title: "Bare", method: "Do it."});
  assert.ok(isReadable({id: "b", title: "Bare", method: "Do it."}));
  assert.deepEqual([bare.definition, bare.field, bare.source], ["Do it.", "", ""]);
});

test("a refused write is reported and changes nothing", () => {
  const storage = fakeStorage({[notesKey]: withNote(null, note("a"))});
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => saveNote(storage, note("b")), /Quota/);
  assert.deepEqual(ids(storage), ["a"]);
});
