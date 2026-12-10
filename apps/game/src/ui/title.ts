import type { Sfx } from "../engine/audio";
import { LOCALES, locale, setLocale, onLocaleChange, t, type Locale } from "../i18n";
import { NAME_MAX } from "../game/hero";

/** What a save slot's card shows. */
export interface SlotCard {
  /** Her name (saves from before names have none: picking one asks for it). */
  hero?: string;
  /** Where she is (the level's icon and name). */
  icon: string;
  place: string;
  gifts: number;
  stamps: number;
  stampTotal: number;
  snaps: number;
}

export interface TitleOpts {
  /** Each slot's card, or `null` for an empty slot. Asked again whenever the cards redraw. */
  slots: () => (SlotCard | null)[];
  /** The slot played last: its card stands out, and Enter (or the dev panel) picks it. */
  last: number;
  /** Forget a slot (after she confirms on its card). */
  erase: (slot: number) => void;
}

/** The slot she picked, and the name she just typed for it (a new game, or a save from before names). */
export interface TitleChoice {
  slot: number;
  name?: string;
}

/** Each slot's color, like the cards in the travel picker. */
const COLORS = ["#ff8fa3", "#7fd1ae", "#8fc4ff"];
/** A word in each language's own script, so she can tell them apart without reading. */
const SCRIPT: Record<Locale, string> = { en: "ABC", ja: "あいう" };

type Page = "home" | "slots" | "name";

/**
 * The menus before the game, like a handheld game's: the title (logo, tap to start, language), then
 * three save slots, and for a new game a page to type her name. The world idles behind it.
 * `chosen` resolves with what she picked; the screen stays up until `close()` (or `remove()`, when
 * a curtain covers the switch).
 */
export class TitleScreen {
  readonly chosen: Promise<TitleChoice>;
  private el: HTMLElement;
  private cards: HTMLElement;
  private tap: HTMLElement;
  private logo: HTMLElement;
  private nameCard: HTMLElement;
  private nameLabel: HTMLElement;
  private input: HTMLInputElement;
  private ok: HTMLElement;
  private langBtns = new Map<Locale, HTMLElement>();
  private page: Page = "home";
  private data: (SlotCard | null)[] = [];
  private nameSlot = 0;
  private picked = false;
  private resolve!: (c: TitleChoice) => void;
  private stopLocale: () => void;

  constructor(
    private root: HTMLElement,
    private sfx: Sfx,
    private opts: TitleOpts,
  ) {
    this.chosen = new Promise((r) => (this.resolve = r));
    const e = (this.el = div("title"));
    e.dataset.page = "home";
    e.innerHTML = `
      <div class="title-petals">${Array.from({ length: 10 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
      <div class="title-home">
        <div class="title-logo">
          <div class="title-mascot">🧳</div>
          <h1></h1>
        </div>
        <p class="title-tap"></p>
        <div class="title-lang"></div>
      </div>
      <div class="title-slots"><div class="slot-cards"></div></div>
      <div class="title-name">
        <div class="name-card">
          <div class="slot-num"></div>
          <div class="name-label"></div>
          <input class="name-input" type="text" maxlength="${NAME_MAX}" autocomplete="off" autocorrect="off"
            autocapitalize="words" spellcheck="false" enterkeyhint="done" />
          <div class="name-ok">✓</div>
        </div>
      </div>
      <div class="title-back">←</div>`;
    this.tap = e.querySelector(".title-tap")!;
    this.logo = e.querySelector(".title-logo h1")!;
    this.cards = e.querySelector(".slot-cards")!;
    this.nameCard = e.querySelector(".name-card")!;
    this.nameLabel = e.querySelector(".name-label")!;
    this.input = e.querySelector(".name-input")!;
    this.ok = e.querySelector(".name-ok")!;

    const lang = e.querySelector<HTMLElement>(".title-lang")!;
    for (const l of Object.keys(LOCALES) as Locale[]) {
      const b = div("lang-btn");
      b.innerHTML = `<span class="lang-script">${SCRIPT[l]}</span>${LOCALES[l]}`;
      b.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        this.sfx.unlock();
        this.sfx.pop();
        setLocale(l);
      });
      this.langBtns.set(l, b);
      lang.append(b);
    }

    e.querySelector(".title-home")!.addEventListener("pointerdown", () => this.toSlots());
    e.querySelector(".title-back")!.addEventListener("pointerdown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.sfx.pop();
      this.back();
    });
    this.input.addEventListener("input", () => {
      this.ok.classList.toggle("ready", this.typed() !== "");
      this.sfx.tone(700 + Math.random() * 300, 0.05, { vol: 0.05, type: "triangle" });
    });
    this.ok.addEventListener("pointerdown", (ev) => {
      // Keep the keyboard up until the name is taken.
      ev.preventDefault();
      ev.stopPropagation();
      this.confirmName();
    });
    // Cards keep their taps to themselves (the joystick and the game must not see them).
    e.querySelector(".title-name")!.addEventListener("pointerdown", (ev) => ev.stopPropagation());

    this.stopLocale = onLocaleChange(() => this.text());
    this.text();
    window.addEventListener("keydown", this.onKey);
    // The game's own buttons and counters step aside while the menus are up.
    root.classList.add("titling");
    root.append(e);
  }

  /** Dismiss as if she picked the slot she played last (the dev panel does this when it opens). */
  skip() {
    this.finish({ slot: this.opts.last });
    this.close();
  }

  /** Fade out, revealing the game. */
  close() {
    this.cleanup();
    this.el.classList.add("hide");
    setTimeout(() => this.el.remove(), 600);
  }

  /** Take it away at once (a curtain is covering the screen). */
  remove() {
    this.cleanup();
    this.el.remove();
  }

  private cleanup() {
    this.input.blur();
    this.root.classList.remove("titling");
    this.stopLocale();
    window.removeEventListener("keydown", this.onKey);
  }

  private onKey = (e: KeyboardEvent) => {
    if (this.picked || e.repeat) return;
    if (this.page === "home") this.toSlots();
    else if (e.code === "Escape") this.back();
    else if (this.page === "name") {
      // Everything else is typing.
      if (e.code === "Enter" && !e.isComposing) this.confirmName();
    } else if (e.code === "Enter" || e.code === "Space") {
      // The name page focuses its box during this keydown: keep the key from typing into it.
      e.preventDefault();
      this.pick(this.opts.last);
    } else {
      const n = Number(e.key);
      if (n >= 1 && n <= this.data.length) {
        e.preventDefault();
        this.pick(n - 1);
      }
    }
  };

  private show(page: Page) {
    this.page = page;
    this.el.dataset.page = page;
  }

  private toSlots() {
    if (this.page === "slots") return;
    // The first tap also unlocks audio on iOS.
    this.sfx.unlock();
    this.sfx.pop();
    this.input.blur();
    this.renderCards();
    this.show("slots");
  }

  private back() {
    if (this.page === "name") this.toSlots();
    else this.show("home");
  }

  /** A slot was tapped: play it, or first ask her name (a new game, or a save from before names). */
  private pick(slot: number) {
    if (this.picked) return;
    if (this.data[slot]?.hero) this.finish({ slot });
    else this.askName(slot);
  }

  private askName(slot: number) {
    this.sfx.pop();
    this.nameSlot = slot;
    this.nameCard.style.setProperty("--card", COLORS[slot % COLORS.length]);
    this.nameCard.querySelector(".slot-num")!.textContent = String(slot + 1);
    this.input.value = "";
    this.ok.classList.remove("ready");
    this.show("name");
    // Inside the tap, so the iPad's keyboard comes up.
    this.input.focus({ preventScroll: true });
  }

  private typed() {
    return this.input.value.trim().slice(0, NAME_MAX);
  }

  private confirmName() {
    const name = this.typed();
    if (!name) {
      // Nothing typed: a little shake, and the cursor stays in the box.
      this.nameCard.classList.remove("shake");
      void this.nameCard.offsetWidth;
      this.nameCard.classList.add("shake");
      this.sfx.boing();
      this.input.focus({ preventScroll: true });
      return;
    }
    this.input.blur();
    this.nameCard.classList.add("picked");
    this.finish({ slot: this.nameSlot, name });
  }

  private finish(c: TitleChoice) {
    if (this.picked) return;
    this.picked = true;
    this.sfx.chime();
    this.cards.children[c.slot]?.classList.add("picked");
    this.el.classList.add("chosen");
    this.resolve(c);
  }

  private text() {
    this.tap.textContent = t("ui.tapToStart");
    this.logo.replaceChildren(
      ...[...t("game.title")].map((c, i) => {
        const s = document.createElement("span");
        s.style.setProperty("--i", String(i));
        s.textContent = c;
        if (c === " ") s.className = "gap";
        return s;
      }),
    );
    this.nameLabel.textContent = `✏️ ${t("menu.name")}`;
    for (const [l, b] of this.langBtns) b.classList.toggle("on", l === locale());
    this.renderCards();
  }

  private renderCards() {
    this.data = this.opts.slots();
    this.cards.replaceChildren(
      ...this.data.map((s, i) => {
        const card = div(s ? "slot" : "slot empty");
        card.style.setProperty("--card", COLORS[i % COLORS.length]);
        card.style.setProperty("--i", String(i));
        if (i === this.opts.last && s) card.classList.add("last");
        card.innerHTML = s
          ? `<div class="slot-num">${i + 1}</div>
             <div class="slot-icon">${s.icon}</div>
             <div class="slot-name"></div>
             <div class="slot-place"></div>
             <div class="slot-stats">
               <span><b>🎁</b>${s.gifts}</span><span><b>📕</b>${s.stamps}/${s.stampTotal}</span><span><b>📷</b>${s.snaps}</span>
             </div>
             <div class="slot-erase">🗑</div>
             <div class="slot-confirm"><div class="slot-yes">🗑</div><div class="slot-no">✕</div></div>`
          : `<div class="slot-num">${i + 1}</div>
             <div class="slot-icon">🌱</div>
             <div class="slot-name">${t("menu.new")}</div>`;
        if (s) {
          // Typed by the player: text, never markup.
          card.querySelector(".slot-name")!.textContent = s.hero ?? s.place;
          card.querySelector(".slot-place")!.textContent = s.hero ? s.place : "";
        }
        card.addEventListener("pointerdown", (ev) => {
          // No default: the mousedown after it would take focus off the name box it may open.
          ev.preventDefault();
          ev.stopPropagation();
          const target = ev.target as HTMLElement;
          if (target.closest(".slot-erase")) {
            this.sfx.pop();
            card.classList.add("confirm");
          } else if (target.closest(".slot-no")) {
            this.sfx.pop();
            card.classList.remove("confirm");
          } else if (target.closest(".slot-yes")) {
            this.sfx.noise(0.3, { vol: 0.1, freq: 900, q: 0.7 });
            this.opts.erase(i);
            this.renderCards();
            this.cards.children[i]?.classList.add("poof");
          } else if (!card.classList.contains("confirm")) {
            this.pick(i);
          }
        });
        return card;
      }),
    );
  }
}

function div(cls: string) {
  const e = document.createElement("div");
  e.className = cls;
  return e;
}
