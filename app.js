// Starts the page and connects the desk, the library and the saved notes.
// The desk works right away. The book loads after the first paint.
import {buildBook, cachedReader, cardsOf, fieldIds, loadBook, loadDetails, prepare} from "./catalog.js";
import {compile, match, suggest, validSource} from "./core.js";
import {openDesk} from "./desk.js";
import {$, button, copyFrom, count, el, format} from "./dom.js";
import {openLibrary} from "./library.js";
import {seed, t} from "./locales/en.js";
import {loadNotes, notesKey, saveNote} from "./notes.js";
import {drawPlate} from "./plate.js";
import {nameKey} from "./text.js";

// The book the app shows. Point it at "./tests/fixtures/book/en/" to run on the small test book.
const bookFolder = "./book/en/";

document.documentElement.lang = t.lang;
for (const node of document.querySelectorAll("[data-t]")) node.textContent = t[node.dataset.t];
$("ask").placeholder = t.placeholder;
$("output").ariaLabel = t.output;

const read = cachedReader(async path => {
  const answer = await fetch(bookFolder + path, {cache: "no-cache"});   // asks whether the file changed, so edits show
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return answer.json();
});
const say = text => { $("status").textContent = text; };
const nextTask = () => new Promise(done => setTimeout(done));

let book = await buildBook([], seed, t.fieldLabels);   // what the desk matches with: only the starter plates until the search is ready
let browsed = book;   // what the library shows: the whole book as soon as it is loaded
let notes = [];
let lens = null;     // the card picked by hand, or null to match from the text
let lastUsed = null; // the card behind the last composed prompt

const desk = openDesk(say);
const library = openLibrary({
  getBook: () => browsed, getNotes: () => notes, show,
  prefetch: card => loadDetails(read, card).catch(() => {}),   // a real problem shows when the card is opened
});

// ---------- Book ----------

// The book can be browsed first. Search by description and matching follow when every word is counted.
async function openBook() {
  $("retryBook").hidden = true;
  $("bookStatus").textContent = t.bookLoading;
  const starterBook = book;
  const summary = shown => format(t.catalogSummary, {count: count(shown.entries.length), fields: fieldIds.filter(id => cardsOf(shown, id).length).length});
  try {
    const whole = await loadBook(read, seed, t.fieldLabels, {
      pause: nextTask,
      onListed: listed => {
        browsed = listed;
        $("bookStatus").textContent = `${summary(listed)} ${t.searchLoading}`;
        library.refresh();
      },
    });
    book = whole;
    $("bookStatus").textContent = summary(book);
    library.refresh();
  } catch (error) {
    console.error(error);
    browsed = starterBook;
    $("bookStatus").textContent = t.bookFailed;
    $("retryBook").hidden = false;
  }
}
$("retryBook").onclick = openBook;

// ---------- Card ----------

let asked = 0;   // only the card asked for last may appear

// Keeps the previous card on the page until the new one is complete.
async function show(card, {focus = false} = {}) {
  const turn = ++asked;
  library.stopWaiting();
  $("plateFailed").hidden = true;
  try {
    const full = await loadDetails(read, card);
    if (turn !== asked) return;
    drawPlate($("plate"), full, {book: browsed, openField: library.openField(), onUse: useLens, onOpen: library.goTo});
    library.mark(card.id);
    if (focus) $("plate").focus();
  } catch (error) {
    if (turn !== asked) return;
    console.error(error);
    $("plateFailed").hidden = false;
    $("plateFailed").querySelector("p").textContent = format(t.cardFailed, {title: card.title});
    $("retryCard").onclick = () => show(card, {focus});
  }
}

// ---------- Lens and prompt ----------

function drawLenses() {
  const starters = el("optgroup"), picked = el("optgroup");
  starters.label = t.starters;
  starters.append(...book.starters.map(card => new Option(card.title, card.id)));
  picked.label = t.book;
  if (lens && lens.kind !== "starter") picked.append(new Option(lens.title, lens.id));
  $("lens").replaceChildren(new Option(t.auto, ""), starters, ...(picked.childNodes.length ? [picked] : []));
  $("lens").value = lens?.id || "";
}

function setLens(card) {
  lens = card;
  drawLenses();
}

function useLens(card) {
  setLens(card);
  $("ask").focus();
  say(t.lensReady);
}

$("lens").onchange = () => {
  const id = $("lens").value;
  if (id !== lens?.id) setLens(book.starters.find(card => card.id === id) || null);
};

// Other terms that the text may describe, each one press away.
function offerNearby(cards, card) {
  $("nearby").hidden = !cards.length;
  $("nearbyHead").textContent = card ? t.nearbyInstead : t.nearbyOnly;
  const twins = cards.filter((other, at) => cards.some((twin, place) => place !== at && twin.title === other.title));
  $("nearby").replaceChildren($("nearbyHead"), ...cards.map(other => {
    const choice = button(twins.includes(other) ? `${other.title} (${other.field})` : other.title, () => { setLens(other); compose(); }, "nearby-term");
    choice.title = other.definition;
    return choice;
  }));
}

async function compose() {
  const ask = $("ask").value, items = desk.items();
  const everything = [ask, ...items.map(item => item.note)].join("\n");
  if (!everything.trim()) { say(t.noInput); $("ask").focus(); return; }

  const picked = lens || match(book, everything, {field: library.openField(), notes});
  const card = picked && await loadDetails(read, picked).catch(() => null);
  $("output").value = compile({ask, items, card}, t);
  $("result").hidden = false;
  $("filesNote").hidden = !items.length;
  $("lensUsed").hidden = !card;
  $("lensUsed").firstElementChild.textContent = card ? format(t.lensUsed, {title: [card.title, card.field].filter(Boolean).join(" · ")}) : "";
  offerNearby(suggest(book, everything).filter(other => other !== picked).slice(0, card ? 4 : 5), card);
  lastUsed = card;
  if (card) show(picked);
  if (picked && !card) say(t.lensFailed);
  else if (card) say(lens ? t.manualSelection : t.localSelection);
  else say(book.entries.length ? t.fallback : t.stillLoading);
}
$("compose").onclick = compose;
$("seeCard").onclick = () => show(lastUsed, {focus: true});
$("copy").onclick = async () => say(await copyFrom($("output")));
$("sample").onclick = () => { $("ask").value = t.sampleAsk; setLens(null); $("ask").focus(); };

function clearDesk() {
  desk.clear();
  $("ask").value = $("output").value = "";
  $("result").hidden = true;
  setLens(null);
  say(t.resetMsg);
}
$("reset").onclick = () => { if (confirm(t.wipe)) clearDesk(); };
window.addEventListener("pagehide", clearDesk);

// ---------- Saved notes ----------

function readNotes() {
  try {
    const saved = loadNotes(localStorage);
    notes = saved.notes.map(prepare);
    $("unreadableNotes").hidden = !saved.unreadable;
    $("unreadableNotes").textContent = format(t.unreadableNotes, {count: saved.unreadable});
  } catch {
    // Storage can be blocked altogether. Saving will say so.
  }
}

const form = $("draft"), noteParts = ["title", "field", "definition", "example", "why", "url"];
for (const name of noteParts) {
  const label = el("label", t[name]), input = el("input");
  Object.assign(input, {name, required: true, maxLength: name === "url" ? 1000 : 500, type: name === "url" ? "url" : "text"});
  label.append(input);
  form.append(label);
}
const review = el("label", t.review), reviewed = el("input"), saveButton = el("button", t.persist);
Object.assign(reviewed, {type: "checkbox", required: true});
review.prepend(reviewed);
form.append(review, saveButton);

form.onsubmit = event => {
  event.preventDefault();
  const answer = text => { $("cardStatus").textContent = text; };
  const data = new FormData(form), part = Object.fromEntries(noteParts.map(name => [name, data.get(name).trim()]));
  if (Object.values(part).some(text => !text)) return;
  if (!validSource(part.url)) return answer(t.sourceBad);
  readNotes();   // another tab may have saved the same name
  const key = nameKey(part.title);
  if ([...browsed.entries, ...browsed.starters, ...notes].some(card => nameKey(card.title) === key)) return answer(t.exists);
  const note = {
    id: `note:${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: part.title, field: part.field, definition: part.definition, example: part.example, trap: part.why, source: part.url,
  };
  try {
    saveNote(localStorage, note);
  } catch {
    return answer(t.storage);
  }
  form.reset();
  answer(t.saved);
  readNotes();
  library.goTo(notes.find(card => card.id === note.id));
};

// Another tab saved a note.
window.addEventListener("storage", event => {
  if (event.key !== null && !event.key.startsWith(notesKey)) return;
  readNotes();
  library.refresh();
});

// ---------- Start ----------

readNotes();
drawLenses();
library.refresh();
show(book.starters[0]);
requestAnimationFrame(() => setTimeout(openBook));
