import * as THREE from "three";
import { disposeTree } from "../../engine/kit";
import type { Sfx } from "../../engine/audio";
import type { Outfit } from "../../game/family/types";
import { t as tr } from "../../i18n";
import { THEMES } from "../../game/worlds/airport/themes";
import { Compositor, type Shot } from "./fx";
import { Toon } from "./models";
import { Cabin, RINGS, Slalom } from "./scenes";
import { E, seg } from "./ease";
import { type, tape, sparkle, heart, INK } from "./draw";

export interface FlightShowOpts {
  renderer: THREE.WebGLRenderer;
  sfx: Sfx;
  /** The HUD root: the overlay (text, taps) goes here. */
  hudRoot: HTMLElement;
  /** What she is wearing in her window seat. */
  outfit?: Outfit;
  /** The airport she leaves from: her plane wears its colours. */
  airport: string;
  /** Icons of the city she leaves and the one she flies to, for the progress bar. */
  from: string;
  to: string;
  /** The destination's name, shown big at the end. */
  name: string;
}

/** Part one ends and the picture shrinks into her window. */
const SWITCH = 4.3;
/** Where the cabin's timeline starts at the switch (it skips her first reach). */
const CABIN0 = 0.6;
/** The cabin's timeline runs to 6 s; the show ends with it. */
const END = SWITCH + (6 - CABIN0);
/** The last moment dissolves away to the arrival gate behind it. */
const FADE = 0.45;
/** A tap jumps to here: she points, and the camera pushes out through the window. */
const HURRY = SWITCH + (3.0 - CABIN0);

/**
 * The flight, played over the game while the next airport loads. Part one, a chase camera: her
 * plane weaves through cloud pillars and gold rings (+1 each), a barrel roll through the big ring.
 * Then the picture shrinks into an oval: it's her window, and the camera pulls back into the cabin
 * to find her looking out. The clouds dissolve into the sunset outside, she turns and points, the
 * camera pushes back out through the window and down to the destination, and it all dissolves
 * into the arrival gate.
 *
 * Like the passport, it's drawn with the game's renderer after the game's frame (`update` +
 * `render` every frame), with its own scenes. It holds on its first frame until `start()` (the
 * next level builds meanwhile). A tap skips to the push out of the window; another one ends it.
 * `dispose` frees everything it made.
 */
export class FlightShow {
  readonly done: Promise<void>;
  private resolveDone!: () => void;
  private time = 0;
  private running = false;
  private finished = false;
  private toon = new Toon();
  private comp: Compositor;
  private slalom: Slalom;
  private cabin: Cabin;
  private overlay: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;

  constructor(private o: FlightShowOpts) {
    this.done = new Promise((r) => (this.resolveDone = r));
    this.comp = new Compositor(o.renderer);
    const themes: Partial<Record<string, (typeof THEMES)["kix"]>> = THEMES;
    const livery = (themes[o.airport] ?? THEMES.kix).liveries[0];
    this.slalom = new Slalom(this.toon, livery);
    this.cabin = new Cabin(this.toon, o.outfit, livery);
    this.overlay = document.createElement("canvas");
    this.overlay.className = "flight-overlay";
    this.g = this.overlay.getContext("2d")!;
    o.hudRoot.append(this.overlay);
    // The HUD would show through the overlay; it comes back with the game.
    o.hudRoot.classList.add("flying");
    this.overlay.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!this.running) return;
      this.time = this.time < HURRY - 0.1 ? HURRY : Math.max(this.time, END - FADE);
    });
  }

  /** True while it covers the whole screen (the game needn't draw underneath). */
  get covers() {
    return !this.finished && this.time < END - FADE;
  }

  /** Starts the clock (call once the next level is ready). */
  start() {
    if (this.running) return;
    this.running = true;
    this.o.sfx.jet(0.5, END);
  }

  update(dt: number) {
    if (!this.running || this.finished) return;
    const prev = this.time;
    this.time = Math.min(END, this.time + dt);
    const now = this.time;
    const crossed = (at: number) => prev < at && now >= at;
    RINGS.forEach((rt, i) => crossed(rt) && this.o.sfx.twinkle(i));
    if (crossed(RINGS[RINGS.length - 1] + 0.05)) this.o.sfx.pop();
    if (crossed(SWITCH)) this.o.sfx.tone(660, 0.3, { type: "triangle", vol: 0.06, slideTo: 990 });
    if (crossed(HURRY + 0.6)) this.o.sfx.whoosh();
    if (now >= END) {
      this.finished = true;
      this.resolveDone();
    }
  }

  render() {
    if (this.finished) return;
    const r = this.o.renderer;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const aspect = size.x / Math.max(1, size.y);
    const t = this.time;
    const out = seg(t, END - FADE, END);
    const shots: Shot[] = [];
    if (t < SWITCH) shots.push(this.slalom.frame(t, aspect));
    else {
      const cabin = this.cabin.frame(CABIN0 + (t - SWITCH), aspect);
      this.cabin.pullBack(E.inOut(seg(t, SWITCH, SWITCH + 1.3)));
      shots.push(cabin);
      const fade = seg(t, SWITCH + 0.9, SWITCH + 1.6);
      if (fade < 1) {
        // Part one keeps flying inside her window, then dissolves into the real sky.
        const inner = this.slalom.frame(Math.min(4.95, t), aspect);
        shots.push({ ...inner, oval: this.cabin.windowOval(), fade, impact: 0, flash: 0 });
      }
    }
    for (const s of shots) s.fade = Math.max(s.fade ?? 0, out);
    this.comp.draw(shots, t);
    this.drawOverlay(t, out);
  }

  private drawOverlay(t: number, out: number) {
    const c = this.overlay;
    const dpr = Math.min(window.devicePixelRatio, 2);
    const w = Math.round(c.clientWidth * dpr);
    const h = Math.round(c.clientHeight * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    if (out >= 1) return;
    // 720 units tall, as wide as the screen.
    const k = h / 720;
    const W = w / k;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalAlpha = 1 - out;
    if (t < SWITCH) this.slalomOverlay(g, t, W);
    else this.cabinOverlay(g, CABIN0 + (t - SWITCH), W);
  }

  private slalomOverlay(g: CanvasRenderingContext2D, t: number, W: number) {
    const { from, to } = this.o;
    // Progress: from one city's icon to the other's.
    const half = Math.min(340, W / 2 - 120);
    const x0 = W / 2 - half;
    const x1 = W / 2 + half;
    const p = seg(t, 0, 5);
    g.fillStyle = INK;
    g.fillRect(x0, 40, x1 - x0, 18);
    g.fillStyle = "#ffffff";
    g.fillRect(x0 + 4, 44, x1 - x0 - 8, 10);
    g.fillStyle = "#ff4fa0";
    g.fillRect(x0 + 4, 44, (x1 - x0 - 8) * p, 10);
    g.font = `48px system-ui`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(from, x0 - 50, 50);
    g.fillText(to, x1 + 50, 50);
    type(g, "✈", x0 + (x1 - x0) * p, 50, 40, "#ffffff", { skew: 0, align: "center" });
    let score = 0;
    RINGS.forEach((rt, i) => {
      if (t < rt) return;
      score++;
      const k = seg(t, rt, rt + 0.6);
      if (k >= 1) return;
      type(g, "+1", W / 2 + (i % 2 ? 160 : -160), 300 - k * 120, 90, "#ffd23f", {
        align: "center",
        scale: E.back(seg(t, rt, rt + 0.15)),
        alpha: 1 - k * k,
      });
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2;
        sparkle(
          g,
          W / 2 + Math.cos(a) * 260 * E.out(k),
          380 + Math.sin(a) * 160 * E.out(k),
          24 * (1 - k),
          "#ffffff",
          t * 4,
        );
      }
    });
    type(g, `★ ${score}`, 50, 660, 60, "#ffd23f");
    const yay = RINGS[RINGS.length - 1] + 0.05;
    if (t > yay)
      type(g, tr("flight.yay"), W / 2, 330, 190, "#ff4fa0", {
        align: "center",
        angle: -0.08,
        scale: E.elastic(seg(t, yay, yay + 0.55)),
      });
  }

  private cabinOverlay(g: CanvasRenderingContext2D, t: number, W: number) {
    if (t >= 2.25 && t < 3.0)
      type(g, tr("flight.look"), W - 90, 200, 100, "#ffffff", {
        align: "right",
        angle: -0.1,
        scale: E.back(seg(t, 2.25, 2.45)),
      });
    if (t > 4.4) {
      const k = seg(t, 4.4, 4.8);
      type(g, this.o.name, W / 2, 600, 120, "#ffd23f", { align: "center", angle: -0.04, scale: E.elastic(k) });
      tape(g, W, `${this.o.to}  ${this.o.name}  ✈  `, 60, 0.03, t * 220, "#ff4fa0", "#ffffff", 30);
      for (let i = 0; i < 7; i++)
        heart(g, ((i + 0.5) * W) / 7, 720 - (((t - 4.4) * 160 + i * 47) % 720), 1.3, i % 2 ? "#ff4f8b" : "#ffffff");
    }
  }

  dispose() {
    this.overlay.remove();
    this.o.hudRoot.classList.remove("flying");
    disposeTree(this.slalom.scene);
    disposeTree(this.cabin.scene);
    this.toon.dispose();
    this.comp.dispose();
  }
}
