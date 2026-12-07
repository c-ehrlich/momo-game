import "./drawingDesk.css";
import type { Sfx } from "../engine/audio";
import { CRAYONS, DrawingPaper, ERASER_RADIUS, type DrawingInteraction, type DrawingPoint } from "../game/drawing";
import { t } from "../i18n";

const CRAYON = `<svg viewBox="0 0 72 28" aria-hidden="true">
  <path d="M8 7h45l12 5.3q2.3 1.7 0 3.4L53 21H8q-3 0-3-3v-8q0-3 3-3Z" fill="currentColor" stroke="#492a26" stroke-opacity=".45"/>
  <path d="M10 7h41v14H10Z" fill="#ffefc9" opacity=".48"/>
  <path d="M14 7v14M18 7v14M43 7v14M47 7v14" stroke="#644144" stroke-width="1.65" opacity=".68"/>
  <path d="M22 13q8-3 17 0m-15 4h13" stroke="#754545" stroke-linecap="round" opacity=".58" fill="none"/>
  <path d="M52 9h2l9 4" stroke="#fff" stroke-opacity=".55" stroke-linecap="round" fill="none"/>
</svg>`;
const ERASER = `<svg viewBox="0 0 72 28" aria-hidden="true">
  <path d="M14 18 24 7q2-2 5-2h26q4 0 4 3v3L48 23H17q-4 0-4-3Z" fill="#b86d7d"/>
  <path d="M14 17 25 5q1-1 5-1h26q4 0 2 3L47 19H17q-4 0-3-2Z" fill="#f5a9b1"/>
  <path d="m31 4-13 15h16L47 4Z" fill="#fff0d4"/><path d="M18 19h16v4H18Z" fill="#dec4b1"/>
</svg>`;

const icon = (paths: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

export class DrawingDeskView {
  private readonly dialog = document.createElement("dialog");
  private readonly sheet: HTMLElement;
  private readonly tray: HTMLElement;
  private readonly buttons: HTMLButtonElement[];
  private readonly closeButton: HTMLButtonElement;
  private readonly title: HTMLElement;
  private readonly hang: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  private readonly flip: HTMLButtonElement;
  private readonly cursor: HTMLElement;
  private readonly eraserRing: HTMLElement;
  private selected = 0;
  private pointer: number | null = null;
  private lastSound = -Infinity;
  private interaction: DrawingInteraction | null = null;

  constructor(
    private readonly paper: DrawingPaper,
    private readonly sfx: Sfx,
  ) {
    const dialog = this.dialog;
    dialog.className = "drawing-desk";
    dialog.setAttribute("aria-labelledby", "drawing-title");
    dialog.innerHTML = `
      <section class="drawing-table">
        <header class="drawing-bar">
          <button class="drawing-puck drawing-close" type="button" autofocus>${icon('<path d="m7 7 10 10M17 7 7 17"/>')}</button>
          <h2 id="drawing-title"></h2>
          <button class="drawing-hang" type="button">${icon('<rect x="3.5" y="7" width="17" height="14" rx="2"/><path d="m8 7 4-4 4 4M6.8 17l4-4 2.8 2.7 2-1.5 1.8 2.8"/>')}<span></span></button>
        </header>
        <div class="drawing-work">
          <div class="drawing-tray" role="group"></div>
          <div class="drawing-sheet"></div>
          <div class="drawing-controls">
            <button class="drawing-puck drawing-flip" type="button">${icon('<path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4"/>')}</button>
            <button class="drawing-puck drawing-undo" type="button">${icon('<path d="m9 5-5 5 5 5M5 10h9.4c6.2 0 6.2 8.5 0 8.5H12"/>')}</button>
          </div>
        </div>
      </section>
      <div class="drawing-cursor" aria-hidden="true" hidden>${CRAYON}${ERASER}</div>
      <div class="drawing-eraser-ring" aria-hidden="true" hidden></div>`;
    this.title = dialog.querySelector("#drawing-title")!;
    this.closeButton = dialog.querySelector(".drawing-close")!;
    this.hang = dialog.querySelector(".drawing-hang")!;
    this.undo = dialog.querySelector(".drawing-undo")!;
    this.flip = dialog.querySelector(".drawing-flip")!;
    this.sheet = dialog.querySelector(".drawing-sheet")!;
    this.tray = dialog.querySelector(".drawing-tray")!;
    this.cursor = dialog.querySelector(".drawing-cursor")!;
    this.eraserRing = dialog.querySelector(".drawing-eraser-ring")!;
    this.buttons = [...CRAYONS.map(({ color }) => color), null].map((color, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "drawing-tool";
      button.innerHTML = (color ? CRAYON : ERASER) + '<span aria-hidden="true">✓</span>';
      if (color) button.style.setProperty("--wax", color);
      button.addEventListener("click", () => this.select(i));
      this.tray.append(button);
      return button;
    });
    const c = paper.canvas;
    c.className = "drawing-canvas";
    this.sheet.append(c);
    c.addEventListener("pointerdown", this.down);
    c.addEventListener("pointermove", this.move);
    c.addEventListener("pointerup", this.up);
    c.addEventListener("pointercancel", this.cancel);
    c.addEventListener("lostpointercapture", this.cancel);
    c.addEventListener("pointerleave", this.hideIndicators);
    c.addEventListener("contextmenu", (e) => e.preventDefault());

    this.closeButton.addEventListener("click", () => this.close());
    this.hang.addEventListener("click", () => {
      this.finish();
      const slot = paper.hang();
      if (slot !== null) this.close(slot);
    });
    this.undo.addEventListener("click", this.undoStroke);
    this.flip.addEventListener("click", () => {
      this.finish();
      this.hideIndicators();
      paper.flip();
      this.positionTray();
      sfx.pop();
    });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      this.close();
    });
    dialog.addEventListener("keydown", (e) => {
      // Keys in the desk must not jump or interact with the game behind it.
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        this.close();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        this.undoStroke();
      }
    });
    window.addEventListener("pagehide", () => {
      if (!this.active) return;
      this.finish();
      paper.flush();
    });
    document.body.append(dialog);
  }

  get active() {
    return this.interaction !== null;
  }

  open(interaction: DrawingInteraction) {
    this.interaction = interaction;
    this.title.textContent = t("drawing.title");
    this.closeButton.setAttribute("aria-label", t("drawing.close"));
    this.paper.canvas.setAttribute("aria-label", t("drawing.paper"));
    this.tray.setAttribute("aria-label", t("drawing.tools"));
    this.hang.querySelector("span")!.textContent = t("drawing.hang");
    this.undo.setAttribute("aria-label", t("drawing.undo"));
    this.buttons.forEach((button, i) => button.setAttribute("aria-label", t(CRAYONS[i]?.label ?? "drawing.eraser")));
    this.positionTray();
    this.select(this.selected, false);
    this.updateButtons();
    this.dialog.showModal();
  }

  close(hung: number | null = null) {
    const interaction = this.interaction;
    if (!interaction) return;
    this.finish();
    this.paper.flush();
    this.hideIndicators();
    this.interaction = null;
    this.dialog.close();
    interaction.closed(hung);
  }

  private positionTray() {
    this.dialog.classList.toggle("drawing-right", this.paper.right);
    const label = t(this.paper.right ? "drawing.trayLeft" : "drawing.trayRight");
    this.flip.setAttribute("aria-label", label);
    this.flip.title = label;
  }

  private select(tool: number, sound = true) {
    if (sound) {
      this.finish();
      this.hideIndicators();
      this.sfx.pop();
    }
    this.selected = tool;
    this.buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === tool)));
    const crayon = CRAYONS[tool];
    this.cursor.style.color = crayon?.color ?? "";
    this.cursor.classList.toggle("eraser", !crayon);
  }

  private updateButtons() {
    this.undo.disabled = !this.paper.canUndo;
    this.hang.disabled = !this.paper.marked;
  }

  private point(e: PointerEvent, r: DOMRect): DrawingPoint {
    const c = this.paper.canvas;
    return {
      x: ((e.clientX - r.left) / r.width) * c.width,
      y: ((e.clientY - r.top) / r.height) * c.height,
    };
  }

  private indicate(e: PointerEvent, r: DOMRect) {
    const inside = e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom;
    const eraser = this.selected === CRAYONS.length;
    this.cursor.hidden = e.pointerType !== "mouse" || !inside;
    this.cursor.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
    this.eraserRing.hidden = !inside || !eraser || (e.pointerType !== "mouse" && this.pointer !== e.pointerId);
    this.eraserRing.style.transform = this.cursor.style.transform;
    this.eraserRing.style.setProperty("--diameter", `${(2 * ERASER_RADIUS * r.width) / this.paper.canvas.width}px`);
  }

  private hideIndicators = () => {
    this.cursor.hidden = true;
    this.eraserRing.hidden = true;
  };

  private sound(e: PointerEvent) {
    if (e.timeStamp - this.lastSound < 90) return;
    this.lastSound = e.timeStamp;
    const erasing = this.selected === CRAYONS.length;
    this.sfx.noise(0.055, { vol: 0.034, freq: erasing ? 1900 : 2900 + Math.random() * 1400, q: 1.5 });
  }

  private down = (e: PointerEvent) => {
    if (this.pointer !== null || e.button !== 0) return;
    e.preventDefault();
    const c = this.paper.canvas;
    const r = c.getBoundingClientRect();
    this.pointer = e.pointerId;
    c.setPointerCapture(e.pointerId);
    if (this.paper.begin(this.selected, this.point(e, r))) {
      this.sound(e);
      this.updateButtons();
    }
    this.indicate(e, r);
  };

  private move = (e: PointerEvent) => {
    if (this.pointer !== null && this.pointer !== e.pointerId) return;
    const r = this.paper.canvas.getBoundingClientRect();
    if (this.pointer === e.pointerId) {
      const events = e.getCoalescedEvents?.();
      for (const sample of events?.length ? events : [e]) this.paper.move(this.point(sample, r));
      this.sound(e);
    }
    this.indicate(e, r);
  };

  private finish() {
    const c = this.paper.canvas;
    const id = this.pointer;
    this.pointer = null;
    if (id !== null && c.hasPointerCapture(id)) c.releasePointerCapture(id);
    this.paper.end();
    this.updateButtons();
  }

  private up = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    const r = this.paper.canvas.getBoundingClientRect();
    this.paper.move(this.point(e, r));
    this.finish();
    this.indicate(e, r);
  };

  private cancel = (e: PointerEvent) => {
    if (e.pointerId !== this.pointer) return;
    this.finish();
    this.hideIndicators();
  };

  private undoStroke = () => {
    this.finish();
    if (!this.paper.canUndo) return;
    this.paper.undo();
    this.updateButtons();
    this.sfx.pop();
  };
}
