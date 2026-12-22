import * as THREE from "three";
import { mergeChildren } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import type { UseHandlers } from "../../items";
import type { Sfx } from "../../../engine/audio";

/** Small helpers shared by the rooms of her house. */

// Home-only A/B test. Leave other worlds and the normal build on the existing path.
const params = new URLSearchParams(globalThis.location?.search);
const packing = params.get("packing");
export const packScenery = packing === "1" || packing === "static";
export const packProps = packing === "1" || packing === "props";
export const packClock = params.get("clock") === "packed";

/** Only direct rigid children. Child pivots survive. Pass any independently animated meshes after the group. */
export function packProp(parent: THREE.Object3D, ...keep: THREE.Object3D[]) {
  if (packProps) mergeChildren(parent, new Set(keep), true);
}

/** Nothing special for any item: pressing just does the thing. */
export const PLAIN: UseHandlers = { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null };

/** Something to press: the action button shows `icon` and `label` within `radius` of `at`. */
export function press(
  ctx: GameCtx,
  at: THREE.Vector3,
  icon: string,
  label: string,
  act: () => void,
  o: { radius?: number; enabled?: () => boolean; onUse?: UseHandlers } = {},
) {
  ctx.interactables.push({
    pos: () => at,
    radius: o.radius ?? 0.8,
    icon,
    label,
    enabled: o.enabled ?? (() => true),
    act,
    onUse: o.onUse ?? PLAIN,
  });
}

/**
 * A damped spring for boings and wobbles: `kick()` it and read `x` (it settles back to 0).
 * Registers its own updater.
 */
export class Spring {
  x = 0;
  v = 0;
  constructor(
    ctx: GameCtx,
    private stiff = 160,
    private damping = 7,
  ) {
    ctx.updaters.push((dt) => {
      this.v += (-this.x * this.stiff - this.v * this.damping) * dt;
      this.x += this.v * dt;
    });
  }
  kick(v: number) {
    this.v += v;
  }
}

/** A puff of steam rising from `at`. `size` below 1: smaller puffs that don't rise as far. */
export function steam(ctx: GameCtx, at: THREE.Vector3, n = 1, spread = 0.06, size = 1) {
  for (let i = 0; i < n; i++) {
    ctx.fx.dust.spawn(
      new THREE.Vector3(at.x + (Math.random() - 0.5) * spread, at.y, at.z + (Math.random() - 0.5) * spread),
      new THREE.Vector3((Math.random() - 0.5) * 0.12, 0.35 + Math.random() * 0.25, (Math.random() - 0.5) * 0.12),
      {
        life: (1.2 + Math.random() * 0.6) * Math.sqrt(size),
        size: (0.05 + Math.random() * 0.05) * size,
        drag: 0.8,
        color: "#ffffff",
      },
    );
  }
}

/** Notes of a little tune: [semitones above A4, start in beats, length in beats]. */
export type Tune = [number, number, number][];

/** Play a tune on the synth. `beat` = seconds per beat. */
export function play(
  sfx: Sfx,
  tune: Tune,
  o: { beat?: number; type?: OscillatorType; vol?: number; octave?: number } = {},
) {
  const beat = o.beat ?? 0.18;
  for (const [n, at, len] of tune) {
    const f = 440 * 2 ** ((n + 12 * (o.octave ?? 0)) / 12);
    sfx.tone(f, len * beat + 0.15, { type: o.type ?? "triangle", vol: o.vol ?? 0.08, delay: at * beat });
  }
}

/** A canvas texture (sRGB). `draw` gets the 2D context and the size. */
export function canvasTexture(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat = false,
) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Flat plane on the floor (facing up) whose UVs are in tiles of `tw`×`td` meters, for repeating textures. */
export function floorPlane(w: number, d: number, tw: number, td = tw) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / tw, (uv.getY(i) * d) / td);
  return g;
}

/** A floating glyph (Zzz, ♪) drawn on a transparent sprite. */
export function glyphSprite(text: string, color: string, size = 0.22) {
  const tex = canvasTexture(128, 128, (g, w, h) => {
    g.font = `900 ${Math.floor(h * 0.75)}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 12;
    g.strokeStyle = "#ffffff";
    g.strokeText(text, w / 2, h / 2 + 6);
    g.fillStyle = color;
    g.fillText(text, w / 2, h / 2 + 6);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.setScalar(size);
  s.userData.dynamic = true;
  return s;
}

/**
 * Glyphs that drift up from a point while `on()` says so (Zzz over the futon, ♪ over the music),
 * a few at a time, wobbling and fading.
 */
export function glyphStream(
  ctx: GameCtx,
  from: () => THREE.Vector3,
  on: () => boolean,
  glyphs: { text: string; color: string }[],
  rate = 1.3,
) {
  const pool = Array.from({ length: 5 }, (_, i) => {
    const g = glyphs[i % glyphs.length];
    const s = glyphSprite(g.text, g.color);
    s.visible = false;
    ctx.scene.add(s);
    return { s, age: 99, x: 0, y: 0, z: 0, seed: i * 1.7 };
  });
  let next = 0;
  let timer = 0;
  ctx.updaters.push((dt, t) => {
    timer -= dt;
    if (on() && timer <= 0) {
      timer = 1 / rate;
      const p = pool[next];
      next = (next + 1) % pool.length;
      const o = from();
      p.age = 0;
      p.x = o.x;
      p.y = o.y;
      p.z = o.z;
    }
    for (const p of pool) {
      p.age += dt;
      const life = 2.2;
      p.s.visible = p.age < life;
      if (!p.s.visible) continue;
      p.s.position.set(p.x + Math.sin(t * 2 + p.seed) * 0.12, p.y + p.age * 0.35, p.z);
      const k = p.age / life;
      (p.s.material as THREE.SpriteMaterial).opacity = Math.min(1, p.age * 4) * (1 - k);
      p.s.scale.setScalar(0.12 + 0.14 * Math.min(1, p.age * 2));
    }
  });
}

/** Rising soap bubbles (or any pastel bits) from `at`. */
export function bubbles(ctx: GameCtx, at: THREE.Vector3, n: number) {
  const cols = ["#ffffff", "#d9f3ff", "#ffe3f3", "#e8ffe6", "#fff6d1"];
  for (let i = 0; i < n; i++) {
    ctx.fx.sparkle.spawn(
      new THREE.Vector3(at.x + (Math.random() - 0.5) * 0.2, at.y, at.z + (Math.random() - 0.5) * 0.2),
      new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.5),
      {
        life: 1.6 + Math.random(),
        size: 0.03 + Math.random() * 0.04,
        drag: 1.2,
        grav: -0.15,
        color: cols[i % cols.length],
      },
    );
  }
}

const queues = new WeakMap<GameCtx, { left: number; fn: () => void }[]>();

/**
 * Run `fn` after `seconds` of game time. Uses the world's updaters instead of `setTimeout`, so
 * nothing fires after she has left the level.
 */
export function later(ctx: GameCtx, seconds: number, fn: () => void) {
  let q = queues.get(ctx);
  if (!q) {
    const list: { left: number; fn: () => void }[] = [];
    queues.set(ctx, list);
    ctx.updaters.push((dt) => {
      for (let i = list.length - 1; i >= 0; i--) {
        const e = list[i];
        e.left -= dt;
        if (e.left <= 0) {
          list.splice(i, 1);
          e.fn();
        }
      }
    });
    q = list;
  }
  q.push({ left: seconds, fn });
}
