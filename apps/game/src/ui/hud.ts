import type { Input } from "../engine/input";
import type { Sfx } from "../engine/audio";
import { t } from "../i18n";
import { TitleScreen, type TitleOpts } from "./title";
import { buyTicket } from "./ticketMachine";
import type { BoardingPass } from "../game/context";

/** DOM overlay: the notebook, buttons, toasts, the travel picker and the start screen. */
export class Hud {
  private goals: HTMLElement;
  private cover: HTMLElement;
  private coverIcon: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private actionBtn: HTMLElement;
  private actionIcon: HTMLElement;
  private actionLabel: HTMLElement;
  private current: { icon: string; label: string } | null = null;
  private promptResolve: (() => void) | null = null;
  private promptTimer = 0;
  private debugEl: HTMLElement | null = null;
  private titleScreen: TitleScreen | null = null;
  private passEl: HTMLElement;

  constructor(
    /** Quests put their own cards over the game here (`ui/cards/`). */
    readonly root: HTMLElement,
    input: Input,
    private sfx: Sfx,
  ) {
    // Top left: her notebook (tap it for the lists).
    this.goals = el("div", "goals");
    this.cover = el("div", "goals-cover");
    this.coverIcon = el("div", "goals-cover-icon");
    this.cover.append(this.coverIcon, el("div", "goals-ribbon"), el("div", "goals-dot"));
    this.goals.append(this.cover);

    this.toastEl = el("div", "toast");

    const jump = el("div", "btn btn-jump");
    jump.textContent = "⤴";
    pressable(jump, (down) => input.pressJump(down));

    this.actionBtn = el("div", "btn btn-action");
    this.actionIcon = el("div", "icon");
    this.actionLabel = el("div", "label");
    this.actionBtn.append(this.actionIcon, this.actionLabel);
    pressable(this.actionBtn, (down) => {
      if (!down) return;
      if (this.promptResolve) this.promptResolve();
      else input.pressAction();
    });

    this.passEl = el("div", "pass");

    root.append(this.goals, this.passEl, this.toastEl, jump, this.actionBtn);
    if (new URLSearchParams(location.search).has("debug")) {
      this.debugEl = el("div", "debug");
      root.append(this.debugEl);
    }
  }

  /** This world on the notebook's cover. */
  setGoals(icon: string, color: string) {
    this.coverIcon.textContent = icon;
    this.cover.style.setProperty("--cover", color);
  }

  /** Something new for the notebook (a photo, a quest, a stamp): the cover hops and gets its red dot. */
  bumpGoals(newInside = true) {
    restart(this.cover, "bump");
    if (newInside) this.cover.classList.add("new");
  }

  /** The notebook was opened: the red dot and first-time pointer go. */
  clearGoalsDot() {
    this.cover.classList.remove("new", "fresh");
  }

  /** Hide the top-left notebook during the bedroom intro, then pop it in. */
  setGoalsVisible(on: boolean, animate = false) {
    const wasHidden = this.goals.classList.contains("hidden");
    this.goals.classList.toggle("hidden", !on);
    if (on && animate && wasHidden) {
      restart(this.goals, "reveal");
      this.sfx.chime();
      this.bumpGoals(false);
    }
  }

  /** One-time 👆 pointer on the notebook cover until she has opened it: her quests and wishes are only in there. */
  setGoalsFresh(on: boolean) {
    this.cover.classList.toggle("fresh", on);
  }

  /**
   * Pause inside a cutscene until she taps the big action button (or presses E / Enter / Space).
   * After a short pause, a friendly 👆 pointer appears so she knows to tap it.
   */
  promptAction(icon: string, label: string): Promise<void> {
    this.cancelActionPrompt();
    this.current = null;
    this.actionIcon.textContent = icon;
    this.actionLabel.textContent = label;
    this.root.classList.add("prompt-action");
    this.actionBtn.classList.add("show");
    this.sfx.pop();
    this.promptTimer = window.setTimeout(() => {
      if (this.promptResolve) this.actionBtn.classList.add("fresh");
    }, 2000);
    return new Promise<void>((resolve) => {
      const done = () => {
        window.removeEventListener("keydown", onKey, true);
        clearTimeout(this.promptTimer);
        this.promptResolve = null;
        this.root.classList.remove("prompt-action");
        this.actionBtn.classList.remove("show", "fresh", "nudge");
        this.sfx.pop();
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.repeat) return;
        if (e.code === "KeyE" || e.code === "Enter" || e.code === "Space") {
          e.preventDefault();
          e.stopImmediatePropagation();
          done();
        }
      };
      this.promptResolve = done;
      window.addEventListener("keydown", onKey, true);
    });
  }

  /** Gentle bounce on the prompted action button if she taps the 3D scene instead. */
  nudgeAction() {
    if (this.promptResolve) {
      this.actionBtn.classList.add("fresh");
      restart(this.actionBtn, "nudge");
    }
  }

  /** Drop an active action prompt if the level changes or a cutscene ends unexpectedly. */
  cancelActionPrompt() {
    if (!this.promptResolve) return;
    clearTimeout(this.promptTimer);
    this.promptResolve = null;
    this.root.classList.remove("prompt-action");
    this.actionBtn.classList.remove("show", "fresh", "nudge");
  }

  toast(text: string, sub?: string, seconds = 2.2) {
    this.toastEl.innerHTML = sub ? `${text}<small>${sub}</small>` : text;
    this.toastEl.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove("show"), seconds * 1000);
  }

  setAction(it: { icon: string; label: string } | null) {
    if (this.promptResolve || it === this.current) return;
    this.current = it;
    if (it) {
      this.actionIcon.textContent = it.icon;
      this.actionLabel.textContent = it.label;
      this.actionBtn.classList.add("show");
      this.sfx.pop();
    } else {
      this.actionBtn.classList.remove("show");
    }
  }

  /**
   * The boarding pass from check-in, a little ticket under the counters with the city it flies to.
   * `null` puts it away (boarding, or a new level).
   */
  setPass(p: BoardingPass | null) {
    const e = this.passEl;
    if (!p) {
      e.classList.remove("show");
      return;
    }
    e.style.setProperty("--card", p.color);
    e.innerHTML = `<span class="pass-plane">✈</span><span class="pass-icon">${p.icon}</span><span class="pass-name">${p.name}</span>`;
    e.classList.remove("show");
    void e.offsetWidth;
    e.classList.add("show");
  }

  /** The notebook's cover (the passport flies into it after a new stamp). */
  stampTarget = () => this.cover;

  /** Tapping the notebook. */
  onGoalsTap(cb: () => void) {
    this.goals.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      restart(this.cover, "bump");
      cb();
    });
  }

  /**
   * The destination picker (check-in): one big card per destination (icon + short name). Resolves
   * with the chosen id, or null if she closes it. A card marked `here` can't be picked.
   */
  pickWorld(items: { id: string; name: string; icon: string; color: string; here: boolean }[]): Promise<string | null> {
    this.sfx.pop();
    const wrap = el("div", "picker");
    const cards = el("div", "picker-cards");
    cards.style.setProperty("--n", String(Math.min(4, items.length)));
    const close = el("div", "picker-close");
    close.textContent = "✕";
    wrap.append(cards, close);
    this.root.append(wrap);
    requestAnimationFrame(() => wrap.classList.add("show"));
    return new Promise((resolve) => {
      const done = (id: string | null) => {
        wrap.classList.remove("show");
        window.removeEventListener("keydown", onKey);
        setTimeout(() => wrap.remove(), 300);
        resolve(id);
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code === "Escape") done(null);
        const n = Number(e.key);
        if (n >= 1 && n <= items.length && !items[n - 1].here) done(items[n - 1].id);
      };
      window.addEventListener("keydown", onKey);
      for (const it of items) {
        const card = el("div", it.here ? "picker-card here" : "picker-card");
        card.style.setProperty("--card", it.color);
        card.dataset.world = it.id;
        card.innerHTML = `<div class="picker-icon">${it.icon}</div><div class="picker-name">${it.name}</div>${it.here ? `<div class="picker-here">${t("ui.here")}</div>` : ""}`;
        if (!it.here) {
          card.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            card.classList.add("down");
            done(it.id);
          });
        }
        cards.append(card);
      }
      close.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        done(null);
      });
      wrap.addEventListener("pointerdown", (e) => {
        if (e.target === wrap) done(null);
      });
    });
  }

  /**
   * The outfit picker: a tray along the bottom with one card per outfit (a picture of her wearing
   * it, and its name). Tapping a card calls `onPick` at once, so she sees it on herself above the
   * tray, and can try the next one. Resolves when she taps ✓.
   */
  pickOutfit(
    items: { id: string; name: string; picture: HTMLCanvasElement }[],
    current: string,
    onPick: (id: string) => void,
  ): Promise<void> {
    this.sfx.pop();
    const wrap = el("div", "closet");
    const tray = el("div", "closet-tray");
    const cards = el("div", "closet-cards");
    const ok = el("div", "closet-ok");
    ok.textContent = "✓";
    tray.append(cards, ok);
    wrap.append(tray);
    this.root.append(wrap);
    // The jump button and the joystick make room for the tray.
    this.root.classList.add("dressing");
    requestAnimationFrame(() => wrap.classList.add("show"));
    return new Promise((resolve) => {
      const byId = new Map<string, HTMLElement>();
      const pick = (id: string) => {
        if (id === current) return;
        current = id;
        for (const [k, c] of byId) c.classList.toggle("on", k === id);
        onPick(id);
      };
      const done = () => {
        wrap.classList.remove("show");
        this.root.classList.remove("dressing");
        window.removeEventListener("keydown", onKey);
        setTimeout(() => wrap.remove(), 300);
        this.sfx.pop();
        resolve();
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.code === "Escape") done();
        const n = Number(e.key);
        if (n >= 1 && n <= items.length) pick(items[n - 1].id);
      };
      window.addEventListener("keydown", onKey);
      for (const it of items) {
        const card = el("div", it.id === current ? "closet-card on" : "closet-card");
        card.dataset.outfit = it.id;
        const name = el("div", "closet-name");
        name.textContent = it.name;
        card.append(it.picture, name);
        card.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          pick(it.id);
        });
        byId.set(it.id, card);
        cards.append(card);
      }
      ok.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        ok.classList.add("down");
        done();
      });
    });
  }

  /** Konan station's ticket machine, up close (`ticketMachine.ts`): true once she took her ticket. */
  buyTicket(to: string): Promise<boolean> {
    return buyTicket(this.root, this.sfx, { to });
  }

  /**
   * A row of pictures to choose from, like the closet's tray but pictures only (the scarecrow's
   * face, what goes in her suitcase): one tap picks and closes it. Keys 1–n pick too.
   */
  pickPicture(items: readonly { id: string; picture: string }[]): Promise<string> {
    this.sfx.pop();
    const wrap = el("div", "closet pick");
    const tray = el("div", "closet-tray");
    const cards = el("div", "closet-cards");
    cards.style.setProperty("--n", String(Math.min(4, items.length)));
    tray.append(cards);
    wrap.append(tray);
    this.root.append(wrap);
    this.root.classList.add("dressing");
    requestAnimationFrame(() => wrap.classList.add("show"));
    return new Promise((resolve) => {
      let done = false;
      const pick = (id: string, card?: HTMLElement) => {
        if (done) return;
        done = true;
        card?.classList.add("on");
        window.removeEventListener("keydown", onKey);
        this.sfx.pop();
        setTimeout(() => {
          wrap.classList.remove("show");
          this.root.classList.remove("dressing");
          setTimeout(() => wrap.remove(), 300);
          resolve(id);
        }, 250);
      };
      const onKey = (e: KeyboardEvent) => {
        const n = Number(e.key);
        if (n >= 1 && n <= items.length) pick(items[n - 1].id, cards.children[n - 1] as HTMLElement);
      };
      window.addEventListener("keydown", onKey);
      for (const it of items) {
        const card = el("div", "closet-card");
        card.dataset.pick = it.id;
        const img = document.createElement("img");
        img.src = it.picture;
        img.draggable = false;
        card.append(img);
        card.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          e.stopPropagation();
          pick(it.id, card);
        });
        cards.append(card);
      }
    });
  }

  /** Full-screen curtain while a world loads: shows the destination's icon and name. */
  curtain(show: boolean, icon = "", name = ""): Promise<void> {
    const c = this.curtainEl();
    if (show) c.innerHTML = `<div class="curtain-icon">${icon}</div><div class="curtain-name">${name}</div>`;
    c.classList.toggle("show", show);
    return new Promise((r) => setTimeout(r, show ? 420 : 50));
  }

  private curtainEl() {
    let c = this.root.querySelector<HTMLElement>(".curtain");
    if (!c) {
      c = el("div", "curtain");
      this.root.append(c);
      void c.offsetWidth;
    }
    return c;
  }

  debug(text: string) {
    if (this.debugEl) this.debugEl.textContent = text;
  }

  /**
   * Shows the title screen and the save slots behind it (`ui/title.ts`). Its `chosen` resolves with
   * the slot she picks; the first tap also unlocks audio on iOS.
   */
  title(opts: TitleOpts): TitleScreen {
    const title = new TitleScreen(this.root, this.sfx, opts);
    this.titleScreen = title;
    void title.chosen.then(() => {
      if (this.titleScreen === title) this.titleScreen = null;
    });
    return title;
  }

  /**
   * All of a world's photo wishes: its icon and a big star burst in the middle of the screen with
   * "All done!", then it shrinks into the notebook. Resolves when it has gone.
   */
  allWishes(icon: string): Promise<void> {
    const c = el("div", "all-wishes");
    c.innerHTML = `<div class="all-rays"></div><div class="all-icon">${icon}</div><div class="all-stars">⭐️⭐️⭐️</div><div class="all-text">${t("ui.allPhotos")}</div>`;
    this.root.append(c);
    this.sfx.fanfare();
    setTimeout(() => this.sfx.twinkle(8), 400);
    const cover = this.cover.getBoundingClientRect();
    const box = c.getBoundingClientRect();
    const dx = cover.left + cover.width / 2 - (box.left + box.width / 2);
    const dy = cover.top + cover.height / 2 - (box.top + box.height / 2);
    c.style.setProperty("--dx", `${dx}px`);
    c.style.setProperty("--dy", `${dy}px`);
    return new Promise((resolve) => {
      setTimeout(() => {
        c.classList.add("away");
        setTimeout(() => {
          c.remove();
          this.bumpGoals();
          resolve();
        }, 600);
      }, 2600);
    });
  }

  /** While a cutscene plays, the buttons and the notebook step aside. */
  setCutscene(on: boolean) {
    this.root.classList.toggle("cutscene", on);
    if (!on) this.cancelActionPrompt();
  }

  /** Dismiss the title screen as if she picked her last slot (the dev panel does this when it opens). */
  skipStart() {
    this.titleScreen?.skip();
  }
}

function el(tag: string, cls: string) {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

/** Replay a one-shot CSS animation class. */
function restart(e: HTMLElement, cls: string) {
  e.classList.remove(cls);
  void e.offsetWidth;
  e.classList.add(cls);
}

function pressable(e: HTMLElement, cb: (down: boolean) => void) {
  e.addEventListener("pointerdown", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    e.setPointerCapture(ev.pointerId);
    e.classList.add("down");
    cb(true);
  });
  const up = (ev: PointerEvent) => {
    ev.stopPropagation();
    e.classList.remove("down");
    cb(false);
  };
  e.addEventListener("pointerup", up);
  e.addEventListener("pointercancel", up);
}
