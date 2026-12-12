import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * The pieces trees are grown from: limbs (tapered tubes along a bent path, so a branch flows out of
 * its parent instead of being a straight cylinder stuck on), puffs (lumpy, flat-bottomed leaf
 * clouds) and small round bits (fruit, buds). Everything goes into a `Mesher` with vertex colors, so
 * a whole tree is one geometry and one material.
 */

export type Rnd = () => number;

const UP = new THREE.Vector3(0, 1, 0);

/** Smooth seeded noise, roughly in [-1.5, 1.5]: a few plane waves in random directions. */
export function waves(rnd: Rnd, n = 7, freq = 1) {
  const k: number[] = [];
  for (let i = 0; i < n; i++) {
    const z = rnd() * 2 - 1;
    const a = rnd() * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    const f = freq * (0.7 + rnd() * 0.6);
    k.push(Math.cos(a) * s * f, Math.sin(a) * s * f, z * f, rnd() * Math.PI * 2);
  }
  const norm = Math.sqrt(2 / n);
  return (x: number, y: number, z: number) => {
    let v = 0;
    for (let j = 0; j < k.length; j += 4) v += Math.sin(k[j] * x + k[j + 1] * y + k[j + 2] * z + k[j + 3]);
    return v * norm;
  };
}

/** Triangles with normals and vertex colors, built up piece by piece into one indexed geometry. */
export class Mesher {
  readonly pos: number[] = [];
  readonly nor: number[] = [];
  readonly col: number[] = [];
  readonly idx: number[] = [];
  /** Per vertex: 1 = moves with the wind, 0 = stays (see `build`). Undefined = from its height. */
  readonly still: boolean[] = [];

  get count() {
    return this.pos.length / 3;
  }

  vert(p: THREE.Vector3, n: THREE.Vector3, c: THREE.Color, still = false) {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.col.push(c.r, c.g, c.b);
    this.still.push(still);
    return this.count - 1;
  }

  tri(a: number, b: number, c: number) {
    this.idx.push(a, b, c);
  }

  /**
   * Drop the triangles whose three corners are all `hidden` (buried inside a leaf puff, where no
   * camera ever sees them), and the vertices only they used.
   */
  cull(hidden: (x: number, y: number, z: number) => boolean) {
    const n = this.count;
    const gone = new Uint8Array(n);
    for (let i = 0; i < n; i++) gone[i] = hidden(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]) ? 1 : 0;
    const keep: number[] = [];
    for (let i = 0; i < this.idx.length; i += 3) {
      const a = this.idx[i];
      const b = this.idx[i + 1];
      const c = this.idx[i + 2];
      if (!(gone[a] && gone[b] && gone[c])) keep.push(a, b, c);
    }
    const remap = new Int32Array(n).fill(-1);
    for (const v of keep) remap[v] = 0;
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (remap[i] < 0) continue;
      remap[i] = k;
      for (let j = 0; j < 3; j++) {
        this.pos[k * 3 + j] = this.pos[i * 3 + j];
        this.nor[k * 3 + j] = this.nor[i * 3 + j];
        this.col[k * 3 + j] = this.col[i * 3 + j];
      }
      this.still[k] = this.still[i];
      k++;
    }
    this.pos.length = this.nor.length = this.col.length = k * 3;
    this.still.length = k;
    this.idx.length = 0;
    for (const v of keep) this.idx.push(remap[v]);
  }

  /**
   * The geometry, with a `sway` attribute: how far each vertex moves in the wind, nothing below
   * `from` and the most at `to` (in between, eased in, so trunk and limbs bend in one piece).
   */
  build(from: number, to: number) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    const sway = new Float32Array(this.count);
    for (let i = 0; i < this.count; i++) {
      if (this.still[i]) continue;
      const t = THREE.MathUtils.clamp((this.pos[i * 3 + 1] - from) / Math.max(0.01, to - from), 0, 1);
      sway[i] = t * t;
    }
    g.setAttribute("sway", new THREE.BufferAttribute(sway, 1));
    g.setIndex(this.idx);
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

/** A branch: points along its middle, and its radius at each. */
export interface Limb {
  pts: THREE.Vector3[];
  r: number[];
}

/**
 * Grow a limb from `from` toward `dir`: `segs` steps of `len / segs`, turning by `bend` (spread over
 * the whole length: (0, 1, 0) curls it up, (0, −1, 0) droops it) and a little at random (`wobble`).
 * The radius goes from `r0` to `r1`.
 */
export function grow(
  rnd: Rnd,
  from: THREE.Vector3,
  dir: THREE.Vector3,
  len: number,
  r0: number,
  r1: number,
  o: { segs?: number; bend?: THREE.Vector3; wobble?: number } = {},
): Limb {
  const segs = o.segs ?? 4;
  const d = dir.clone().normalize();
  const p = from.clone();
  const pts = [p.clone()];
  const r = [r0];
  const step = len / segs;
  for (let i = 1; i <= segs; i++) {
    if (o.bend) d.addScaledVector(o.bend, 1 / segs);
    const w = o.wobble ?? 0;
    if (w) d.add(new THREE.Vector3(rnd() - 0.5, (rnd() - 0.5) * 0.5, rnd() - 0.5).multiplyScalar(w));
    d.normalize();
    p.addScaledVector(d, step);
    pts.push(p.clone());
    r.push(THREE.MathUtils.lerp(r0, r1, i / segs));
  }
  return { pts, r };
}

/** Where along a limb (0 = its base, 1 = its tip): the point, the radius there and the way it runs. */
export function along(l: Limb, t: number) {
  const f = THREE.MathUtils.clamp(t, 0, 1) * (l.pts.length - 1);
  const i = Math.min(Math.floor(f), l.pts.length - 2);
  const k = f - i;
  const p = l.pts[i].clone().lerp(l.pts[i + 1], k);
  const dir = l.pts[i + 1].clone().sub(l.pts[i]).normalize();
  return { p, r: THREE.MathUtils.lerp(l.r[i], l.r[i + 1], k), dir };
}

export const tip = (l: Limb) => l.pts[l.pts.length - 1];

/**
 * A limb that grows out of `parent` at `t`, heading `dir`. Its base starts inside the parent, so
 * the joint has no seam; it starts a bit thinner than the parent there.
 */
export function branch(
  rnd: Rnd,
  parent: Limb,
  t: number,
  dir: THREE.Vector3,
  len: number,
  r1: number,
  o: { segs?: number; bend?: THREE.Vector3; wobble?: number; r0?: number } = {},
): Limb {
  const at = along(parent, t);
  const d = dir.clone().normalize();
  const r0 = Math.min(o.r0 ?? at.r * 0.75, at.r * 0.9);
  const from = at.p.clone().addScaledVector(d, -at.r * 0.5);
  return grow(rnd, from, d, len + at.r * 0.5, r0, r1, o);
}

/** A direction `tilt` radians off vertical, at compass angle `yaw`. */
export function heading(yaw: number, tilt: number) {
  return new THREE.Vector3(Math.sin(tilt) * Math.cos(yaw), Math.cos(tilt), Math.sin(tilt) * Math.sin(yaw));
}

/**
 * A limb as a tube: `sides` vertices around each point, smooth normals, rings kept square to the
 * path (parallel transport) so it doesn't twist. `cap` closes the tip with a little point. `flare`
 * swells the base into root buttresses: `lobes` bumps fading out `height` meters above `base`.
 */
export function tube(
  m: Mesher,
  l: Limb,
  sides: number,
  color: (p: THREE.Vector3, n: THREE.Vector3, t: number) => THREE.Color,
  o: { cap?: boolean; flare?: { lobes: number; amp: number; base: number; height: number; phase: number } } = {},
) {
  const n = l.pts.length;
  const tan: THREE.Vector3[] = [];
  for (let i = 0; i < n; i++) {
    const a = l.pts[Math.max(0, i - 1)];
    const b = l.pts[Math.min(n - 1, i + 1)];
    tan.push(b.clone().sub(a).normalize());
  }
  const N = new THREE.Vector3().crossVectors(tan[0], Math.abs(tan[0].y) < 0.9 ? UP : new THREE.Vector3(1, 0, 0));
  N.normalize();
  const B = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const dir = new THREE.Vector3();
  const p = new THREE.Vector3();
  const rings: number[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      q.setFromUnitVectors(tan[i - 1], tan[i]);
      N.applyQuaternion(q).normalize();
    }
    B.crossVectors(tan[i], N).normalize();
    rings.push(m.count);
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      dir.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      let r = l.r[i];
      const f = o.flare;
      if (f) {
        const h = 1 - (l.pts[i].y - f.base) / f.height;
        if (h > 0) r *= 1 + f.amp * h * h * (0.35 + 0.65 * Math.max(0, Math.cos(f.lobes * a + f.phase)) ** 2);
      }
      p.copy(l.pts[i]).addScaledVector(dir, r);
      m.vert(p, dir, color(p, dir, i / (n - 1)));
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let s = 0; s < sides; s++) {
      const a = rings[i] + s;
      const b = rings[i] + ((s + 1) % sides);
      const c = rings[i + 1] + s;
      const d = rings[i + 1] + ((s + 1) % sides);
      m.tri(a, b, d);
      m.tri(a, d, c);
    }
  if (o.cap) {
    const end = l.pts[n - 1].clone().addScaledVector(tan[n - 1], l.r[n - 1] * 0.8);
    const k = m.vert(end, tan[n - 1], color(end, tan[n - 1], 1));
    const last = rings[n - 1];
    for (let s = 0; s < sides; s++) m.tri(last + s, last + ((s + 1) % sides), k);
  }
}

/** Unit icospheres with shared vertices (three's are unindexed), by detail. */
const icos = new Map<number, THREE.BufferGeometry>();
function unitIco(detail: number) {
  let g = icos.get(detail);
  if (!g) {
    const raw = new THREE.IcosahedronGeometry(1, detail);
    raw.deleteAttribute("normal");
    raw.deleteAttribute("uv");
    g = mergeVertices(raw);
    icos.set(detail, g);
  }
  return g;
}

export interface Puff {
  c: THREE.Vector3;
  /** Radii along x, y, z. */
  r: THREE.Vector3;
  /** How much flatter its underside is than its top (1 = round, 0.5 = half as deep). */
  flat?: number;
  /** Bumps on its surface, as a share of its radius. */
  lump?: number;
  /** How many bumps across it. */
  freq?: number;
  /** Icosphere detail (three's: 3 = 320 triangles, 5 = 720). */
  detail?: number;
  /** Which of the tree's leaf palettes it takes. */
  tone?: number;
  /** Turned about y, radians. */
  yaw?: number;
  /** Rounded lobes swelling out of it (a cauliflower look): how many; `growTree` places them. */
  bulges?: number;
  /** Lobe size multiplier (1 = normal). */
  bulgeA?: number;
  /** Lobes point between these angles off vertical (radians): low for tops, near π/2 for scalloped edges. */
  bulgeTilt?: [number, number];
  /** The lobes: direction (unit), how far out (share of the radius) and how wide (cosine of the half-angle). */
  lobes?: { d: THREE.Vector3; a: number; cos: number }[];
}

/**
 * A puff's surface: a displaced icosphere, lumpy on top and flatter below like a cloud. `noise`
 * makes the lumps; each puff reads it at its own spot so no two look alike.
 */
/** How far a puff's surface reaches along the unit direction (x, y, z) of its own frame, in radii. */
function reach(p: Puff, noise: (x: number, y: number, z: number) => number, x: number, y: number, z: number) {
  const freq = p.freq ?? 2;
  const ox = p.c.x * 1.7 + p.c.y * 0.3;
  const oz = p.c.z * 1.7 - p.c.y * 0.5;
  let k = 1 + (p.lump ?? 0.14) * noise(x * freq + ox, y * freq + p.c.y, z * freq + oz);
  if (p.lobes) {
    // The highest lobe here wins, so lobes meet in creases instead of melting together.
    let b = 0;
    for (const l of p.lobes) {
      const c = x * l.d.x + y * l.d.y + z * l.d.z;
      if (c <= l.cos) continue;
      const f = (c - l.cos) / (1 - l.cos);
      b = Math.max(b, l.a * Math.sqrt(f * (2 - f)));
    }
    k += b;
  }
  return k;
}

/**
 * A puff's surface: a displaced icosphere, lumpy on top and flatter below like a cloud. `noise`
 * makes the lumps; each puff reads it at its own spot so no two look alike.
 */
export function puffShape(p: Puff, noise: (x: number, y: number, z: number) => number) {
  const unit = unitIco(p.detail ?? 3);
  const src = unit.attributes.position;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(src.count * 3);
  const flat = p.flat ?? 0.7;
  const cy = Math.cos(p.yaw ?? 0);
  const sy = Math.sin(p.yaw ?? 0);
  for (let i = 0; i < src.count; i++) {
    const x = src.getX(i);
    const y = src.getY(i);
    const z = src.getZ(i);
    const k = reach(p, noise, x, y, z);
    const lx = x * k * p.r.x;
    const ly = y * k * p.r.y * (y < 0 ? flat : 1);
    const lz = z * k * p.r.z;
    pos[i * 3] = p.c.x + lx * cy - lz * sy;
    pos[i * 3 + 1] = p.c.y + ly;
    pos[i * 3 + 2] = p.c.z + lx * sy + lz * cy;
  }
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setIndex(unit.index);
  g.computeVertexNormals();
  return g;
}

/**
 * True when (x, y, z) lies inside the puff, deeper than `margin` (in radii). A point on the puff's
 * own surface is never inside it, so one test over every puff works for the puffs themselves too.
 */
export function insidePuff(
  p: Puff,
  noise: (x: number, y: number, z: number) => number,
  x: number,
  y: number,
  z: number,
  margin = 0.03,
) {
  const dx = x - p.c.x;
  const dy = y - p.c.y;
  const dz = z - p.c.z;
  const ext = Math.max(p.r.x, p.r.y, p.r.z) * 1.6;
  if (Math.abs(dx) > ext || Math.abs(dy) > ext || Math.abs(dz) > ext) return false;
  const cy = Math.cos(p.yaw ?? 0);
  const sy = Math.sin(p.yaw ?? 0);
  const ux = (dx * cy + dz * sy) / p.r.x;
  const uy = dy / (p.r.y * (dy < 0 ? (p.flat ?? 0.7) : 1));
  const uz = (-dx * sy + dz * cy) / p.r.z;
  const e = Math.hypot(ux, uy, uz);
  if (e < 1e-6) return true;
  return e < reach(p, noise, ux / e, uy / e, uz / e) - margin;
}

/** Append an indexed geometry, colored per vertex by `color`. */
export function add(
  m: Mesher,
  g: THREE.BufferGeometry,
  color: (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color,
  still = false,
) {
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const base = m.count;
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i);
    m.vert(p, n, color(p, n), still);
  }
  const idx = g.index!;
  for (let i = 0; i < idx.count; i += 3) m.tri(base + idx.getX(i), base + idx.getX(i + 1), base + idx.getX(i + 2));
}

const balls = new Map<string, THREE.BufferGeometry>();
/** A small ball (fruit, bud) of radii `r`, at `c`. */
export function ball(c: THREE.Vector3, r: THREE.Vector3, w = 8, h = 6) {
  const key = `${w},${h}`;
  let unit = balls.get(key);
  if (!unit) {
    const raw = new THREE.SphereGeometry(1, w, h);
    raw.deleteAttribute("uv");
    raw.deleteAttribute("normal");
    unit = mergeVertices(raw);
    balls.set(key, unit);
  }
  const g = unit.clone();
  g.scale(r.x, r.y, r.z);
  g.translate(c.x, c.y, c.z);
  g.computeVertexNormals();
  return g;
}

/** A flat four-pointed leaf or petal lying on the ground at (x, z): two triangles, facing up. */
export function flake(m: Mesher, x: number, y: number, z: number, len: number, w: number, yaw: number, c: THREE.Color) {
  const ca = Math.cos(yaw);
  const sa = Math.sin(yaw);
  const n = new THREE.Vector3(0, 1, 0);
  const pt = (u: number, v: number) => new THREE.Vector3(x + u * ca - v * sa, y, z + u * sa + v * ca);
  const a = m.vert(pt(-len / 2, 0), n, c, true);
  const b = m.vert(pt(0, w / 2), n, c, true);
  const d = m.vert(pt(len / 2, 0), n, c, true);
  const e = m.vert(pt(0, -w / 2), n, c, true);
  m.tri(a, d, b);
  m.tri(a, e, d);
}

/** Three colors to shade leaves with: in shadow, lit, and the sunny top. */
export type Palette = readonly [string, string, string];

/**
 * Leaf color for a vertex: darker low down, inside the crown and on undersides, lighter on top and
 * outside; mottled a little so big puffs aren't flat. Toon shading does the sun on top of this.
 */
export function leafShader(
  crown: { center: THREE.Vector3; bottom: number; top: number },
  palettes: readonly Palette[],
  noise: (x: number, y: number, z: number) => number,
  o: { contrast?: number } = {},
) {
  const pal = palettes.map((p) => p.map((c) => new THREE.Color(c)));
  const out = new THREE.Color();
  const toCenter = new THREE.Vector3();
  const k = o.contrast ?? 1;
  return (tone: number, others: readonly Puff[] = []) =>
    (p: THREE.Vector3, n: THREE.Vector3) => {
      const [dark, mid, light] = pal[tone % pal.length];
      // Darker where it tucks into a neighbouring puff, so the creases between puffs read.
      let occ = 0;
      for (const o of others) {
        const e = Math.hypot((p.x - o.c.x) / o.r.x, (p.y - o.c.y) / o.r.y, (p.z - o.c.z) / o.r.z);
        if (e < 1.4) occ += (1.4 - e) * 1.6;
      }
      const h = THREE.MathUtils.clamp((p.y - crown.bottom) / Math.max(0.1, crown.top - crown.bottom), 0, 1);
      toCenter.copy(p).sub(crown.center);
      toCenter.y *= 1.4;
      toCenter.normalize();
      const outside = n.dot(toCenter);
      let v =
        0.52 + k * (0.3 * (h - 0.5) + 0.22 * outside + 0.14 * n.y) + 0.07 * noise(p.x * 3.1, p.y * 3.1, p.z * 3.1);
      v -= 0.3 * Math.min(1, occ);
      v = THREE.MathUtils.clamp(v, 0, 1);
      return v < 0.5 ? out.copy(dark).lerp(mid, v * 2) : out.copy(mid).lerp(light, (v - 0.5) * 2);
    };
}

/** Bark color: darker at the foot, faint streaks along the trunk, `rings` for banded bark (cherry). */
export function barkShader(dark: string, light: string, noise: (x: number, y: number, z: number) => number, rings = 0) {
  const a = new THREE.Color(dark);
  const b = new THREE.Color(light);
  const out = new THREE.Color();
  return (p: THREE.Vector3, n: THREE.Vector3) => {
    let v = 0.45 + 0.15 * Math.min(1, p.y / 1.5) + 0.12 * n.y + 0.12 * noise(p.x * 9, p.y * 1.5, p.z * 9);
    if (rings) v -= 0.18 * Math.max(0, Math.sin(p.y * rings) - 0.75) * 4;
    return out.copy(a).lerp(b, THREE.MathUtils.clamp(v, 0, 1));
  };
}
