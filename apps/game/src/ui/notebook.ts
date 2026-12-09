import type { Sfx } from "../engine/audio";

/** One photo wish on a page. `fresh` = caught since the notebook last showed it: its はなまる is drawn in. */
export interface NoteWish {
  key: string;
  name: string;
  icon: string;
  /** The 3D picture (`wishPictures.ts`); the icon stands in until she has been there. */
  picture?: string;
  got: boolean;
  fresh: boolean;
}

/** One world's page. `gifts` is null while the notebook doesn't know them yet (never visited). */
export interface NotePage {
  id: string;
  name: string;
  icon: string;
  color: string;
  wishes: NoteWish[];
  gifts: { box: string; ribbon: string; got: boolean }[] | null;
  stamp: { title: string; got: boolean };
}

/**
 * Her notebook: a handwritten list for each world she has been to. Photos first (the 3D picture
 * of each wish; caught ones are taped in, crossed out and get a red はなまる), then omiyage and the
 * passport stamp. Tabs on the side flip to other worlds. Tapping the stamp opens the passport.
 */
export class Notebook {
  private wrap: HTMLElement | null = null;
  private done: (() => void) | null = null;

  constructor(
    private root: HTMLElement,
    private sfx: Sfx,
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
      const p = pages[i];
      book.style.setProperty("--world", p.color);
      this.fill(left, right, p, () => {
        result = "stamp";
        this.close();
      });
      for (const [k, t] of [...tabs.children].entries()) t.classList.toggle("on", k === i);
    };
    pages.forEach((p, i) => {
      const t = el("div", "nb-tab", tabs);
      t.textContent = p.icon;
      t.style.setProperty("--tab", p.color);
      t.dataset.world = p.id;
      t.addEventListener("pointerdown", (e) => {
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
    setTimeout(() => w.remove(), 250);
    const d = this.done;
    this.done = null;
    d?.();
  }

  private fill(left: HTMLElement, right: HTMLElement, p: NotePage, onStamp: () => void) {
    left.replaceChildren();
    right.replaceChildren();
    const title = el("h2", "nb-title", left);
    title.innerHTML = `<span class="nb-title-icon">${p.icon}</span>${esc(p.name)}`;

    // Photos.
    const got = p.wishes.filter((w) => w.got).length;
    heading(left, "📷", `${got} / ${p.wishes.length}`);
    const grid = el("div", "nb-photos", left);
    let fresh = 0;
    p.wishes.forEach((w, i) => {
      const card = el("div", w.got ? "nb-card got" : "nb-card", grid);
      card.dataset.wish = w.key;
      card.style.setProperty("--tilt", `${((i * 37) % 7) - 3}deg`);
      const pic = el("div", "nb-pic", card);
      if (w.picture) {
        const img = el("img", "", pic) as HTMLImageElement;
        img.src = w.picture;
        img.draggable = false;
      } else {
        el("div", "nb-emoji", pic).textContent = w.icon;
      }
      const label = el("div", "nb-label", card);
      label.textContent = w.name;
      if (w.got) {
        el("div", "nb-tape", card);
        label.insertAdjacentHTML("beforeend", STRIKE);
        card.insertAdjacentHTML("beforeend", HANAMARU);
        if (w.fresh) {
          card.classList.add("fresh");
          const delay = 350 + fresh * 550;
          card.style.setProperty("--delay", `${delay}ms`);
          setTimeout(() => this.wrap && this.sfx.stamp(), delay + 150);
          fresh++;
        }
      }
    });
    if (fresh) setTimeout(() => this.wrap && this.sfx.fanfare(), 350 + fresh * 550 + 400);

    // Omiyage (worlds that have some).
    if (p.gifts?.length) {
      heading(right, "🎁", `${p.gifts.filter((g) => g.got).length} / ${p.gifts.length}`);
      const row = el("div", "nb-gifts", right);
      for (const g of p.gifts) {
        const b = el("div", g.got ? "nb-gift got" : "nb-gift", row);
        if (g.got) {
          b.style.setProperty("--box", g.box);
          b.style.setProperty("--ribbon", g.ribbon);
          el("div", "nb-box", b);
          el("div", "nb-check", b).textContent = "✓";
        } else {
          el("div", "nb-box", b);
          el("div", "nb-q", b).textContent = "?";
        }
      }
    }

    // The passport stamp.
    heading(right, "📕", "");
    const st = el("div", p.stamp.got ? "nb-stamp got" : "nb-stamp", right);
    const seal = el("div", "nb-seal", st);
    seal.textContent = p.stamp.got ? p.stamp.title : "?";
    if (p.stamp.got) {
      el("div", "nb-stamp-open", st).textContent = "👆";
      st.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.sfx.pop();
        onStamp();
      });
    }
  }
}

function heading(parent: HTMLElement, icon: string, count: string) {
  const h = el("h3", "nb-head", parent);
  h.innerHTML = `<span>${icon}</span><span class="nb-count">${count}</span>`;
}

/** A red crayon line through the word. */
const STRIKE = `<svg class="nb-strike" viewBox="0 0 100 12" preserveAspectRatio="none"><path pathLength="1" d="M3 8 C 20 5, 35 9, 52 6 S 82 4, 97 5"/></svg>`;

/** はなまる: the flower circle a Japanese teacher draws on good work. A spiral, ringed with petals. */
const HANAMARU = (() => {
  const petals = 9;
  const R = 14;
  const P = 21;
  let d = `M ${20 + R} 20`;
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const a1 = ((i + 1) / petals) * Math.PI * 2;
    const am = (a0 + a1) / 2;
    const c = (a: number, r: number) => `${(20 + Math.cos(a) * r).toFixed(1)} ${(20 + Math.sin(a) * r).toFixed(1)}`;
    d += ` Q ${c(am - 0.25, P)} ${c(am, P - 2)} Q ${c(am + 0.25, P)} ${c(a1, R)}`;
  }
  // The spiral in the middle, from the inside out.
  let s = "M 20 20";
  for (let k = 1; k <= 26; k++) {
    const a = k * 0.55;
    const r = 1 + k * 0.38;
    s += ` L ${(20 + Math.cos(a) * r).toFixed(1)} ${(20 + Math.sin(a) * r).toFixed(1)}`;
  }
  return `<svg class="nb-hana" viewBox="-4 -4 48 48"><path class="nb-hana-in" pathLength="1" d="${s}"/><path class="nb-hana-out" pathLength="1" d="${d}"/></svg>`;
})();

function el(tag: string, cls: string, parent: HTMLElement) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
}
