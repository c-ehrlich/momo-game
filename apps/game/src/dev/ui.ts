/** Small DOM helpers for the dev panel. */

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, v: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    toast("Couldn't save (storage full?)");
  }
}

/** Saved values over defaults, one level deep, so fields added later get their defaults. */
export function loadUi<T extends object>(key: string, defaults: T): T {
  return { ...defaults, ...loadJson<Partial<T>>(key, {}) };
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function button(label: string, on: boolean, onClick: () => void, title = "") {
  const b = el("button", on ? "on" : "", label);
  if (title) b.title = title;
  b.onclick = onClick;
  return b;
}

/** A wrapping row of buttons (or anything). */
export function row(...items: (HTMLElement | null | false | undefined)[]) {
  const r = el("div", "dev-row");
  for (const it of items) if (it) r.append(it);
  return r;
}

export function heading(text: string) {
  return el("h4", "dev-h", text);
}

export function hint(text: string) {
  return el("div", "dev-hint", text);
}

/** A labelled slider with its value. */
export function slider(label: string, v: number, min: number, max: number, step: number, on: (v: number) => void) {
  const wrap = el("label", "dev-slider");
  const input = el("input");
  input.type = "range";
  Object.assign(input, { min: String(min), max: String(max), step: String(step), value: String(v) });
  const out = el("span", "", String(v));
  input.oninput = () => {
    out.textContent = input.value;
    on(Number(input.value));
  };
  wrap.append(el("span", "", label), input, out);
  return wrap;
}

export function toast(msg: string) {
  const t = el("div", "dev-toast", msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 1800);
}

export async function copyText(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${what}`);
  } catch {
    console.log(text);
    toast("Clipboard blocked: printed to the console");
  }
}

/** True when a key press belongs to a text field, not to a shortcut. */
export function typing(e: KeyboardEvent) {
  return !!(e.target as HTMLElement | null)?.closest?.("input, select, textarea, [contenteditable]");
}
