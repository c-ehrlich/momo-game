import type { Sfx } from "../engine/audio";
import type { Sticker } from "./viewfinder";

/** How far (px) a swipe has to go to turn to the next photo. */
const SWIPE = 60;
/** With more photos than this, a count replaces the dots. */
const MAX_DOTS = 24;

/** A photo the viewer can show: its full picture loads when it's turned to. */
export interface ViewerPhoto {
  w: number;
  h: number;
  /** When it was taken (ms since epoch), for the file name when it's shared. */
  taken: number;
  load(): Promise<Blob | undefined>;
  /** Wishes it caught: their stickers stay on the print. */
  stickers: readonly Sticker[];
}

/** A print on the stage, with its picture once loaded. */
interface Card {
  el: HTMLElement;
  img: HTMLImageElement;
  photo: ViewerPhoto;
  blob?: Blob;
  url?: string;
}

/**
 * One photo, big, on top of the album. Swipe or tap ‹ › to flip through the others (← → on a
 * keyboard). Tapping beside the photo, ✕ or Escape goes back to the grid. The share button gives
 * the photo to the device's share sheet (Save Image puts it in the iPad's Photos), or downloads it
 * where there's no sharing.
 */
export class PhotoViewer {
  private root: HTMLElement;
  private stage: HTMLElement;
  private card: Card;
  private prevBtn: HTMLElement;
  private nextBtn: HTMLElement;
  private dots: HTMLElement;
  private index = 0;
  private drag: { id: number; x: number; dx: number; onCard: boolean } | null = null;
  private closed = false;

  constructor(
    parent: HTMLElement,
    private photos: readonly ViewerPhoto[],
    start: number,
    private sfx: Sfx,
    private onClose: () => void,
  ) {
    this.index = start;
    const root = (this.root = el("div", "vf-view", parent));
    this.stage = el("div", "vf-view-stage", root);
    this.card = this.makeCard(photos[start]);
    this.prevBtn = el("div", "vf-view-arrow prev", root);
    this.prevBtn.textContent = "‹";
    this.nextBtn = el("div", "vf-view-arrow next", root);
    this.nextBtn.textContent = "›";
    this.dots = el("div", "vf-view-dots", root);
    if (photos.length <= MAX_DOTS) for (let i = 0; i < photos.length; i++) el("div", "vf-view-dot", this.dots);
    else this.dots.classList.add("count");
    const close = el("div", "picker-close", root);
    close.textContent = "✕";
    const share = el("div", "vf-view-share", root);
    share.textContent = "📤";

    press(this.prevBtn, () => this.go(-1));
    press(this.nextBtn, () => this.go(1));
    press(close, () => this.close());
    // Sharing needs a real tap (a click, not the press), and the picture already in hand.
    press(share, () => {});
    share.addEventListener("click", () => this.share());
    root.addEventListener("pointerdown", this.onDown);
    root.addEventListener("pointermove", this.onMove);
    root.addEventListener("pointerup", this.onUp);
    root.addEventListener("pointercancel", this.onUp);
    root.addEventListener("wheel", (e) => e.stopPropagation());
    window.addEventListener("resize", this.fit);

    this.update();
    this.sfx.pop();
    requestAnimationFrame(() => root.classList.add("show"));
    this.card.el.animate(
      [
        { transform: "scale(0.6) rotate(-4deg)", opacity: 0 },
        { transform: "scale(1.03) rotate(0.5deg)", opacity: 1, offset: 0.7 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 320, easing: "cubic-bezier(0.3, 1.3, 0.5, 1)" },
    );
  }

  /** Keyboard, while it's open: ← → flip, Escape closes. Returns whether it used the key. */
  key(code: string) {
    if (code === "ArrowLeft" || code === "KeyA") this.go(-1);
    else if (code === "ArrowRight" || code === "KeyD") this.go(1);
    else if (code === "Escape") this.close();
    else return false;
    return true;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    window.removeEventListener("resize", this.fit);
    this.root.classList.remove("show");
    const card = this.card;
    setTimeout(() => {
      this.root.remove();
      drop(card);
    }, 250);
    this.onClose();
  }

  private makeCard(photo: ViewerPhoto): Card {
    const e = el("div", "vf-view-print", this.stage);
    const img = el("img", "", e) as HTMLImageElement;
    img.draggable = false;
    photo.stickers.forEach((s, i) => {
      const st = el("div", "vf-sticker still", e);
      if (s.picture) {
        const p = el("img", "", st) as HTMLImageElement;
        p.src = s.picture;
        st.classList.add("pic");
      } else st.textContent = s.icon;
      st.style.setProperty("--i", String(i));
    });
    const card: Card = { el: e, img, photo };
    this.size(card);
    void photo.load().then((b) => {
      if (!b || card.url === "") return;
      card.blob = b;
      card.url = URL.createObjectURL(b);
      img.src = card.url;
    });
    return card;
  }

  /** As big as the stage allows, before the picture has even loaded (so the print doesn't jump). */
  private size(card: Card) {
    const { w, h } = card.photo;
    // The print's paper: 14px each side, 46px under the picture.
    const sw = Math.max(1, this.stage.clientWidth - 28);
    const sh = Math.max(1, this.stage.clientHeight - 60);
    const s = Math.min(sw / w, sh / h);
    card.img.style.width = `${Math.round(w * s)}px`;
    card.img.style.height = `${Math.round(h * s)}px`;
  }

  private fit = () => this.size(this.card);

  /** Share the photo on the stage (or download it). */
  private share() {
    const { blob, photo } = this.card;
    if (!blob) return;
    const d = new Date(photo.taken);
    const p = (n: number) => String(n).padStart(2, "0");
    const name = `photo-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.jpg`;
    const file = new File([blob], name, { type: blob.type || "image/jpeg" });
    this.sfx.pop();
    if (navigator.canShare?.({ files: [file] })) {
      navigator.share({ files: [file] }).catch(() => {});
      return;
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /** Turn to the photo `dir` steps away; the current one slides off the way the finger went. */
  private go(dir: number, fromDx = 0) {
    const next = this.index + dir;
    if (next < 0 || next >= this.photos.length) {
      this.snapBack(fromDx);
      return;
    }
    this.index = next;
    const old = this.card;
    const w = this.stage.clientWidth || window.innerWidth;
    const out = old.el.animate(
      [
        { transform: `translateX(${fromDx}px) rotate(${fromDx * 0.02}deg)`, opacity: 1 },
        { transform: `translateX(${-dir * w}px) rotate(${-dir * 10}deg)`, opacity: 0 },
      ],
      { duration: 260, easing: "ease-in", fill: "forwards" },
    );
    out.onfinish = () => drop(old);
    this.card = this.makeCard(this.photos[next]);
    this.card.el.animate(
      [
        { transform: `translateX(${dir * w * 0.6}px) rotate(${dir * 8}deg)`, opacity: 0 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 300, easing: "cubic-bezier(0.2, 0.9, 0.3, 1.1)" },
    );
    this.sfx.pageFlip();
    this.update();
  }

  private snapBack(fromDx: number) {
    if (!fromDx) return;
    this.card.el.style.transform = "";
    this.card.el.animate(
      [{ transform: `translateX(${fromDx}px) rotate(${fromDx * 0.02}deg)` }, { transform: "none" }],
      {
        duration: 220,
        easing: "cubic-bezier(0.3, 1.4, 0.5, 1)",
      },
    );
  }

  private update() {
    const n = this.photos.length;
    this.prevBtn.classList.toggle("off", this.index <= 0);
    this.nextBtn.classList.toggle("off", this.index >= n - 1);
    this.dots.classList.toggle("hide", n < 2);
    if (n > MAX_DOTS) this.dots.textContent = `${this.index + 1} / ${n}`;
    else
      for (let i = 0; i < this.dots.children.length; i++)
        this.dots.children[i].classList.toggle("on", i === this.index);
  }

  private onDown = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (this.drag || this.closed) return;
    this.drag = { id: e.pointerId, x: e.clientX, dx: 0, onCard: this.card.el.contains(e.target as Node) };
    this.root.setPointerCapture(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    let dx = e.clientX - d.x;
    // Stretchy at either end: there's nothing more that way.
    const stuck = (dx > 0 && this.index <= 0) || (dx < 0 && this.index >= this.photos.length - 1);
    if (stuck) dx *= 0.3;
    d.dx = dx;
    this.card.el.style.transform = `translateX(${dx}px) rotate(${dx * 0.02}deg)`;
  };

  private onUp = (e: PointerEvent) => {
    e.stopPropagation();
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const dx = d.dx;
    if (Math.abs(dx) > SWIPE) {
      this.card.el.style.transform = "";
      this.go(dx < 0 ? 1 : -1, dx);
    } else if (Math.abs(dx) < 8 && e.type === "pointerup" && !d.onCard) {
      // A tap beside the photo.
      this.card.el.style.transform = "";
      this.close();
    } else {
      this.snapBack(dx);
    }
  };
}

/** Take a print off the stage and free its picture (one still loading is dropped when it arrives). */
function drop(card: Card) {
  card.el.remove();
  if (card.url) URL.revokeObjectURL(card.url);
  card.url = "";
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}

/** A button inside the viewer: fires on press and keeps the press away from the swipe. */
function press(e: HTMLElement, cb: () => void) {
  e.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    e.classList.add("down");
    cb();
  });
  const up = (ev: PointerEvent) => {
    ev.stopPropagation();
    e.classList.remove("down");
  };
  e.addEventListener("pointerup", up);
  e.addEventListener("pointercancel", up);
  e.addEventListener("pointerleave", up);
}
