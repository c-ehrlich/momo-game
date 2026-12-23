import * as THREE from "three";
import type { GameCtx } from "../../../context";

/**
 * Fireworks over the hill: one `THREE.Points` with a ring buffer of sparks, moved entirely in the
 * vertex shader (each spark knows where and when it started), so a sky full of them is one draw
 * call and nothing is computed per frame. They only add light, write no depth (no ink outlines) and
 * leave the alpha alone (the style's foliage mark).
 */

export type FireworkKind = "peony" | "ring" | "heart" | "willow" | "cat" | "flower";
export const KINDS: readonly FireworkKind[] = ["peony", "ring", "heart", "willow", "cat", "flower"];

const MAX = 12000;
/** A spark's tail: later, dimmer copies of it on the same path (seconds behind, how bright). */
const TRAIL = [
  [0, 1],
  [0.045, 0.5],
  [0.09, 0.28],
  [0.14, 0.14],
] as const;
/** Seconds a rocket takes to its burst. */
const RISE = 1.35;
const PALETTES = [
  ["#ff5f7e", "#ffd34d"],
  ["#5fc8ff", "#ffffff"],
  ["#8cff9e", "#fff2a0"],
  ["#c98bff", "#ff9fd0"],
  ["#ffa24d", "#fff2c0"],
] as const;

export interface Launch {
  /** Where it bursts. */
  at: THREE.Vector3;
  /** Bigger and brighter (1 = about 20 m across). */
  size?: number;
  /** Which way a picture (heart, cat, ring) faces, as a yaw. */
  face?: number;
  colors?: readonly [string, string];
}

export class Fireworks {
  readonly points: THREE.Points;
  private next = 0;
  private time = 0;
  private pending: { at: number; fn: () => void }[] = [];
  private lo = Infinity;
  private hi = -1;
  private a: Record<"from" | "vel" | "tint" | "life", THREE.BufferAttribute>;
  private uniforms = { uTime: { value: 0 }, uPx: { value: 400 } };
  private color = new THREE.Color();

  constructor(private ctx: GameCtx) {
    const g = new THREE.BufferGeometry();
    const attr = (n: number) => new THREE.BufferAttribute(new Float32Array(MAX * n), n);
    // life: birth, how long, size in meters, how it moves (0 spark, 1 slow willow, 2 rocket).
    this.a = { from: attr(3), vel: attr(3), tint: attr(3), life: attr(4) };
    g.setAttribute("position", this.a.from);
    for (const k of ["vel", "tint", "life"] as const) g.setAttribute(k, this.a[k]);
    const size = new THREE.Vector2();
    const m = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      vertexShader: /* glsl */ `
        attribute vec3 vel; attribute vec3 tint; attribute vec4 life;
        uniform float uTime, uPx;
        varying vec3 vTint;
        void main() {
          float age = uTime - life.x;
          float k = age / max(life.y, 0.001);
          if (age < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vTint = vec3(0.0); return; }
          vec3 p = position;
          float glow;
          float size = life.z;
          if (life.w > 1.5) {
            // Up, slowing down toward the top.
            float e = 1.0 - (1.0 - k) * (1.0 - k);
            p += vel * e;
            p.x += sin(age * 9.0 + life.x * 7.0) * 0.12;
            glow = 1.0 - k * 0.5;
          } else {
            // Flung out, held back by the air, then sinking.
            float drag = mix(2.1, 1.35, life.w);
            p += vel * (1.0 - exp(-drag * age)) / drag;
            p.y -= mix(0.9, 1.7, life.w) * age * age * 0.5;
            float tail = 1.0 - smoothstep(mix(0.45, 0.3, life.w), 1.0, k);
            float twinkle = 0.72 + 0.28 * sin(age * 21.0 + life.x * 91.0 + position.x + vel.x * 13.0);
            glow = tail * mix(1.0, twinkle, smoothstep(0.35, 0.7, k));
            glow *= 1.0 + 1.6 * exp(-age * 9.0);
            size *= 0.55 + 0.45 * tail;
          }
          vTint = tint * glow;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * uPx * projectionMatrix[1][1] / -mv.z, 1.0, 220.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vTint;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = 1.0 - smoothstep(0.0, 0.42, d);
          float halo = pow(max(0.0, 1.0 - d), 2.0) * 0.55;
          gl_FragColor = vec4(vTint * (core + halo), 0.0);
        }`,
    });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    this.points.userData.dynamic = true;
    this.points.visible = false;
    this.points.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      this.uniforms.uPx.value = (rt ? rt.height : r.getDrawingBufferSize(size).y) / 2;
    };
    ctx.scene.add(this.points);
    ctx.updaters.push((dt) => this.update(dt));
  }

  private update(dt: number) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    for (let i = this.pending.length - 1; i >= 0; i--)
      if (this.pending[i].at <= this.time) this.pending.splice(i, 1)[0].fn();
    if (this.hi < 0) return;
    for (const x of Object.values(this.a)) {
      x.clearUpdateRanges();
      x.addUpdateRange(this.lo * x.itemSize, (this.hi - this.lo + 1) * x.itemSize);
      x.needsUpdate = true;
    }
    this.lo = Infinity;
    this.hi = -1;
  }

  private later(seconds: number, fn: () => void) {
    this.pending.push({ at: this.time + seconds, fn });
  }

  private spark(
    p: THREE.Vector3,
    vx: number,
    vy: number,
    vz: number,
    c: THREE.Color,
    bright: number,
    life: number,
    size: number,
    mode: 0 | 1 | 2,
    wait = 0,
  ) {
    const i = this.next;
    this.next = (i + 1) % MAX;
    this.a.from.setXYZ(i, p.x, p.y, p.z);
    this.a.vel.setXYZ(i, vx, vy, vz);
    this.a.tint.setXYZ(i, c.r * bright, c.g * bright, c.b * bright);
    this.a.life.setXYZW(i, this.time + wait, life, size, mode);
    this.lo = Math.min(this.lo, i);
    this.hi = Math.max(this.hi, i);
    this.points.visible = true;
  }

  /** A burst's spark, with its tail. */
  private streak(...[p, vx, vy, vz, c, bright, life, size, mode]: Parameters<Fireworks["spark"]>) {
    for (const [wait, k] of TRAIL) this.spark(p, vx, vy, vz, c, bright * k, life, size * (0.7 + 0.3 * k), mode, wait);
  }

  /** How loud something out there is to her (it's always across the water). */
  private vol(at: THREE.Vector3) {
    return THREE.MathUtils.clamp(1.25 - at.distanceTo(this.ctx.playerPos) / 130, 0.15, 1);
  }

  /** One rocket goes up and bursts. Resolves at the burst. */
  launch(kind: FireworkKind, o: Launch) {
    const { at } = o;
    const from = new THREE.Vector3(at.x + (Math.random() - 0.5) * 3, 1, at.z);
    const c = this.color.set("#ffdf9a");
    for (let i = 0; i < 14; i++)
      this.spark(from, at.x - from.x, at.y - from.y, 0, c, 1.3 * (1 - i / 15), RISE, 0.75 - i * 0.03, 2, i * 0.028);
    const v = this.vol(at);
    this.ctx.sfx.tone(420, RISE, { vol: 0.018 * v, slideTo: 1250, attack: 0.25 });
    return new Promise<void>((done) =>
      this.later(RISE, () => {
        this.burst(kind, o);
        done();
      }),
    );
  }

  private boom(at: THREE.Vector3, size: number, crackle: boolean) {
    const { sfx } = this.ctx;
    const v = this.vol(at) * Math.min(1.3, 0.7 + size * 0.3);
    // Soft and round: a big drum far away, never a bang.
    sfx.noise(0.7, { vol: 0.17 * v, freq: 190, slideTo: 70, filter: "lowpass", attack: 0.012 });
    sfx.tone(92, 0.5, { vol: 0.16 * v, slideTo: 42, attack: 0.01 });
    sfx.noise(0.5, { vol: 0.02 * v, freq: 2600, slideTo: 1200, q: 0.5, delay: 0.1, attack: 0.05 });
    if (!crackle) return;
    for (let i = 0; i < 16; i++)
      sfx.noise(0.025, { vol: 0.028 * v * Math.random(), freq: 3800, q: 3, delay: 0.5 + Math.random() * 0.9 });
  }

  private burst(kind: FireworkKind, o: Launch) {
    const { at } = o;
    const s = o.size ?? 1;
    const pal = o.colors ?? PALETTES[Math.floor(Math.random() * PALETTES.length)];
    const [a, b] = [new THREE.Color(pal[0]), new THREE.Color(pal[1])];
    // A soft flash that lights the smoke.
    this.spark(at, 0, 0, 0, a, 0.5, 0.6, 30 * s, 0);
    this.boom(at, s, kind === "willow");
    const face = o.face ?? Math.PI;
    /** A spark of a picture drawn facing her: `x` to her right, `y` up. */
    const flat = (x: number, y: number, c: THREE.Color, speed: number, size = 0.85, life = 2.2) => {
      const j = () => (Math.random() - 0.5) * 0.25;
      const rx = x * Math.cos(face);
      const rz = -x * Math.sin(face);
      this.streak(at, (rx + j() * 0.02) * speed, y * speed + j(), rz * speed + j(), c, 2.4, life, size * 1.25, 0);
    };
    const ball = (n: number, speed: number, c: THREE.Color, life: number, size: number, mode: 0 | 1, even = 0.12) => {
      for (let i = 0; i < n; i++) {
        // Spread evenly over a ball, with a bit of wobble.
        const y = 1 - (2 * (i + 0.5)) / n;
        const r = Math.sqrt(1 - y * y);
        const t = i * 2.39996;
        const k = speed * (1 - even + Math.random() * even * 2);
        this.streak(
          at,
          Math.cos(t) * r * k,
          y * k,
          Math.sin(t) * r * k,
          c,
          2.4,
          life * (0.85 + Math.random() * 0.3),
          size * 1.25,
          mode,
        );
      }
    };
    switch (kind) {
      case "peony":
        ball(Math.round(150 * s), 21 * s, a, 2.2, 0.85, 0);
        ball(50, 11 * s, b, 1.9, 0.8, 0);
        break;
      case "flower":
        ball(110, 22 * s, a, 2.1, 0.85, 0, 0.05);
        // A second, smaller one opens inside the first.
        this.later(0.32, () => {
          ball(90, 13 * s, b, 2, 0.8, 0, 0.05);
          this.ctx.sfx.noise(0.4, { vol: 0.07 * this.vol(at), freq: 240, slideTo: 90, filter: "lowpass" });
        });
        break;
      case "ring":
        for (let i = 0; i < 64; i++) {
          const t = (i / 64) * Math.PI * 2;
          flat(Math.cos(t), Math.sin(t), a, 20 * s);
        }
        ball(46, 9 * s, b, 1.9, 0.8, 0);
        break;
      case "willow": {
        const gold = o.colors ? a : new THREE.Color("#ffc65c");
        ball(150, 15 * s, gold, 4, 0.75, 1, 0.3);
        ball(40, 6 * s, new THREE.Color("#fff0c0"), 2.6, 0.7, 1, 0.3);
        break;
      }
      case "heart": {
        const pink = o.colors ? a : new THREE.Color("#ff5f8f");
        for (let i = 0; i < 90; i++) {
          const t = (i / 90) * Math.PI * 2;
          const x = Math.sin(t) ** 3;
          const y = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
          flat(x, y + 0.1, pink, 18 * s, 0.95, 2.6);
          if (i % 3 === 0) flat(x * 0.55, y * 0.55 + 0.05, b, 18 * s, 0.75, 2.2);
        }
        break;
      }
      case "cat": {
        const fur = o.colors ? a : new THREE.Color("#ffd34d");
        const speed = 17 * s;
        const dots = (n: number, f: (k: number) => [number, number], c = fur, size = 0.9) => {
          for (let i = 0; i < n; i++) flat(...f(i / (n - 1)), c, speed, size, 2.8);
        };
        // A round face with two ears, eyes, a nose, a smile and whiskers.
        dots(56, (k) => {
          const t = k * Math.PI * 2;
          return [Math.cos(t), Math.sin(t) * 0.86];
        });
        for (const e of [-1, 1]) {
          dots(8, (k) => [e * (0.92 - 0.1 * k), 0.42 + 0.78 * k]);
          dots(8, (k) => [e * (0.82 - 0.5 * k), 1.2 - 0.4 * k]);
          dots(6, (k) => [e * 0.38 + Math.cos(k * 6.28) * 0.09, 0.18 + Math.sin(k * 6.28) * 0.13], b, 1);
          dots(5, (k) => [e * (0.02 + k * 0.24), -0.24 - Math.sin(k * Math.PI) * 0.14], b, 0.8);
          for (const y of [-0.12, -0.3]) dots(5, (k) => [e * (0.62 + k * 0.62), y + k * y * 0.3], b, 0.7);
        }
        flat(0, -0.12, new THREE.Color("#ff7aa8"), speed, 1.6, 2.8);
        break;
      }
    }
  }
}
