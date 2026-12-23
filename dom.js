// Small helpers shared by the page modules.
import {fields} from "./catalog.js";
import {t} from "./locales/en.js";

export const $ = id => document.getElementById(id);

export function el(tag, text = "", className = "") {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function button(text, onClick, className = "") {
  const node = el("button", text, className);
  node.type = "button";
  node.onclick = onClick;
  return node;
}

// format("Page {n}", {n: 3}) -> "Page 3"
export const format = (text, values) => text.replace(/\{(\w+)\}/g, (_, name) => values[name]);

const numbers = new Intl.NumberFormat(t.lang);
export const count = number => numbers.format(number);

// Gives a tile or the plate the colors of its field.
export function paint(node, fieldId) {
  const field = fields.find(({id}) => id === fieldId);
  for (const [name, color] of [["--tile-ink", field?.ink], ["--tile-bg", field?.tint]]) {
    if (color) node.style.setProperty(name, color); else node.style.removeProperty(name);
  }
}

// Copies the text of a node. If the browser refuses, selects it so the person can copy by hand.
export async function copyFrom(node) {
  const isField = "value" in node;
  try {
    await navigator.clipboard.writeText(isField ? node.value : node.textContent);
    return t.copied;
  } catch {
    if (isField) node.select(); else window.getSelection().selectAllChildren(node);
    return t.copyByHand;
  }
}
