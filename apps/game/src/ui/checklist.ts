/** A line on one of the notebook's lists: a box, a picture, a word. */
export interface CheckLine {
  /** What it is, by a key that stays (`${world}.${wish}`, or a story beat). */
  key: string;
  name: string;
  /** Its sticker, or an emoji until there is one. */
  picture?: string;
  icon?: string;
  done: boolean;
  /** Done since she last looked: the tick is drawn in. */
  fresh?: boolean;
  /** Where it goes: a small arrow and this picture at the end of the line. */
  to?: string;
  /** Its place in a plan she made: a number in the box until it's ticked. */
  nr?: number;
  /** Her own photo of it (a PhotoStore id): shown instead of the sticker, and a tap makes it big. */
  photo?: string;
}

const TICK = `<svg class="ck-tick" viewBox="0 0 30 30" aria-hidden="true"><path pathLength="1" d="M5 15 L 12 23 L 28 1"/></svg>`;
/** A red crayon line through the word. */
const STRIKE = `<svg class="ck-strike" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M3 8 C 20 5, 35 9, 52 6 S 82 4, 97 5"/></svg>`;

export function checkLine(parent: HTMLElement, l: CheckLine): HTMLElement {
  const e = el("div", "ck", parent);
  e.dataset.key = l.key;
  el("div", "ck-box", e).textContent = l.nr ? `${l.nr}` : "";
  const pic = el("div", "ck-pic", e);
  // Her photo comes from the store a moment later (`Notebook`).
  if (l.photo) pic.classList.add("photo");
  if (l.photo || l.picture) picture(pic, l.photo ? undefined : l.picture);
  else pic.textContent = l.icon ?? "";
  el("div", "ck-name", e).textContent = l.name;
  if (l.to) {
    el("div", "ck-arrow", e).textContent = "➜";
    picture(e, l.to, "ck-to");
  }
  if (l.done) tick(e, !!l.fresh);
  return e;
}

/** Tick a line off. `draw`: she sees it happen. */
function tick(line: HTMLElement, draw: boolean) {
  if (line.classList.contains("done")) return;
  line.classList.add("done");
  line.classList.toggle("fresh", draw);
  line.querySelector(".ck-box")!.innerHTML = TICK;
  line.querySelector(".ck-name")!.insertAdjacentHTML("beforeend", STRIKE);
}

export function picture(parent: HTMLElement, src?: string, cls = "") {
  const i = el("img", cls, parent) as HTMLImageElement;
  if (src) i.src = src;
  i.alt = "";
  i.draggable = false;
  return i;
}

export function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}
