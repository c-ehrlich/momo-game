import type { Sfx } from "../engine/audio";
import { t } from "../i18n";
import { checkLine, el, picture, type CheckLine } from "./checklist";

/** A quest, on the left page. */
export interface NoteQuest {
  id: string;
  title: string;
  /** The sticker of who asked. */
  who: string;
  /** All done: only its one line (`lines[0]`) is left, at the bottom of the page. */
  done: boolean;
  lines: CheckLine[];
}

/** One world: its quests on the left page, its photo wishes and stamp on the right. */
export interface NotePage {
  id: string;
  name: string;
  icon: string;
  color: string;
  quests: NoteQuest[];
  wishes: CheckLine[];
  /** The city's passport stamp (airports have none). */
  stamp?: { got: boolean };
}

export interface NotebookPhotos {
  /** A small version of one of her photos. */
  thumb(id: string): Promise<Blob | undefined>;
  /** Show one big, on top of the notebook. */
  view(id: string): void;
}

/** Between two ticks being drawn in (ms). */
const TICK_EVERY = 450;

/**
 * Her notebook: two checklists for one world. On the left what people there asked her to do
 * (`game/quests.ts`), on the right the photos she wants of it and its passport stamp. Tabs on the side
 * flip both to the other worlds she has been to. What was done since she last looked gets its tick
 * drawn in. Tapping a line with a photo of hers shows it big; the stamp opens the passport.
 */
export class Notebook {
  private wrap: HTMLElement | null = null;
  private done: (() => void) | null = null;
  /** Object URLs of the photos on its pages, by photo (freed when it closes). */
  private urls = new Map<string, Promise<string | undefined>>();

  constructor(
    private root: HTMLElement,
    private sfx: Sfx,
    private photos: NotebookPhotos,
  ) {}

  get active() {
    return !!this.wrap;
  }

  /**
   * Open at `pages[current]`. Resolves when it closes; `"stamp"` if she tapped the stamp (the
   * caller opens the passport).
   */
  open(pages: NotePage[], current: number): Promise<"stamp" | null> {
    this.close();
    this.sfx.pop();
    const wrap = (this.wrap = el("div", "nb", this.root));
    const book = el("div", "nb-book", wrap);
    const left = el("div", "nb-page nb-left", book);
    el("div", "nb-rings", book);
    const right = el("div", "nb-page nb-right", book);
    const tabs = el("div", "nb-tabs", book);
    const close = el("div", "nb-close", wrap);
    close.textContent = "✕";

    let result: "stamp" | null = null;
    let at = current;
    const show = (i: number) => {
      at = i;
      book.style.setProperty("--world", pages[i].color);
      this.fillQuests(left, pages[i].quests);
      this.fillPhotos(right, pages[i], () => {
        result = "stamp";
        this.close();
      });
      for (const e of [book, left, right]) e.scrollTop = 0;
      this.drawTicks(book);
      // Once is enough, if she flips back to it.
      for (const l of [...pages[i].quests.flatMap((q) => q.lines), ...pages[i].wishes]) l.fresh = false;
      for (const [k, tab] of [...tabs.children].entries()) tab.classList.toggle("on", k === i);
    };
    pages.forEach((p, i) => {
      const tab = el("div", "nb-tab", tabs);
      tab.textContent = p.icon;
      tab.title = p.name;
      tab.style.setProperty("--tab", p.color);
      tab.dataset.world = p.id;
      tab.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (i === at) return;
        this.sfx.pop();
        show(i);
      });
    });
    show(current);

    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape" || e.code === "KeyN") this.close();
      else if (e.code === "ArrowDown" || e.code === "ArrowRight") show((at + 1) % pages.length);
      else if (e.code === "ArrowUp" || e.code === "ArrowLeft") show((at + pages.length - 1) % pages.length);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", onKey, true);
    wrap.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (e.target === wrap || e.target === close) this.close();
    });
    wrap.addEventListener("wheel", (e) => e.stopPropagation());
    requestAnimationFrame(() => wrap.classList.add("show"));

    return new Promise((resolve) => {
      this.done = () => {
        window.removeEventListener("keydown", onKey, true);
        resolve(result);
      };
    });
  }

  close() {
    const w = this.wrap;
    if (!w) return;
    this.wrap = null;
    w.classList.remove("show");
    const urls = [...this.urls.values()];
    this.urls.clear();
    setTimeout(() => {
      w.remove();
      for (const u of urls) void u.then((url) => url && URL.revokeObjectURL(url));
    }, 250);
    const d = this.done;
    this.done = null;
    d?.();
  }

  private fillQuests(page: HTMLElement, quests: NoteQuest[]) {
    page.replaceChildren();
    for (const q of quests) {
      if (q.done) continue;
      const box = el("div", "nb-quest", page);
      box.dataset.quest = q.id;
      const h = el("h2", "nb-head", box);
      picture(h, q.who);
      el("span", "", h).textContent = q.title;
      for (const l of q.lines) this.line(box, l);
    }
    const finished = quests.filter((q) => q.done);
    if (!finished.length) return;
    const box = el("div", "nb-finished", page);
    for (const q of finished) for (const l of q.lines) this.line(box, l);
  }

  private fillPhotos(page: HTMLElement, p: NotePage, onStamp: () => void) {
    page.replaceChildren();
    const h = el("h2", "nb-head", page);
    el("span", "nb-head-icon", h).textContent = "📷";
    el("span", "", h).textContent = t("note.photos");
    el("span", "nb-count", h).textContent = `${p.wishes.filter((w) => w.done).length}/${p.wishes.length}`;
    for (const l of p.wishes) this.line(page, l);
    if (!p.stamp) return;
    const box = el("div", "nb-stamp", page);
    const l = checkLine(box, { key: "stamp", name: t("note.stamp"), icon: "📕", done: p.stamp.got });
    if (p.stamp.got) this.tappable(l, onStamp);
  }

  private line(parent: HTMLElement, l: CheckLine) {
    const e = checkLine(parent, l);
    const id = l.photo;
    if (!id) return;
    const img = e.querySelector<HTMLImageElement>(".ck-pic img")!;
    void this.url(id).then((url) => url && (img.src = url));
    this.tappable(e, () => this.photos.view(id));
  }

  private url(id: string) {
    let u = this.urls.get(id);
    if (!u) {
      u = this.photos.thumb(id).then((b) => b && URL.createObjectURL(b));
      this.urls.set(id, u);
    }
    return u;
  }

  /** On release, so a finger that scrolls the page doesn't press anything. */
  private tappable(e: HTMLElement, cb: () => void) {
    e.classList.add("tap");
    e.addEventListener("click", () => {
      this.sfx.pop();
      cb();
    });
  }

  /** The new ticks, one after another, then a little fanfare. */
  private drawTicks(page: HTMLElement) {
    const fresh = page.querySelectorAll<HTMLElement>(".ck.fresh");
    fresh.forEach((e, i) => {
      const delay = 350 + i * TICK_EVERY;
      e.style.setProperty("--delay", `${delay}ms`);
      setTimeout(() => this.wrap && this.sfx.stamp(), delay + 100);
    });
    if (fresh.length) setTimeout(() => this.wrap && this.sfx.fanfare(), 350 + fresh.length * TICK_EVERY + 250);
  }
}
