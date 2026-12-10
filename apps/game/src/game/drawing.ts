export const CRAYONS = [
  { color: "#dc615a", label: "drawing.coral" },
  { color: "#dc9d24", label: "drawing.gold" },
  { color: "#489d76", label: "drawing.mint" },
  { color: "#528ec7", label: "drawing.blue" },
  { color: "#9667b2", label: "drawing.purple" },
] as const;

export const PAPER = "#fffdf0";
const WIDTH = 800;
const HEIGHT = 576;
const FRAMES = 3;
const UNDO_LIMIT = 12;
export const ERASER_RADIUS = 29;

export interface DrawingSave {
  draft: string | null;
  frames: (string | null)[];
  next: number;
}

/** The bedroom supplies the in-world camera and updates its paper and frames when the desk closes. */
export interface DrawingDeskPort {
  readonly draft: HTMLCanvasElement;
  frame(index: number): HTMLCanvasElement | null;
  open(interaction: DrawingInteraction): void;
}

export interface DrawingInteraction {
  camera: import("../engine/camera").CameraStage;
  closed(hung: number | null): void;
}

export function readDrawingSave(value: unknown): DrawingSave {
  const d = value as Partial<DrawingSave> | undefined;
  const png = (x: unknown) => (typeof x === "string" && x.startsWith("data:image/png;base64,") ? x : null);
  return {
    draft: png(d?.draft),
    frames: Array.from({ length: FRAMES }, (_, i) => png(Array.isArray(d?.frames) ? d.frames[i] : null)),
    next: typeof d?.next === "number" && Number.isInteger(d.next) && d.next >= 0 && d.next < FRAMES ? d.next : 0,
  };
}

export type DrawingPoint = { x: number; y: number };
type UndoEntry = { pixels: ImageData; ink: boolean };

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** A small, reusable wax stamp. Its gaps make a crayon stroke look rubbed onto paper. */
function wax(color: string) {
  const size = 20;
  const c = canvas(size, size);
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2) / (size / 2);
      if (r >= 1 || Math.random() < 0.16) continue;
      g.globalAlpha = (0.09 + Math.random() * 0.36) * Math.min(1, (1 - r) * 4);
      g.fillRect(x, y, 1, 1);
    }
  return c;
}

async function restore(c: HTMLCanvasElement, url: string | null) {
  if (!url) return false;
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return true;
  } catch {
    return false;
  }
}

/** Device-independent ink, undo and the three physical wall pictures. */
export class DrawingPaper {
  readonly canvas = canvas(WIDTH, HEIGHT);
  private readonly ink = this.canvas.getContext("2d", { willReadFrequently: true })!;
  private readonly wax = CRAYONS.map(({ color }) => wax(color));
  private readonly frames: (HTMLCanvasElement | null)[] = Array.from({ length: FRAMES }, () => null);
  private readonly undoStack: UndoEntry[] = [];
  private stroke: { tool: number; point: DrawingPoint; carry: number } | null = null;
  private dirty = false;
  private timer = 0;
  private hasInk = false;
  private saved: DrawingSave;

  constructor(
    saved: DrawingSave,
    private readonly remember: (saved: DrawingSave) => void,
  ) {
    this.saved = saved;
  }

  async load() {
    this.hasInk = await restore(this.canvas, this.saved.draft);
    await Promise.all(
      this.saved.frames.map(async (url, i) => {
        if (!url) return;
        const c = canvas(WIDTH / 2, HEIGHT / 2);
        if (await restore(c, url)) this.frames[i] = c;
      }),
    );
  }

  get marked() {
    return this.hasInk;
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  frame(i: number) {
    return this.frames[i];
  }

  begin(tool: number, point: DrawingPoint) {
    if (this.stroke || (tool === CRAYONS.length && !this.hasInk)) return false;
    this.undoStack.push({ pixels: this.ink.getImageData(0, 0, WIDTH, HEIGHT), ink: this.hasInk });
    if (this.undoStack.length > UNDO_LIMIT) this.undoStack.shift();
    this.stroke = { tool, point, carry: 0 };
    if (tool < CRAYONS.length) this.hasInk = true;
    this.dab(tool, point.x, point.y);
    return true;
  }

  move(point: DrawingPoint) {
    const s = this.stroke;
    if (!s) return;
    const dx = point.x - s.point.x;
    const dy = point.y - s.point.y;
    const distance = Math.hypot(dx, dy);
    const step = s.tool < CRAYONS.length ? 3 : 8;
    let at = step - s.carry;
    for (; at <= distance; at += step)
      this.dab(s.tool, s.point.x + (dx * at) / distance, s.point.y + (dy * at) / distance);
    s.carry = distance - at + step;
    s.point = point;
  }

  end() {
    const s = this.stroke;
    if (!s) return;
    this.stroke = null;
    if (s.carry > 1) this.dab(s.tool, s.point.x, s.point.y);
    if (s.tool === CRAYONS.length) {
      const pixels = this.ink.getImageData(0, 0, WIDTH, HEIGHT).data;
      this.hasInk = false;
      for (let i = 3; i < pixels.length; i += 4)
        if (pixels[i] !== 0) {
          this.hasInk = true;
          break;
        }
    }
    this.changed();
  }

  undo() {
    this.end();
    const last = this.undoStack.pop();
    if (!last) return;
    this.ink.putImageData(last.pixels, 0, 0);
    this.hasInk = last.ink;
    this.changed();
  }

  hang() {
    this.end();
    if (!this.hasInk) return null;
    const slot = this.saved.next;
    const c = this.frames[slot] ?? canvas(WIDTH / 2, HEIGHT / 2);
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(this.canvas, 0, 0, c.width, c.height);
    this.frames[slot] = c;
    this.saved.frames[slot] = c.toDataURL();
    this.saved.next = (slot + 1) % FRAMES;
    this.blank();
    this.flush();
    return slot;
  }

  /** Switch to another save slot's drawings (nothing is written until she draws). */
  async replace(saved: DrawingSave) {
    clearTimeout(this.timer);
    this.saved = saved;
    this.frames.fill(null);
    this.blank();
    this.dirty = false;
    await this.load();
  }

  reset() {
    this.saved = readDrawingSave(null);
    this.frames.fill(null);
    this.blank();
    this.flush();
  }

  flush() {
    clearTimeout(this.timer);
    if (this.dirty) {
      this.saved.draft = this.hasInk ? this.canvas.toDataURL() : null;
      this.dirty = false;
    }
    this.remember(this.saved);
  }

  private changed() {
    this.dirty = true;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.flush(), 450);
  }

  private blank() {
    this.stroke = null;
    this.undoStack.length = 0;
    this.ink.clearRect(0, 0, WIDTH, HEIGHT);
    this.hasInk = false;
    this.dirty = true;
  }

  private dab(tool: number, x: number, y: number) {
    const brush = this.wax[tool];
    const g = this.ink;
    if (brush) g.drawImage(brush, Math.round(x - brush.width / 2), Math.round(y - brush.height / 2));
    else {
      g.globalCompositeOperation = "destination-out";
      g.beginPath();
      g.arc(x, y, ERASER_RADIUS, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = "source-over";
    }
  }
}
