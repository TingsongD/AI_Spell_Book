import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {cachedReader, loadBook} from "../catalog.js";
import {seed, t} from "../locales/en.js";
import {nameKey} from "../text.js";

const folder = path => fileURLToPath(new URL(path, import.meta.url));
export const fixtureBook = folder("./fixtures/book/en");
export const realBook = folder("../book/en");

// The real book counts as present once it has a topic file.
export const hasRealBook = fs.existsSync(realBook) && fs.readdirSync(realBook, {recursive: true}).some(name => name.endsWith(".json"));
export const books = [["test book", fixtureBook], ...(hasRealBook ? [["real book", realBook]] : [])];

export const readerFor = folder => cachedReader(async path => JSON.parse(fs.readFileSync(`${folder}/${path}`, "utf8")));
export const openBook = folder => loadBook(readerFor(folder), seed, t.fieldLabels);

// True when the card goes by this name, as its title or as another name.
export const goesBy = (card, name) => card.names.some(({key}) => key === nameKey(name));
