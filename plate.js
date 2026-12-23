// Draws one card. The card passed in is complete, so nothing here waits or loads.
import {art} from "./art.js";
import {sameNamed} from "./catalog.js";
import {fillTheGap, validSource} from "./core.js";
import {button, copyFrom, el, paint} from "./dom.js";
import {t} from "./locales/en.js";

// openField: the field open in the library, whose own place is not repeated under "Also in".
// onUse(card) picks the card as lens. onOpen(card, place) shows a card in the library.
export function drawPlate(plate, card, {book, openField, onUse, onOpen}) {
  const parts = [
    heading(card),
    card.sentence && quote(card.sentence),
    card.example && labeled(t.workedExample, card.example),
    card.prompt && examplePrompt(card),
    direction(card, onUse),
    card.caution && labeled(t.watchOut, card.caution, "watch-out"),
    t.evidence[card.evidence] && el("p", t.evidence[card.evidence], `evidence-line evidence-${card.evidence}`),
    otherPlaces(card, book, openField, onOpen),
    sources(card),
    recall(card),
  ];
  plate.replaceChildren(...parts.filter(Boolean));
  paint(plate, card.fieldId);
}

function heading(card) {
  const split = el("div", "", "plate-layout"), figure = el("figure"), drawing = el("div"), text = el("div");
  drawing.innerHTML = art(card.art);
  const caption = [card.kind === "entry" ? t.topicPlate : t.bookTag, card.field, card.topic];
  figure.append(drawing, el("figcaption", caption.filter(Boolean).join(" · ")));

  const title = el("h3", card.title);
  title.id = "plate-title";
  text.append(title);
  if (card.evidence === "D") text.append(el("p", t.storyFlag, "story-flag"));
  if (card.aka?.length) text.append(el("p", `${t.alsoCalled} ${card.aka.join(", ")}`, "also-called"));
  if (card.cue) text.append(el("strong", card.cue));
  text.append(el("p", card.definition));
  split.append(figure, text);
  return split;
}

function quote(sentence) {
  const box = el("div"), words = el("blockquote", sentence);
  box.append(el("strong", t.inSentence, "part-label"), words);
  return box;
}

function labeled(label, text, className = "") {
  const box = el("div", "", className);
  box.append(el("strong", label, "part-label"), el("p", text));
  return box;
}

function copyButton(label, source, status) {
  return button(label, async () => { status.textContent = await copyFrom(source); });
}

function copyStatus() {
  const status = el("span", "", "copy-status");
  status.setAttribute("role", "status");
  return status;
}

function examplePrompt(card) {
  const box = el("div", "", "prompt-inset"), text = el("p", card.prompt, "prompt-text"), row = el("div", "", "bar"), status = copyStatus();
  row.append(copyButton(t.copyPrompt, text, status), status);
  box.append(el("strong", t.examplePrompt, "part-label"), el("small", t.pasteInto[card.use]), text, row);
  return box;
}

function direction(card, onUse) {
  const box = el("div"), text = el("p", card.method), row = el("div", "", "bar"), status = copyStatus();
  row.append(copyButton(t.copyDirection, text, status), button(t.use, () => onUse(card)), status);
  box.append(el("strong", t.quickDirection, "part-label"), text, row);
  return box;
}

// Cross-listings of this card, and entries of other fields with the same name.
function otherPlaces(card, book, openField, onOpen) {
  const row = el("p", "", "links");
  const link = (label, target, place) => row.append(button(label, () => onOpen(target, place), "link"));
  if (card.kind === "entry") {
    const here = card.places.find(place => place.field === openField) || card.places[0];
    const places = card.places.filter(place => place !== here), twins = sameNamed(book, card);
    if (places.length + twins.length) row.append(el("strong", t.alsoIn, "part-label"));
    for (const place of places) link(`${t.fieldLabels[place.field]} · ${place.topic}`, card, place);
    for (const twin of twins) link(`${twin.field}: ${twin.title}`, twin);
    const plate = book.starters.find(starter => starter.entryId === card.id);
    if (plate) link(t.workedExample, plate);
  } else if (card.entryId) link(t.fullEntry, book.byId.get(card.entryId));
  return row.childNodes.length ? row : null;
}

function sources(card) {
  const row = el("p", "", "links");
  const link = (label, address) => {
    const node = el("a", label);
    Object.assign(node, {href: address, target: "_blank", rel: "noopener noreferrer"});
    row.append(node);
  };
  const listed = (card.listed || []).filter(validSource).slice(0, 2);
  if (validSource(card.source)) link(t.source, card.source);
  else if (listed.length) {
    row.append(el("strong", t.listedIn, "part-label"));
    for (const address of listed) link(new URL(address).hostname.replace(/^www\./, ""), address);
  }
  return row.childNodes.length ? row : null;
}

function recall(card) {
  const box = el("div", "", "recall"), answer = el("details");
  const gap = card.sentence ? fillTheGap(card) : null;
  const question = gap ? `${gap.from === "sentence" ? t.recallSentence : t.recallDefinition} ${gap.question}` : card.recall || t.recallCustom;
  answer.append(el("summary", t.showAnswer), el("p", gap ? card.title : card.answer || card.definition));
  box.append(el("strong", t.recall, "part-label"), el("p", question), answer);
  return box;
}
