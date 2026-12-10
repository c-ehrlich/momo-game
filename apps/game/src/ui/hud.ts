import type { Input } from "../engine/input";
import type { Sfx } from "../engine/audio";
import { t, onLocaleChange } from "../i18n";
import type { BoardingPass } from "../game/context";

/** One photo wish in the strip next to the notebook. */
export interface GoalChip {
  id: string;
  icon: string;
  picture?: string;
  got: boolean;
}

/** DOM overlay: the notebook and wish strip, buttons, toasts, the travel picker and the start screen. */
export class Hud {
  private goals: HTMLElement;
  private cover: HTMLElement;
  private coverIcon: HTMLElement;
  private strip: HTMLElement;
  private chips = new Map<string, HTMLElement>();
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private actionBtn: HTMLElement;
  private actionIcon: HTMLElement;
  private actionLabel: HTMLElement;
  private current: { icon: string; label: string } | null = null;
  private debugEl: HTMLElement | null = null;
  private startNow: (() => void) | null = null;
  private passEl: HTMLElement;

  constructor(
    private root: HTMLElement,
    input: Input,
    private sfx: Sfx,
  ) {
    // Top left: her notebook (tap it for the lists), and this world's photo wishes beside it.
    this.goals = el("div", "goals");
    this.cover = el("div", "goals-cover");
    this.coverIcon = el("div", "goals-cover-icon");
    this.cover.append(this.coverIcon, el("div", "goals-ribbon"), el("div", "goals-dot"));
    this.strip = el("div", "goals-strip");
    this.goals.append(this.cover, this.strip);

    this.toastEl = el("div", "toast");

    const jump = el("div", "btn btn-jump");
    jump.textContent = "⤴";
    pressable(jump, (down) => input.pressJump(down));

    this.actionBtn = el("div", "btn btn-action");
    this.actionIcon = el("div", "icon");
    this.actionLabel = el("div", "label");
    this.actionBtn.append(this.actionIcon, this.actionLabel);
    pressable(this.actionBtn, (down) => {
      if (down) input.pressAction();
    });

    this.passEl = el("div", "pass");

    root.append(this.goals, this.passEl, this.toastEl, jump, this.actionBtn);
    if (new URLSearchParams(location.search).has("debug")) {
      this.debugEl = el("div", "debug");
      root.append(this.debugEl);
    }
  }

  /** This world on the notebook's cover, and its wishes in the strip (in color once she has the photo). */
  setGoals(icon: string, color: string, wishes: readonly GoalChip[]) {
    this.coverIcon.textContent = icon;
    this.cover.style.setProperty("--cover", color);
    this.strip.replaceChildren();
    this.chips.clear();
    for (const w of wishes) {
      const c = el("div", w.got ? "goals-chip got" : "goals-chip");
      c.dataset.wish = w.id;
      if (w.picture) {
        const img = document.createElement("img");
        img.src = w.picture;
        img.draggable = false;
        c.append(img);
      } else c.textContent = w.icon;
      this.strip.append(c);
      this.chips.set(w.id, c);
    }
    this.strip.style.display = wishes.length ? "" : "none";
  }

  /** A wish came true: its chip gets its color (the pop plays when the strip is back in view). */
  wishGot(id: string) {
    const c = this.chips.get(id);
    if (!c) return;
    c.classList.add("got");
    restart(c, "tick");
  }

  /** Something new for the notebook (a photo, a gift, a stamp): the cover hops and gets its red dot. */
  bumpGoals(newInside = true) {
    restart(this.cover, "bump");
    if (newInside) this.cover.classList.add("new");
  }

  /** The notebook was opened: the red dot goes. */
  clearGoalsDot() {
    this.cover.classList.remove("new");
  }

  toast(text: string, sub?: string, seconds = 2.2) {
    this.toastEl.innerHTML = sub ? `${text}<small>${sub}</small>` : text;
    this.toastEl.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove("show"), seconds * 1000);
  }

  setAction(it: { icon: string; label: string } | null) {
    if (it === this.current) return;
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

  /** Tapping the notebook or the strip. */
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

  /** Shows the title screen. Resolves on the first tap, which also unlocks audio on iOS. */
  waitForStart(): Promise<void> {
    const start = el("div", "start");
    const tap = el("p", "");
    tap.textContent = t("ui.tapToStart");
    const stop = onLocaleChange(() => (tap.textContent = t("ui.tapToStart")));
    start.append(tap);
    this.root.append(start);
    return new Promise((resolve) => {
      const go = () => {
        this.startNow = null;
        stop();
        this.sfx.unlock();
        start.classList.add("hide");
        setTimeout(() => start.remove(), 600);
        window.removeEventListener("keydown", go);
        resolve();
      };
      this.startNow = go;
      start.addEventListener("pointerdown", go, { once: true });
      window.addEventListener("keydown", go);
    });
  }

  /**
   * Her name, the first time she plays: a name tag with her picture, a big box to type in (a
   * grown-up can help) and ✓. Resolves with the name, trimmed and at most `max` characters.
   */
  askName(picture: HTMLCanvasElement, max: number, current = ""): Promise<string> {
    this.sfx.pop();
    const wrap = el("div", "name-card");
    const tag = el("div", "name-tag");
    const head = el("div", "name-head");
    head.textContent = t("ui.name");
    picture.classList.add("name-pic");
    const input = document.createElement("input");
    input.className = "name-input";
    input.maxLength = max;
    input.value = current;
    input.autocomplete = "off";
    input.spellcheck = false;
    input.enterKeyHint = "done";
    input.setAttribute("aria-label", t("ui.name"));
    const ok = el("div", "name-ok");
    ok.textContent = "✓";
    tag.append(head, picture, input);
    wrap.append(tag, ok);
    this.root.append(wrap);
    requestAnimationFrame(() => wrap.classList.add("show"));
    const name = () => [...input.value.trim()].slice(0, max).join("");
    const refresh = () => ok.classList.toggle("ready", name().length > 0);
    refresh();
    // On a computer the cursor is in the box at once; on the iPad a tap on it brings up the keyboard.
    setTimeout(() => input.focus(), 350);
    return new Promise((resolve) => {
      const done = () => {
        const n = name();
        if (!n) {
          restart(tag, "shake");
          input.focus();
          return;
        }
        input.blur();
        this.sfx.chime();
        wrap.classList.remove("show");
        setTimeout(() => wrap.remove(), 350);
        resolve(n);
      };
      input.addEventListener("input", () => {
        refresh();
        this.sfx.tone(700 + Math.random() * 300, 0.04, { vol: 0.04, type: "triangle" });
      });
      input.addEventListener("keydown", (e) => {
        // Not while choosing kana in the IME: its Enter picks the word.
        if (e.key === "Enter" && !e.isComposing) done();
      });
      ok.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        e.stopPropagation();
        restart(ok, "down");
        done();
      });
      // Taps on the card focus the box; nothing reaches the game underneath.
      wrap.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (e.target !== input) {
          e.preventDefault();
          input.focus();
        }
      });
    });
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
  }

  /** Dismiss the title screen as if tapped (the dev panel does this when it opens). */
  skipStart() {
    this.startNow?.();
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
