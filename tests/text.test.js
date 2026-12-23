import test from "node:test";
import assert from "node:assert/strict";
import {isAcronym, nameKey, slug, words} from "../text.js";

const same = (a, b) => assert.deepEqual(words(a), words(b), `${a} = ${b}`);

test("word endings, US and UK spelling and hyphens do not matter", () => {
  same("color grading", "Colour graded");
  same("gray center", "grey centre");
  same("organize", "organising");
  same("analyze behavior", "analysing behaviour");
  same("cropped photos", "cropping photo");
  same("coding", "code");
  same("modeling", "modelling");
  for (const name of ["B-roll", "b roll", "broll", "B-rolls"]) assert.equal(nameKey(name), nameKey("B-roll"));
  assert.equal(nameKey("The rule of thirds"), nameKey("rule of thirds"));
});

test("different words stay different", () => {
  for (const [a, b] of [["car", "care"], ["note", "not"], ["lens", "length"], ["marketing", "market"], ["cars", "CARR"]]) {
    assert.notEqual(nameKey(a), nameKey(b), `${a} / ${b}`);
  }
});

test("contractions lose their tail", () => {
  assert.deepEqual(words("She’ll don't the model's"), ["she", "dont", "the", "model"]);
});

test("ids keep the old rule and keep + and # apart", () => {
  assert.equal(slug("Mise-en-scène"), "mise-en-scene");
  assert.equal(slug("Q&A session"), "q-a-session");
  assert.notEqual(slug("B-tree"), slug("B+ tree"));
  assert.notEqual(slug("C#"), slug("C++"));
});

test("short forms in capitals are recognized", () => {
  for (const word of ["RAG", "CI", "B2B", "4K", "KPIs"]) assert.ok(isAcronym(word), word);
  for (const word of ["Rag", "ci", "SaaS", "I", "42"]) assert.ok(!isAcronym(word), word);
});
