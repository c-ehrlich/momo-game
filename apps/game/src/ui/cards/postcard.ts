import "./cards.css";
import { el, picture } from "../checklist";
import type { Sfx } from "../../engine/audio";

/** One picture on the trail. */
export interface TrailPicture {
  /** A photo of the place (data URL). */
  photo: string;
  done: boolean;
}

const TICK = `<svg viewBox="0 0 30 30" aria-hidden="true"><path pathLength="1" d="M5 15 L 12 23 L 28 1"/></svg>`;

/**
 * Omi's postcard, held up big: three photos joined by a dotted trail. What she has found is ticked
 * (`fresh`: that one's tick is drawn in now) and the next one wiggles. A tap puts it away, or it goes
 * by itself after `seconds`.
 */
export function showPostcard(
  root: HTMLElement,
  sfx: Sfx,
  o: { trail: readonly TrailPicture[]; from: string; fresh?: number; seconds: number },
): Promise<void> {
  const layer = el("div", "card-layer postcard-layer", root);
  const card = el("div", "postcard", layer);
  const paper = el("div", "postcard-paper", card);
  el("div", "postcard-stamp", paper).textContent = "🎡";
  const from = el("div", "postcard-from", paper);
  from.textContent = `${o.from} ♥`;
  const trail = el("div", "postcard-trail", paper);
  trail.innerHTML = `<svg class="postcard-path" viewBox="0 0 300 100" preserveAspectRatio="none" aria-hidden="true"><path d="M20 88 C 60 40, 90 96, 150 62 S 240 20, 284 54"/></svg>`;
  const next = o.trail.findIndex((x) => !x.done);
  o.trail.forEach((x, i) => {
    const p = el("div", "postcard-photo", trail);
    p.classList.toggle("done", x.done);
    p.classList.toggle("next", i === next);
    p.classList.toggle("fresh", i === o.fresh);
    picture(p, x.photo);
    if (x.done) el("div", "postcard-tick", p).innerHTML = TICK;
  });
  sfx.whoosh();
  requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("show")));
  return new Promise((resolve) => {
    let open = true;
    const timers = [window.setTimeout(() => close(), o.seconds * 1000)];
    if (o.fresh !== undefined) timers.push(window.setTimeout(() => sfx.twinkle(o.fresh), 550));
    const close = () => {
      if (!open) return;
      open = false;
      timers.forEach((x) => clearTimeout(x));
      window.removeEventListener("keydown", key);
      layer.classList.remove("show");
      sfx.pageFlip();
      window.setTimeout(() => layer.remove(), 320);
      resolve();
    };
    const key = (e: KeyboardEvent) => {
      if (["Space", "Enter", "KeyE", "Escape"].includes(e.code)) close();
    };
    // Not the tap that ended the talk a moment ago.
    window.setTimeout(() => {
      if (!open) return;
      layer.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        close();
      });
      window.addEventListener("keydown", key);
    }, 500);
  });
}
