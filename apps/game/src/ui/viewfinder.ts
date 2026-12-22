import type { Sfx } from "../engine/audio";
import type { PhotoView } from "../game/photo";
import { keepStorage, photos, type PhotoMeta } from "../game/photoStore";
import type { CameraLessonStep } from "../game/story";
import { PhotoViewer, type ViewerPhoto } from "./photoViewer";

export interface ViewfinderHandlers {
  /** The 📷 button (✕ while the camera is up). */
  toggle(): void;
  /** The shutter. Returns whether it fired (it doesn't while the camera is still coming up). */
  shoot(): boolean;
  /** Eye view ⇄ selfie, called halfway through the blink. */
  flip(): void;
  /** The sticker of a wish (`${world}.${id}`) or quest photo a saved photo caught, if that still exists. */
  sticker(key: string): Sticker | undefined;
  /** Called right after a photo is cropped and added to the roll. */
  captured?(id: string, canvas: HTMLCanvasElement): void;
}

/** A sticker on a print: the wish's 3D picture, or its emoji. */
export interface Sticker {
  icon: string;
  picture?: string;
}

/** A wish a new photo ticks off. */
export interface Caught extends Sticker {
  id: string;
  /** `${world}.${id}` (or a quest's story beat), as the photo's record keeps it. */
  key: string;
}

/** One photo to take in the list along the top of the frame: a wish (`game/snaps.ts`) or a quest's (`game/quests.ts`). */
export interface Wish {
  id: string;
  icon: string;
  /** The chip's tooltip (for grown-ups; she goes by the picture). */
  name: string;
  /** Its 3D picture (`wishPictures.ts`), when there is one. */
  picture?: string;
  got: boolean;
}

/** A 3:2 picture lying down, and an arrow turning it (style.css stands it up in portrait). */
const TURN_ICON = `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect class="vf-turn-pic" x="9.5" y="13" width="21" height="14" rx="3"/><path d="M20 4.5A15.5 15.5 0 0 1 35.5 20M31 16.5l4.5 4.5 3-5.5"/><path d="M20 35.5A15.5 15.5 0 0 1 4.5 20M9 23.5L4.5 19l-3 5.5"/></svg>`;

/** Keep this many photos per save slot; the oldest go first. */
const MAX_PHOTOS = 200;
/**
 * Longest side of a photo, in pixels (smaller frames are kept as they are), and its JPEG quality.
 * Big enough to stay sharp in the big view on an iPad's retina screen, small enough that a full
 * roll is a few dozen MB.
 */
const PHOTO_SIZE = 1600;
const PHOTO_QUALITY = 0.85;
/** The album grid and the roll show thumbnails this big. */
const THUMB_SIZE = 480;
const THUMB_QUALITY = 0.8;

/**
 * The camera's UI. The 📷 button in the top-right corner, and while the camera is up: a viewfinder
 * frame over the game, the shutter, a selfie button, the flash and shutter blades, and the print
 * that develops and flies into the roll (tap it to see every photo).
 * Photos are taken from the game canvas right after a frame is drawn (`afterRender`).
 */
export class Viewfinder {
  private btn: HTMLElement;
  private root: HTMLElement;
  private shutterBtn: HTMLElement;
  private flipBtn: HTMLElement;
  private area: HTMLElement;
  private dragHint: HTMLElement;
  private roll: HTMLElement;
  private rollImg: HTMLImageElement;
  private rollCount: HTMLElement;
  private flash: HTMLElement;
  private blink: HTMLElement;
  private frame: HTMLElement;
  private blades: HTMLElement[];
  private album: HTMLElement | null = null;
  private wishRow: HTMLElement;
  private chips = new Map<string, HTMLElement>();
  private viewer: PhotoViewer | null = null;
  private pending = false;
  private open = false;
  private view: PhotoView | null = null;
  private flipping = false;
  /** The screen is taller than wide, and so is the picture (she can turn it). */
  private screenTall: boolean | null = null;
  private tall = false;
  private lesson: CameraLessonStep | null = null;
  private hintTimer = 0;
  /** The save slot whose photos these are (-1: none yet). */
  private slot = -1;
  /** Its photos, oldest first. */
  private shots: PhotoMeta[] = [];
  /** Photos taken this visit that aren't in the store (yet, or at all when it's full). */
  private fresh = new Map<string, { full: Blob; thumb: Blob }>();
  private rollId = "";
  /** The album is open to pick a photo: called with nothing if it closes first. */
  private picking: ((id: string | null) => void) | null = null;
  private levels: ReadonlySet<string> = new Set();
  private levelsKey = "";
  /** Object URLs of the album's thumbnails (freed when it closes), and what stops its loading. */
  private albumUrls: string[] = [];
  private albumStop = () => {};

  constructor(
    private hudRoot: HTMLElement,
    private sfx: Sfx,
    private on: ViewfinderHandlers,
  ) {
    const root = (this.root = el("div", "vf", hudRoot));
    root.inert = true;
    // The picture is what's inside the frame; the buttons are in a strip on the right, or in a bar
    // along the bottom when the screen is taller than wide (style.css).
    this.area = el("div", "vf-area", root);
    this.frame = el("div", "vf-frame", this.area);
    el("div", "vf-grid", this.frame);
    for (const c of ["tl", "tr", "bl", "br"]) el("div", `vf-corner ${c}`, this.frame);
    this.wishRow = el("div", "vf-wishes", this.area);
    this.dragHint = el("div", "vf-drag-hint", this.frame);
    this.dragHint.innerHTML = `<span class="vf-drag-arrows">◀ ▶</span><span class="vf-drag-hand">👆</span>`;

    // Turns the camera on its side. The icon is the picture's shape, lying down or standing up.
    const turn = el("div", "vf-turn", this.frame);
    turn.innerHTML = TURN_ICON;
    tap(turn, () => this.turn());
    // She holds the camera the way the screen is until she turns it herself; turning the device
    // starts over.
    new ResizeObserver(() => {
      const tall = hudRoot.clientHeight >= hudRoot.clientWidth;
      if (tall === this.screenTall) return;
      this.screenTall = tall;
      this.setTall(tall);
    }).observe(hudRoot);

    const bar = el("div", "vf-bar", root);
    this.roll = el("div", "vf-roll", bar);
    this.rollImg = el("img", "", this.roll) as HTMLImageElement;
    this.rollCount = el("div", "vf-roll-count", this.roll);
    tap(this.roll, () => this.showAlbum());

    this.flipBtn = el("div", "vf-flip", bar);
    tap(this.flipBtn, () => this.flip());

    const shutter = (this.shutterBtn = el("div", "vf-shutter", bar));
    el("div", "vf-shutter-in", shutter);
    tap(shutter, () => {
      if (this.lesson === "flip") return;
      on.shoot();
    });

    // Mounted after `.vf` so ✕ stays crisp above the viewfinder's dimmed strip and roll,
    // while flashes, developing prints, and the album still layer above it.
    this.btn = el("div", "cam-btn", hudRoot);
    this.btn.textContent = "📷";
    tap(this.btn, () => {
      if (this.closeBlocked()) return;
      on.toggle();
    });

    this.flash = el("div", "vf-flash", hudRoot);
    this.blink = el("div", "vf-blink", hudRoot);
    this.blades = [el("div", "vf-blade top", hudRoot), el("div", "vf-blade bottom", hudRoot)];

    // Capture phase: with a photo enlarged, the arrow keys flip photos instead of walking.
    window.addEventListener(
      "keydown",
      (e) => {
        if (isTyping(e.target)) return;
        if (this.viewer) {
          if (!this.viewer.key(e.code)) return;
        } else if (this.album && e.code === "Escape") {
          this.closeAlbum();
        } else return;
        e.preventDefault();
        e.stopImmediatePropagation();
      },
      true,
    );
    window.addEventListener("keydown", (e) => {
      if (e.repeat || isTyping(e.target)) return;
      if (e.code === "KeyC") {
        if (!this.closeBlocked()) on.toggle();
      } else if (this.open && e.code === "Escape") {
        if (!this.closeBlocked()) on.toggle();
      } else if (this.open && e.code === "KeyF") this.flip();
      else if (this.open && e.code === "KeyR") this.turn();
    });
  }

  /**
   * Show this save slot's photos in the roll and the album (call when a slot is picked, and again
   * after its photos were erased).
   */
  load(slot: number) {
    this.slot = slot;
    this.shots = [];
    this.fresh.clear();
    this.closeAlbum();
    this.updateRoll(false);
    photos
      .list(slot)
      .then((list) => {
        if (this.slot !== slot) return;
        // Keep any taken while the list was on its way.
        const known = new Set(list.map((m) => m.id));
        this.shots = [...list, ...this.shots.filter((m) => !known.has(m.id))];
        this.updateRoll(false);
      })
      .catch(() => {});
  }

  /** Whether the 📷 button shows (not on the title screen, during travel or the passport). */
  setAvailable(on: boolean) {
    this.btn.classList.toggle("show", on || this.open);
  }

  /**
   * She was just given the camera: a 📷 flies from `from` (screen pixels, the camera in her hands)
   * into the corner, the button pops out, and it bobs with a pointing finger until she first taps it.
   */
  reveal(from: { x: number; y: number }): Promise<void> {
    const fly = el("div", "cam-fly", this.hudRoot);
    fly.textContent = "📷";
    this.btn.classList.add("show");
    const to = this.btn.getBoundingClientRect();
    const root = this.hudRoot.getBoundingClientRect();
    const f = fly.getBoundingClientRect();
    const x0 = from.x - root.left - f.width / 2;
    const y0 = from.y - root.top - f.height / 2;
    const x1 = to.left - root.left + to.width / 2 - f.width / 2;
    const y1 = to.top - root.top + to.height / 2 - f.height / 2;
    this.btn.classList.remove("show");
    // Up and over in an arc, growing, then shrinking into the button.
    const mid = { x: (x0 + x1) / 2, y: Math.min(y0, y1) - 120 };
    const anim = fly.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(0.6)` },
        { transform: `translate(${mid.x}px, ${mid.y}px) scale(1.6) rotate(-12deg)`, offset: 0.5 },
        { transform: `translate(${x1}px, ${y1}px) scale(0.7)` },
      ],
      { duration: 1100, easing: "cubic-bezier(0.4, 0, 0.3, 1)", fill: "forwards" },
    );
    this.sfx.whoosh();
    return anim.finished.then(() => {
      fly.remove();
      this.btn.classList.add("show", "fresh");
      this.sfx.pop();
      this.sfx.twinkle(4);
    });
  }

  /** The camera is up (or going up): the button turns into ✕ and the rest of the HUD steps aside. */
  setActive(on: boolean) {
    if (this.btn.classList.contains("on") === on) return;
    this.btn.classList.toggle("on", on);
    if (on) {
      this.btn.classList.remove("fresh");
      this.setTall(this.screenTall ?? false);
    }
    this.btn.textContent = on ? "✕" : "📷";
    this.hudRoot.classList.toggle("photo-on", on);
    if (!on) {
      this.closeAlbum();
      this.setDragHint(false);
      this.setFocusLocked(false);
    }
  }

  /**
   * Guided bedroom lesson (`worlds/home/intro.ts`): reveals one camera control at a time and
   * adds a gentle delayed 👆 pointer if she pauses, without nagging fast players.
   */
  setLesson(step: CameraLessonStep | null) {
    if (this.lesson === step) return;
    this.lesson = step;
    clearTimeout(this.hintTimer);
    this.shutterBtn.classList.remove("hint");
    this.flipBtn.classList.remove("hint");
    this.btn.classList.remove("close-hint");
    if (step) this.hudRoot.dataset.lesson = step;
    else delete this.hudRoot.dataset.lesson;
    if (step === "open") {
      this.btn.classList.add("fresh");
    } else if (step === "shoot" || step === "selfie") {
      this.hintTimer = window.setTimeout(() => {
        if (this.lesson === step) this.shutterBtn.classList.add("hint");
      }, 2200);
    } else if (step === "flip") {
      this.hintTimer = window.setTimeout(() => {
        if (this.lesson === "flip") this.flipBtn.classList.add("hint");
      }, 850);
    } else if (step === "close") {
      this.hintTimer = window.setTimeout(() => {
        if (this.lesson === "close" && !this.album) this.btn.classList.add("close-hint");
      }, 1300);
    } else {
      this.setDragHint(false);
      this.setFocusLocked(false);
    }
  }

  /** The picture's corners turn gold when a wanted subject (or Mama in the lesson) is framed. */
  setFocusLocked(locked: boolean) {
    this.frame.classList.toggle("locked", locked);
  }

  /** Show a subtle side-to-side drag hint in the viewfinder (teaches aiming if she pauses). */
  setDragHint(on: boolean) {
    this.dragHint.classList.toggle("show", on);
  }

  /** Gentle bounce on the 📷 button if she taps the world instead of it while waiting to open. */
  nudgeOpen() {
    restart(this.btn, "nudge");
  }

  private closeBlocked() {
    return this.open && (this.lesson === "shoot" || this.lesson === "flip" || this.lesson === "selfie");
  }

  /** The viewfinder shows once the camera is all the way up. */
  setOpen(open: boolean, view: PhotoView) {
    if (view !== this.view) {
      this.view = view;
      this.flipBtn.textContent = view === "eye" ? "🤳" : "🏞️";
      this.root.classList.toggle("selfie", view === "selfie");
    }
    if (open === this.open) return;
    this.open = open;
    this.root.inert = !open;
    this.root.classList.toggle("show", open);
  }

  /**
   * This world's photo wishes, as picture chips along the top of the frame (greyed until she has
   * a photo of it). Empty hides the row.
   */
  setWishes(wishes: readonly Wish[]) {
    this.wishRow.replaceChildren();
    this.chips.clear();
    for (const w of wishes) {
      const c = el("div", "vf-wish", this.wishRow);
      if (w.picture) {
        const img = el("img", "", c) as HTMLImageElement;
        img.src = w.picture;
        img.draggable = false;
        c.classList.add("pic");
      } else c.textContent = w.icon;
      c.title = w.name;
      c.classList.toggle("got", w.got);
      this.chips.set(w.id, c);
    }
  }

  /** Her newest photo that caught `key`. */
  photoOf(key: string): string | undefined {
    return this.shots.filter((m) => m.caught.includes(key)).at(-1)?.id;
  }

  /** Whether a photo is still in the roll (the oldest go when it's full). */
  has(id: string) {
    return this.shots.some((m) => m.id === id);
  }

  /** The small version of a photo. */
  thumb(id: string) {
    return this.thumbOf(id);
  }

  /** Show one photo big, over whatever is open (the notebook does this). */
  showPhoto(id: string) {
    const m = this.shots.find((x) => x.id === id);
    if (!m || this.viewer) return;
    this.viewer = new PhotoViewer(this.hudRoot, [this.viewable(m)], 0, this.sfx, () => (this.viewer = null));
  }

  private viewable(m: PhotoMeta): ViewerPhoto {
    return {
      w: m.w,
      h: m.h,
      taken: m.taken,
      load: () => this.fullOf(m.id),
      stickers: m.caught.map((k) => this.on.sticker(k)).filter((s) => s !== undefined),
    };
  }

  /** Point at the 🤳 button (someone asked for a picture with her in it). */
  hintFlip(on: boolean) {
    this.flipBtn.classList.toggle("hint", on);
  }

  /** Wishes that would be in the picture right now: their chips light up, so she knows to shoot. */
  setInView(ids: ReadonlySet<string>) {
    for (const [id, c] of this.chips) c.classList.toggle("near", ids.has(id) && !c.classList.contains("got"));
  }

  /** A photo is waiting for the next frame (check what's in it before `afterRender`). */
  get capturing() {
    return this.pending;
  }

  /** The shutter fired: blades, flash, and a photo of the next frame. */
  shot() {
    this.pending = true;
    clearTimeout(this.hintTimer);
    this.shutterBtn.classList.remove("hint");
    for (const b of this.blades) restart(b, "go");
    restart(this.flash, "go");
  }

  /**
   * The picture's edges in normalized device coordinates of the canvas (-1..1, +y up): what a photo
   * keeps. The photo camera's lens (its angle, and the shift that puts what she aims at in the
   * middle of the picture) follows from it. Layout sizes, so the pop when it opens doesn't count.
   */
  frameRect(canvas: HTMLCanvasElement) {
    const f = this.frame;
    const a = this.area;
    const w = Math.max(1, canvas.clientWidth);
    const h = Math.max(1, canvas.clientHeight);
    const left = a.offsetLeft + f.offsetLeft;
    const top = a.offsetTop + f.offsetTop;
    return {
      x0: (left / w) * 2 - 1,
      x1: ((left + f.offsetWidth) / w) * 2 - 1,
      y0: 1 - ((top + f.offsetHeight) / h) * 2,
      y1: 1 - (top / h) * 2,
    };
  }

  /**
   * Call right after the game draws a frame: the canvas still holds the picture then. Keeps what's
   * inside the frame, at most `PHOTO_SIZE` on its longest side. `caught` are wishes this photo ticks
   * off: they pop onto the print as stickers. `level` is where she took it.
   */
  afterRender(canvas: HTMLCanvasElement, level: string, caught: readonly Caught[] = []) {
    if (!this.pending) return;
    this.pending = false;
    const f = this.frame.getBoundingClientRect();
    const r = canvas.getBoundingClientRect();
    const px = canvas.width / Math.max(1, r.width);
    const sx = Math.max(0, (f.left - r.left) * px);
    const sy = Math.max(0, (f.top - r.top) * px);
    const sw = Math.min(canvas.width - sx, f.width * px);
    const sh = Math.min(canvas.height - sy, f.height * px);
    if (!(sw > 1 && sh > 1)) return;
    const s = Math.min(1, PHOTO_SIZE / Math.max(sw, sh));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(sw * s));
    c.height = Math.max(1, Math.round(sh * s));
    drawScaled(c, canvas, sx, sy, sw, sh);
    c.toBlob(
      (full) => {
        if (!full) return;
        const id = crypto.randomUUID();
        // After the blades and the flash.
        setTimeout(() => this.print(URL.createObjectURL(full), c.width / c.height, caught), 320);
        void this.keep(id, c, full, level, caught);
        this.on.captured?.(id, c);
      },
      "image/jpeg",
      PHOTO_QUALITY,
    );
  }

  /** Add a new photo to the roll and save it, with a thumbnail, in the slot's photos. */
  private async keep(id: string, c: HTMLCanvasElement, full: Blob, level: string, caught: readonly Caught[]) {
    const ts = Math.min(1, THUMB_SIZE / Math.max(c.width, c.height));
    const t = document.createElement("canvas");
    t.width = Math.max(1, Math.round(c.width * ts));
    t.height = Math.max(1, Math.round(c.height * ts));
    drawScaled(t, c, 0, 0, c.width, c.height);
    const thumb = await new Promise<Blob | null>((ok) => t.toBlob(ok, "image/jpeg", THUMB_QUALITY));
    if (!thumb) return;
    const meta: PhotoMeta = {
      id,
      slot: this.slot,
      taken: Date.now(),
      level,
      w: c.width,
      h: c.height,
      caught: caught.map((w) => w.key),
    };
    this.shots.push(meta);
    this.fresh.set(meta.id, { full, thumb });
    const old = this.shots.splice(0, Math.max(0, this.shots.length - MAX_PHOTOS));
    for (const m of old) this.fresh.delete(m.id);
    try {
      if (old.length) await photos.remove(old.map((m) => m.id));
      await photos.add(meta, full, thumb);
      this.fresh.delete(meta.id);
      keepStorage();
    } catch {
      // Storage full or blocked: it stays in the roll for this visit.
    }
  }

  private thumbOf(id: string) {
    const f = this.fresh.get(id);
    return f ? Promise.resolve(f.thumb) : photos.thumb(id).catch(() => undefined);
  }

  private fullOf(id: string) {
    const f = this.fresh.get(id);
    return f ? Promise.resolve(f.full) : photos.full(id).catch(() => undefined);
  }

  private flip() {
    if (!this.open || this.flipping || this.lesson === "shoot" || this.lesson === "selfie" || this.lesson === "close")
      return;
    this.flipping = true;
    restart(this.blink, "go");
    setTimeout(() => this.on.flip(), 170);
    setTimeout(() => (this.flipping = false), 380);
  }

  /** Portrait ⇄ landscape (not during the lesson, which has enough buttons to learn). */
  private turn() {
    if (!this.open || this.lesson) return;
    this.setTall(!this.tall);
    this.sfx.flip();
  }

  /** Hold the camera upright or on its side. The frame eases over (style.css). */
  private setTall(tall: boolean) {
    this.tall = tall;
    this.root.classList.toggle("tall", tall);
  }

  /** The print: pops up overexposed, develops, then flies into the roll. Tap it to send it sooner. */
  private print(url: string, aspect: number, caught: readonly Caught[]) {
    const card = el("div", "vf-print", this.hudRoot);
    const img = el("img", "", card) as HTMLImageElement;
    img.src = url;
    card.style.setProperty("--aspect", String(aspect));
    // A wish came true: once the print has developed a bit, a sticker slaps onto it for each one,
    // and its chip in the list gets its color.
    caught.forEach((w, i) => {
      setTimeout(
        () => {
          const s = el("div", "vf-sticker", card);
          if (w.picture) {
            const img = el("img", "", s) as HTMLImageElement;
            img.src = w.picture;
            s.classList.add("pic");
          } else s.textContent = w.icon;
          s.style.setProperty("--i", String(i));
          this.sfx.stamp();
          setTimeout(() => this.sfx.fanfare(), 150);
          const chip = this.chips.get(w.id);
          if (chip) {
            chip.classList.remove("near");
            chip.classList.add("got");
            restart(chip, "tick");
          }
        },
        700 + i * 450,
      );
    });
    const tilt = (Math.random() - 0.5) * 8;
    card.animate(
      [
        { transform: `translate(-50%, -30%) scale(0.5) rotate(${tilt + 10}deg)`, opacity: 0 },
        { transform: `translate(-50%, -50%) scale(1.04) rotate(${tilt - 1}deg)`, opacity: 1, offset: 0.7 },
        { transform: `translate(-50%, -50%) scale(1) rotate(${tilt}deg)`, opacity: 1 },
      ],
      { duration: 480, easing: "cubic-bezier(0.3, 1.4, 0.5, 1)", fill: "forwards" },
    );
    img.animate(
      [
        { filter: "brightness(2.4) saturate(0) contrast(0.5) blur(3px)" },
        { filter: "brightness(1.3) saturate(0.5) contrast(0.85) blur(1px)", offset: 0.4 },
        { filter: "none" },
      ],
      {
        duration: 1700,
        easing: "ease-out",
        fill: "forwards",
      },
    );
    this.sfx.twinkle(5);

    let gone = false;
    const away = () => {
      if (gone) return;
      gone = true;
      const from = card.getBoundingClientRect();
      const to = this.roll.getBoundingClientRect();
      const rollShown = to.width > 0 && this.open;
      const dx = to.left + to.width / 2 - (from.left + from.width / 2);
      const dy = to.top + to.height / 2 - (from.top + from.height / 2);
      const sc = rollShown ? to.width / card.offsetWidth : 0.2;
      const anim = card.animate(
        [
          { transform: `translate(-50%, -50%) scale(1) rotate(${tilt}deg)`, opacity: 1 },
          {
            transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${sc}) rotate(-12deg)`,
            opacity: rollShown ? 1 : 0,
          },
        ],
        { duration: 420, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)", fill: "forwards" },
      );
      anim.onfinish = () => {
        card.remove();
        URL.revokeObjectURL(url);
        this.updateRoll(true);
      };
    };
    card.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      away();
    });
    // Stay up until the stickers have landed.
    setTimeout(away, 2300 + (caught.length ? 900 + caught.length * 450 : 0));
  }

  private updateRoll(bump: boolean) {
    const n = this.shots.length;
    this.roll.classList.toggle("has", n > 0);
    if (!n) {
      this.setRollImg(null);
      return;
    }
    const last = this.shots[n - 1].id;
    if (last !== this.rollId) {
      this.rollId = last;
      void this.thumbOf(last).then((b) => {
        if (b && this.rollId === last) this.setRollImg(b);
      });
    }
    this.rollCount.textContent = String(n);
    if (bump) {
      restart(this.roll, "bump");
      this.sfx.pop();
    }
  }

  /** The roll's top print (`null`: the roll is empty). */
  private setRollImg(b: Blob | null) {
    const old = this.rollImg.src;
    if (b) this.rollImg.src = URL.createObjectURL(b);
    else {
      this.rollImg.removeAttribute("src");
      this.rollId = "";
    }
    if (old.startsWith("blob:")) URL.revokeObjectURL(old);
  }

  /**
   * Every photo of this slot, newest first. Thumbnails load as they scroll into view. Tap one to
   * see it big; tap beside them to close.
   */
  private showAlbum(pick?: { only: (m: PhotoMeta) => boolean; done: (id: string | null) => void }) {
    if (this.album || !this.shots.length) return;
    this.sfx.pop();
    const a = (this.album = el("div", pick ? "vf-album picking" : "vf-album", this.hudRoot));
    this.picking = pick?.done ?? null;
    const grid = el("div", "vf-album-grid", a);
    const list = this.shots.filter((m) => !pick || pick.only(m)).reverse();
    const urls: string[] = [];
    this.albumUrls = urls;
    const imgs = new Map<Element, PhotoMeta>();
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const m = imgs.get(e.target);
          if (!e.isIntersecting || !m) continue;
          imgs.delete(e.target);
          seen.unobserve(e.target);
          void this.thumbOf(m.id).then((b) => {
            if (!b || this.albumUrls !== urls) return;
            const url = URL.createObjectURL(b);
            urls.push(url);
            (e.target as HTMLImageElement).src = url;
          });
        }
      },
      { root: a, rootMargin: "400px 0px" },
    );
    const items = list.map((m) => this.viewable(m));
    list.forEach((m, i) => {
      const card = el("div", "vf-album-print", grid);
      const img = el("img", "", card) as HTMLImageElement;
      img.draggable = false;
      imgs.set(img, m);
      seen.observe(img);
      card.style.setProperty("--aspect", String(m.w / Math.max(1, m.h)));
      card.classList.toggle("tall", m.h > m.w);
      card.style.setProperty("--tilt", `${(Math.random() - 0.5) * 6}deg`);
      // On release, and only if the finger didn't scroll the grid.
      let downY = 0;
      card.addEventListener("pointerdown", (e) => (downY = e.clientY));
      card.addEventListener("click", (e) => {
        if (Math.abs(e.clientY - downY) > 10 || this.viewer) return;
        if (pick) {
          // Picked: it hops, then the album closes and it's handed over.
          card.classList.add("picked");
          this.sfx.pop();
          this.picking = null;
          setTimeout(() => {
            this.closeAlbum();
            pick.done(m.id);
          }, 380);
          return;
        }
        this.viewer = new PhotoViewer(this.hudRoot, items, i, this.sfx, () => (this.viewer = null));
      });
    });
    const close = el("div", "picker-close", a);
    close.textContent = "✕";
    requestAnimationFrame(() => a.classList.add("show"));
    a.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.target === a || e.target === close) this.closeAlbum();
    });
    a.addEventListener("wheel", (e) => e.stopPropagation());
    this.albumStop = () => seen.disconnect();
  }

  /**
   * Her album, showing only the photos `only` lets through: tapping one picks it (resolves with its
   * id), ✕ or a tap beside them picks nothing (null). Null at once if there are none.
   */
  pickPhoto(only: (m: PhotoMeta) => boolean): Promise<string | null> {
    if (this.album || !this.shots.some(only)) return Promise.resolve(null);
    return new Promise((done) => this.showAlbum({ only, done }));
  }

  /** The levels she has taken photos in (PhotoMeta.level). */
  photoLevels(): ReadonlySet<string> {
    const key = `${this.shots.length}:${this.shots.at(-1)?.id ?? ""}`;
    if (key !== this.levelsKey) {
      this.levelsKey = key;
      this.levels = new Set(this.shots.map((m) => m.level));
    }
    return this.levels;
  }

  private closeAlbum() {
    this.viewer?.close();
    const a = this.album;
    if (!a) return;
    const picking = this.picking;
    this.picking = null;
    picking?.(null);
    this.album = null;
    this.albumStop();
    const urls = this.albumUrls;
    this.albumUrls = [];
    a.classList.remove("show");
    setTimeout(() => {
      a.remove();
      for (const u of urls) URL.revokeObjectURL(u);
    }, 250);
  }
}

/** Copy part of `src` into all of `dst`, smoothing as it shrinks. */
function drawScaled(dst: HTMLCanvasElement, src: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number) {
  const g = dst.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(src, sx, sy, sw, sh, 0, 0, dst.width, dst.height);
}

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}

/** A button: fires on press, with the pressed look while held. Keeps the touch off the game view. */
function tap(e: HTMLElement, cb: () => void) {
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

/** Replay a one-shot CSS animation class. */
function restart(e: HTMLElement, cls: string) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}

function isTyping(t: EventTarget | null) {
  const e = t as HTMLElement | null;
  return !!e && (e.isContentEditable || e.tagName === "INPUT" || e.tagName === "TEXTAREA" || e.tagName === "SELECT");
}
