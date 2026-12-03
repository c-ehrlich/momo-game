import type { Input } from "../engine/input";
import type { Sfx } from "../engine/audio";
import type { Interactable } from "../game/context";

/** DOM overlay: counters, buttons, toasts, the passport stamp and the start screen. */
export class Hud {
  private giftPill: HTMLElement;
  private stampPill: HTMLElement;
  private toastEl: HTMLElement;
  private toastTimer = 0;
  private actionBtn: HTMLElement;
  private actionIcon: HTMLElement;
  private actionLabel: HTMLElement;
  private stampPage: HTMLElement;
  private stampInk: HTMLElement;
  private current: Interactable | null = null;
  private debugEl: HTMLElement | null = null;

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

    this.stampPage = el("div", "stamp-page");
    this.stampInk = el("div", "stamp-ink");
    this.stampPage.append(this.stampInk);

    root.append(counters, this.toastEl, jump, this.actionBtn, this.stampPage);
    if (new URLSearchParams(location.search).has("debug")) {
      this.debugEl = el("div", "debug");
      root.append(this.debugEl);
    }
  }

  setCounts(gifts: number, giftTotal: number, stamps: number, stampTotal: number, bump?: "gift" | "stamp") {
    this.giftPill.innerHTML = `<span class="icon">🎁</span>${gifts}/${giftTotal}`;
    this.stampPill.innerHTML = `<span class="icon">📕</span>${stamps}/${stampTotal}`;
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

  setAction(it: Interactable | null) {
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

  stamp(title: string, sub: string) {
    this.stampInk.innerHTML = `${title}<small>${sub}</small>`;
    this.stampPage.classList.remove("slam");
    this.stampPage.classList.add("show");
    setTimeout(() => {
      this.stampPage.classList.add("slam");
      setTimeout(() => this.sfx.stamp(), 300);
    }, 450);
    setTimeout(() => this.stampPage.classList.remove("show"), 2600);
  }

  debug(text: string) {
    if (this.debugEl) this.debugEl.textContent = text;
  }

  /** Shows the title screen. Resolves on the first tap, which also unlocks audio on iOS. */
  waitForStart(): Promise<void> {
    const start = el("div", "start");
    start.innerHTML = `<h1>Momo</h1><p>タップして スタート</p>`;
    this.root.append(start);
    return new Promise((resolve) => {
      const go = () => {
        this.sfx.unlock();
        start.classList.add("hide");
        setTimeout(() => start.remove(), 600);
        window.removeEventListener("keydown", go);
        resolve();
      };
      start.addEventListener("pointerdown", go, { once: true });
      window.addEventListener("keydown", go);
    });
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
