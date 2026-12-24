// The library: field tabs, filters, tiles and pages. It decides which cards are listed, not how a card looks.
import {icon} from "./art.js";
import {cardsOf, fieldGroups, fieldIds, findCards, groupOf, topicIn, topicsOf} from "./catalog.js";
import {$, button, count, el, format, paint} from "./dom.js";
import {t} from "./locales/en.js";

const narrow = window.matchMedia("(max-width: 850px)");
const typingPause = 250;   // ms without typing before the first result is opened

// getBook() and getNotes() give the current data. show(card, {focus}) opens a card. prefetch(card) only loads it.
export function openLibrary({getBook, getNotes, show, prefetch}) {
  const view = {field: "", topic: "", letter: "", page: 0};   // field: a field, a group of fields, or another tab
  let openedId = null, waiting = 0;

  $("groups").ariaLabel = t.browseFields;
  $("fields").ariaLabel = t.browseGroup;
  $("shelf").ariaLabel = t.resultList;
  $("pages").ariaLabel = t.resultPages;
  $("find").placeholder = t.filter;
  const letters = Array.from({length: 26}, (_, at) => String.fromCharCode(97 + at));
  $("letter").replaceChildren(new Option(t.allLetters, ""), new Option(t.digits, "0"), ...letters.map(letter => new Option(letter.toUpperCase(), letter)));

  const search = (filters = view) => findCards(getBook(), {...filters, query: $("find").value}, getNotes());

  // Two rows: the groups, and the fields of the open group.
  function drawTabs() {
    const book = getBook(), notes = getNotes(), group = groupOf(view.field);
    const withCards = list => list.map(([id, label]) => [id, label, cardsOf(book, id).length]).filter(([, , total]) => total);
    const groups = book.entries.length ? [
      ["", t.allFields, book.entries.length],
      ...withCards(fieldGroups.map(({id}) => [id, t.groupLabels[id]])),
      ["directions", t.directions, book.directions.length],
    ] : [];
    groups.push(["starter", t.starters, book.starters.length]);
    if (notes.length) groups.push(["notes", t.custom, notes.length]);
    const open = group?.id || view.field;
    drawRow($("groups"), groups, groups.some(([id]) => id === open) ? open : groups[0][0]);
    drawRow($("fields"), group ? withCards(group.fields.map(({id}) => [id, t.fieldLabels[id]])) : [], view.field);
  }

  function drawRow(row, tabs, open) {
    row.hidden = !tabs.length;
    row.replaceChildren(...tabs.map(([id, label, total]) => {
      const tab = button(label, () => choose({field: id, topic: ""}), "field-tab");
      tab.setAttribute("aria-pressed", String(id === open));
      tab.append(el("span", count(total), "tab-count"));
      if (fieldIds.includes(id)) paint(tab, id);
      return tab;
    }));
  }

  function drawTopics() {
    const topics = topicsOf(getBook(), view.field);
    $("topic").replaceChildren(new Option(t.allTopics, ""), ...topics.map(topic => new Option(topic, topic)));
    $("topic").value = view.topic;
    $("topic").disabled = !topics.length;
    $("letter").value = view.letter;
  }

  function tile(card) {
    const node = button("", () => show(card, {focus: true}), "tile"), drawing = el("span"), words = el("span");
    drawing.innerHTML = icon(card.art);
    words.append(el("span", card.title, "tile-label"), el("span", topicIn(card, view.field) || card.field, "tile-tag"));
    node.append(drawing, words);
    node.dataset.card = card.id;
    paint(node, card.fieldId);
    return node;
  }

  // Draws the tiles of the current page and returns its cards.
  function drawShelf() {
    const hits = search(), size = narrow.matches ? 8 : 12, pages = Math.max(1, Math.ceil(hits.length / size));
    view.page = Math.min(Math.max(0, view.page), pages - 1);
    const onPage = hits.slice(view.page * size, (view.page + 1) * size);
    $("shelf").replaceChildren(...onPage.map(tile));
    mark(openedId);

    const narrowed = $("find").value.trim() && (view.field || view.letter);
    const elsewhere = narrowed && !hits.length ? search({}).length : 0;
    const total = number => number === 1 ? t.oneResult : format(t.resultCount, {count: count(number)});
    $("libraryCount").textContent = hits.length ? total(hits.length) : elsewhere ? format(t.emptyHere, {count: total(elsewhere)}) : t.empty;
    $("searchAll").hidden = !elsewhere;

    $("pages").hidden = pages < 2;
    $("prev").disabled = view.page === 0;
    $("next").disabled = view.page === pages - 1;
    $("pageNumber").value = view.page + 1;
    $("pageNumber").max = pages;
    $("pageTotal").textContent = format(t.pageTotal, {total: count(pages)});
    return onPage;
  }

  // After a change by the person: list again, and open the first result unless the open card is still listed.
  function update(pause = 0) {
    const onPage = drawShelf();
    clearTimeout(waiting);
    if (!onPage.length || onPage.some(card => card.id === openedId)) return;
    waiting = setTimeout(() => show(onPage[0]), pause);
  }

  function choose(change) {
    Object.assign(view, {page: 0}, change);
    drawTabs();
    drawTopics();
    update();
  }

  // Marks the tile of the open card, if it is on this page.
  function mark(id) {
    openedId = id;
    for (const node of $("shelf").children) node.setAttribute("aria-pressed", String(node.dataset.card === id));
  }

  // The data changed (book loaded, note saved). The open card stays open.
  function refresh() {
    drawTabs();
    drawTopics();
    const [first] = drawShelf();
    if (first) prefetch(first);
  }

  // Goes to the shelf that holds the card and opens it there.
  function goTo(card, place) {
    clearTimeout(waiting);
    const home = card.kind === "entry" ? card.fieldId : card.kind === "starter" ? "starter" : "notes";
    Object.assign(view, {field: place?.field || home, topic: place?.topic || "", letter: ""});
    $("find").value = "";
    const at = search().findIndex(other => other.id === card.id);
    view.page = Math.floor(Math.max(0, at) / (narrow.matches ? 8 : 12));
    drawTabs();
    drawTopics();
    drawShelf();
    show(card, {focus: true});
  }

  $("find").oninput = () => { view.page = 0; update(typingPause); };
  $("topic").onchange = () => { view.topic = $("topic").value; view.page = 0; update(); };
  $("letter").onchange = () => { view.letter = $("letter").value; view.page = 0; update(); };
  $("searchAll").onclick = () => choose({field: "", topic: "", letter: ""});
  $("prev").onclick = () => { view.page--; update(); };
  $("next").onclick = () => { view.page++; update(); };
  $("pageNumber").onchange = () => { view.page = Math.round(Number($("pageNumber").value) || 1) - 1; update(); };
  narrow.onchange = () => drawShelf();

  return {refresh, goTo, mark, stopWaiting: () => clearTimeout(waiting), openField: () => fieldIds.includes(view.field) ? view.field : ""};
}
