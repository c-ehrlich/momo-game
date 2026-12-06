import type { Input } from "../engine/input";
import type { Sfx } from "../engine/audio";
import { t, onLocaleChange } from "../i18n";
import type { BoardingPass } from "../game/context";

/** DOM overlay: counters, buttons, toasts, the travel picker and the start screen. */
export class Hud {
  private giftPill: HTMLElement;
  private stampPill: HTMLElement;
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
    const counters = el("div", "counters");
    this.giftPill = el("div", "pill");
    this.stampPill = el("div", "pill");
    counters.append(this.giftPill, this.stampPill);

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

    root.append(counters, this.passEl, this.toastEl, jump, this.actionBtn);
    if (new URLSearchParams(location.search).has("debug")) {
      this.debugEl = el("div", "debug");
      root.append(this.debugEl);
    }
  }

  setCounts(gifts: number, giftTotal: number, stamps: number, stampTotal: number, bump?: "gift" | "stamp") {
    this.giftPill.innerHTML = `<span class="icon">🎁</span>${gifts}/${giftTotal}`;
    this.stampPill.innerHTML = `<span class="icon">📕</span>${stamps}/${stampTotal}`;
    // Places without gifts of their own (her house) hide the gift counter.
    this.giftPill.style.display = giftTotal ? "" : "none";
    const pill = bump === "gift" ? this.giftPill : bump === "stamp" ? this.stampPill : null;
    if (pill) {
      pill.classList.remove("bump");
      void pill.offsetWidth;
      pill.classList.add("bump");
    }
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

  /** The stamp counter (the passport flies into it after a new stamp). */
  stampTarget = () => this.stampPill;

  /** Make the stamp counter a button. */
  onStampTap(cb: () => void) {
    const pill = this.stampPill;
    pill.classList.add("tappable");
    pill.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      pill.classList.remove("bump");
      void pill.offsetWidth;
      pill.classList.add("bump");
      this.sfx.pop();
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

  /**
   * The flight: the curtain comes down and a plane flies in an arc from one city's icon to the
   * other's, over clouds. Resolves when the plane has landed (a tap hurries it); lift it with
   * `curtain(false)`.
   */
  flight(from: string, to: string, name: string): Promise<void> {
    const c = this.curtainEl();
    c.innerHTML = `<div class="flight">
      <div class="flight-cloud c1">☁️</div><div class="flight-cloud c2">☁️</div><div class="flight-cloud c3">☁️</div>
      <div class="flight-end from">${from}</div>
      <svg class="flight-path" viewBox="0 0 100 40" preserveAspectRatio="none"><path d="M6,34 Q50,-14 94,34" /></svg>
      <div class="flight-x"><div class="flight-y">✈️</div></div>
      <div class="flight-end to">${to}</div>
    </div><div class="curtain-name">${name}</div>`;
    c.classList.add("show");
    const fl = c.querySelector<HTMLElement>(".flight")!;
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        c.removeEventListener("pointerdown", hurry);
        resolve();
      };
      const hurry = () => {
        fl.classList.add("fast");
        setTimeout(finish, 500);
      };
      setTimeout(() => c.addEventListener("pointerdown", hurry), 600);
      setTimeout(finish, 3400);
    });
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
