// Saved field notes. They stay in this browser.
// Three rules keep them safe: storage is read again right before every save, a note is only ever added,
// and whatever cannot be read stays where it is.

export const notesKey = "spellbook:en:notes:v1";
// Used only when the text under notesKey is damaged, so that new notes can be saved without touching it.
export const spareKey = `${notesKey}:more`;

// The stored list, or null when the text is not a list. Nothing stored yet counts as an empty list.
function parseList(text) {
  if (text === null) return [];
  try {
    const list = JSON.parse(text);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

const isText = value => typeof value === "string" && value.trim() !== "";
export const isReadable = item => isText(item?.id) && isText(item.title) && (isText(item.definition) || isText(item.method));

// Older notes may lack some parts. They still show, with those parts empty.
export function noteCard(item) {
  const part = key => isText(item[key]) ? item[key] : "";
  return {
    id: item.id, kind: "note", title: item.title, aka: [], plain: [],
    field: part("field"), definition: part("definition") || part("method"), method: part("definition") || part("method"),
    example: part("example"), caution: part("trap"), source: part("source"), use: "chat", art: "note",
  };
}

// The text to store after adding a note, or null when the stored text must not be overwritten.
export function withNote(text, note) {
  const list = parseList(text);
  return list && JSON.stringify([...list.filter(item => item?.id !== note.id), note]);
}

export function loadNotes(storage) {
  const lists = [notesKey, spareKey].map(key => parseList(storage.getItem(key)));
  const items = lists.flatMap(list => list || []);
  return {
    notes: items.filter(isReadable).map(noteCard),
    unreadable: items.filter(item => !isReadable(item)).length + lists.filter(list => list === null).length,
  };
}

// Throws when the browser refuses to store the note.
export function saveNote(storage, note) {
  for (const key of [notesKey, spareKey]) {
    const text = withNote(storage.getItem(key), note);
    if (text) return storage.setItem(key, text);
  }
  throw new Error("The stored notes are damaged and were left as they are.");
}
