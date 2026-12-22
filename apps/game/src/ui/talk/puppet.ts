import type { Vowel } from "../../engine/voice";
import type { Mood } from "../../game/talk/types";
import { blinks, MOTIONS, type Motion } from "./expressions";
import { BOX, FACE_OF, PAD, type Face, type Portrait } from "./portraits";

/** Room around the portrait's box for a head that jumps and sways. */
const ROOM = 60;
/** Seconds to ease from one mood into the next. */
const SETTLE = 0.3;
const CALM = matchMedia("(prefers-reduced-motion: reduce)");

const HEART = `<svg viewBox="0 0 24 24"><path d="M12 21C3 14.500 1.500 10 2.300 7 3.200 3.600 8.800 2 12 7 15.200 2 20.800 3.600 21.700 7 22.500 10 21 14.500 12 21Z"/></svg>`;
const DASH = `<svg viewBox="0 0 10 24"><path class="edge" d="M5 3V21"/><path d="M5 3V21"/></svg>`;
/** What floats around someone. The numbers place each one in `talk.css`. */
const EXTRAS: Partial<Record<Mood, string>> = {
  love: Array.from({ length: 7 }, (_, i) => `<i class="heart" style="--n:${i}">${HEART}</i>`).join(""),
  wow: Array.from({ length: 5 }, (_, i) => `<i class="dash" style="--n:${i - 2}">${DASH}</i>`).join(""),
};

/**
 * Someone's portrait, alive: the head and the shoulders are two cut-outs, so the head can nod, tilt
 * and jump on its neck the way their mood goes, while the mouth moves to what they say.
 */
export class Puppet {
  readonly el = document.createElement("div");
  private canvas = document.createElement("canvas");
  private g = this.canvas.getContext("2d")!;
  private extras = document.createElement("div");
  private portrait: Portrait | null = null;
  private mood: Mood = "calm";
  /** Which way "toward the bubble" is: 1 for someone on the left. */
  private side = 1;
  private t = 0;
  /** How they are moving now, and how they were when this mood began. */
  private motion: Motion = MOTIONS.calm(0);
  private from: Motion | null = null;
  private blinkIn = 2;
  /** A little spring: the head hops on every syllable. */
  private hop = 0;
  private hopV = 0;

  constructor() {
    this.el.className = "puppet";
    this.canvas.width = this.canvas.height = BOX + ROOM * 2;
    this.canvas.style.cssText = `position:absolute;left:${(-ROOM / BOX) * 100}%;top:${(-ROOM / BOX) * 100}%;width:${(1 + (2 * ROOM) / BOX) * 100}%`;
    this.extras.className = "puppet-extras";
    this.el.append(this.extras, this.canvas);
  }

  /**
   * Be this person in this mood. When they were already speaking (`goesOn`), the same mood just keeps
   * moving, and another one is eased into.
   */
  show(portrait: Portrait, mood: Mood, side: 1 | -1, goesOn = false) {
    const same = goesOn && mood === this.mood;
    if (!same) this.from = goesOn ? this.motion : null;
    this.portrait = portrait;
    this.side = side;
    this.mood = mood;
    this.el.dataset.mood = mood;
    if (!same) this.restart();
  }

  /** Play the mood again from its beginning. */
  restart() {
    this.t = 0;
    // New elements start their CSS animations over.
    this.extras.innerHTML = EXTRAS[this.mood] ?? "";
    this.update(0, null, true);
  }

  /** A syllable. */
  bump() {
    this.hopV += 0.42;
  }

  /** Every frame. `talking`: the line is still going, also between syllables. */
  update(dt: number, vowel: Vowel | null, talking: boolean) {
    const p = this.portrait;
    if (!p) return;
    this.t += dt;
    this.hopV += (-this.hop * 320 - this.hopV * 17) * dt;
    this.hop += this.hopV * dt;
    this.blinkIn -= dt;
    if (this.blinkIn < 0) this.blinkIn = 1.8 + Math.random() * 2.5;

    let face: Face = talking ? "shut" : "rest";
    if (vowel) face = FACE_OF[vowel];
    else if (!talking && this.blinkIn < 0.12 && blinks(this.mood)) face = "blink";
    this.draw(p, p.heads[face]);
  }

  private draw(p: Portrait, head: HTMLCanvasElement) {
    const { g } = this;
    const m = CALM.matches ? MOTIONS.calm(0) : MOTIONS[this.mood](this.t);
    const k = Math.min(1, this.t / SETTLE);
    if (this.from && k < 1)
      for (const x of Object.keys(m) as (keyof Motion)[]) m[x] = this.from[x] + (m[x] - this.from[x]) * k;
    this.motion = m;
    const stretch = m.stretch + this.hop * 0.5;
    const lift = (m.lift + this.hop * 1.4) * BOX;
    const floor = BOX - PAD;
    const [nx, ny] = p.neck;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // The shoulders stay put at the bottom, where the picture is cut off: they stretch and slant.
    const lean = m.lean * this.side;
    const [sx, sy] = [1 - stretch * 0.6, 1 + stretch];
    const body = new DOMMatrix([sx, 0, -lean, sy, BOX / 2 - (sx * BOX) / 2 + lean * floor, floor - sy * floor]);
    // The head goes where the neck goes, and turns on it.
    const at = body.transformPoint(new DOMPoint(nx, ny));
    const turn = new DOMMatrix()
      .translate(at.x, at.y - lift)
      .rotate((m.tilt * this.side * 180) / Math.PI)
      .scale(1 - stretch * 0.25, 1 + stretch * 0.4)
      .translate(-nx, -ny);
    const room = new DOMMatrix().translate(ROOM, ROOM);
    const place = (l: DOMMatrix) => g.setTransform(room.multiply(l));

    // Both white borders go under all the pictures, so they read as one sticker. The shoulders go
    // between the back of the head and its front.
    place(body);
    g.drawImage(p.bodyHalo, 0, 0);
    place(turn);
    g.drawImage(p.headHalo, 0, 0);
    g.drawImage(p.back, PAD, PAD);
    place(body);
    g.drawImage(p.body, PAD, PAD);
    place(turn);
    g.drawImage(head, PAD, PAD);
  }
}
