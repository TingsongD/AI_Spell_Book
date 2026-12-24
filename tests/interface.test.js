import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {art, artKeys} from "../art.js";
import {t} from "../locales/en.js";

const read = path => fs.readFileSync(new URL(path, import.meta.url), "utf8");
const page = read("../index.html");
const scripts = fs.readdirSync(new URL("..", import.meta.url)).filter(name => name.endsWith(".js")).map(name => read(`../${name}`)).join("\n");

test("every interface string is used, and every string that is used exists", () => {
  const inPage = [...page.matchAll(/data-t="(\w+)"/g)].map(([, key]) => key);
  const inScripts = [...scripts.matchAll(/\bt\.(\w+)/g)].map(([, key]) => key);
  const formLabels = ["title", "field", "definition", "example", "why", "url"];   // app.js reads these as t[name]
  const used = new Set([...inPage, ...inScripts, ...formLabels]);
  assert.deepEqual(Object.keys(t).filter(key => !used.has(key)), [], "never used");
  assert.deepEqual([...used].filter(key => !(key in t)), [], "missing");
});

test("every element the scripts ask for is on the page", () => {
  const ids = new Set([...page.matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id));
  const asked = new Set([...scripts.matchAll(/\$\("([\w-]+)"\)/g)].map(([, id]) => id));
  assert.deepEqual([...asked].filter(id => !ids.has(id)), []);
});

test("docs/art-keys.md lists exactly the drawings that exist", () => {
  const listed = [...read("../docs/art-keys.md").matchAll(/^\| `(\w+)` \|/gm)].map(([, key]) => key);
  assert.deepEqual(listed, artKeys);
  assert.equal(new Set(artKeys.map(art)).size, artKeys.length);
});
