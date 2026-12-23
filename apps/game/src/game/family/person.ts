import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { geo, mat, part, group, mergeChildren, seeded } from "../../engine/kit";
import type { Avatar } from "../avatar";
import { openMouth } from "../mouth";
import { creaseRows, Skirt } from "../skirt";
import type { Outfit, PersonLook } from "./types";

/**
 * Builds a grown-up from a `PersonLook` and an `Outfit`, with the same joints as Momo's avatar so
 * the player controller can walk them around. Faces are geometry like the rest of the game: the
 * head is an ellipsoid (plus a jaw ellipsoid for a longer chin), and features are flattened shapes
 * laid on its surface with `HeadFrame.at(u, v)`. Hair and stubble are soft-edged shells of the
 * head, plus tufts and a curtain for longer cuts. Limbs are single tapered lathes with sleeves and
 * trouser legs lathed over them.
 *
 * Every size is made from unit primitives scaled per part, so endless variations don't fill the
 * geometry cache.
 */

const Z = new THREE.Vector3(0, 0, 1);
const qz = (a: number) => new THREE.Quaternion().setFromAxisAngle(Z, a);
const ball = () => geo.sphere(1, 20, 14);
/** For small parts (features, tufts, beads): fewer triangles. */
const pebble = () => geo.sphere(1, 12, 9);
const smooth = (a: number, b: number, x: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const hex = (c: THREE.Color) => `#${c.getHexString()}`;
const shade = (h: string, k: number) => hex(new THREE.Color(h).multiplyScalar(k));
const mix = (a: string, b: string, t: number) => hex(new THREE.Color(a).lerp(new THREE.Color(b), t));
/** Round sizes that go into cached geometry (capsules, tori), so the cache stays small. */
const q = (v: number, step = 0.005) => Math.max(step, Math.round(v / step) * step);

/** Mouth opening: the lower half of a sphere, flattened into a "D". */
let halfDown: THREE.SphereGeometry | null = null;
const halfDownGeo = () => (halfDown ??= new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2));

type Frame = { p: THREE.Vector3; q: THREE.Quaternion; n: THREE.Vector3 };

function ell(
  parent: THREE.Object3D,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  o: { rx?: number; ry?: number; rz?: number; shadow?: boolean } = {},
) {
  return part(parent, ball(), m, x, y, z, { ...o, sx, sy, sz });
}

/** A part placed in a surface frame: local x/y run along the surface, z points out of it. */
function put(
  parent: THREE.Object3D,
  f: Frame,
  m: THREE.Material,
  lx: number,
  ly: number,
  lz: number,
  sx: number,
  sy: number,
  sz: number,
  rz = 0,
  g: THREE.BufferGeometry = pebble(),
) {
  const mesh = part(parent, g, m, 0, 0, 0, { sx, sy, sz, shadow: false });
  mesh.position.set(lx, ly, lz).applyQuaternion(f.q).add(f.p);
  mesh.quaternion.copy(f.q).multiply(qz(rz));
  return mesh;
}

/** The head's shape, for placing things on the face. */
class HeadFrame {
  /** Jaw ellipsoid center (in head-group space) and radii. */
  readonly jc: THREE.Vector3;
  readonly jr: THREE.Vector3;

  constructor(
    readonly c: THREE.Vector3,
    readonly r: THREE.Vector3,
    jaw: number,
  ) {
    this.jc = c.clone().setY(c.y - jaw * 0.28 * r.y);
    this.jr = new THREE.Vector3(r.x * 0.8, r.y * 0.8, r.z * 0.9);
  }

  /** Lowest point of the chin, relative to the head center. */
  get chin() {
    return Math.min(-this.r.y, this.jc.y - this.c.y - this.jr.y);
  }

  /** Normalized head coordinates of a point (1 = on the main ellipsoid's surface along that axis). */
  norm(p: THREE.Vector3) {
    return new THREE.Vector3((p.x - this.c.x) / this.r.x, (p.y - this.c.y) / this.r.y, (p.z - this.c.z) / this.r.z);
  }

  /**
   * A frame on the front of the face at (u, v) head radii from the center, pushed `out` meters
   * along the surface normal and rolled by `roll` radians.
   */
  at(u: number, v: number, out = 0, roll = 0): Frame {
    const x = u * this.r.x;
    const y = v * this.r.y;
    const front = (cy: number, r: THREE.Vector3) => {
      const t = 1 - (x / r.x) ** 2 - ((y - cy) / r.y) ** 2;
      return t > 0 ? r.z * Math.sqrt(t) : 0;
    };
    const jy = this.jc.y - this.c.y;
    const zm = front(0, this.r);
    const zj = front(jy, this.jr);
    const n =
      zj > zm
        ? new THREE.Vector3(x / this.jr.x ** 2, (y - jy) / this.jr.y ** 2, zj / this.jr.z ** 2)
        : new THREE.Vector3(x / this.r.x ** 2, y / this.r.y ** 2, zm / this.r.z ** 2);
    n.normalize();
    const p = new THREE.Vector3(x, y, Math.max(zm, zj)).add(this.c).addScaledVector(n, out);
    const quat = new THREE.Quaternion().setFromUnitVectors(Z, n).multiply(qz(roll));
    return { p, q: quat, n };
  }
}

/**
 * A shell around an ellipsoid with soft edges, for hair caps and stubble. `mask` (0..1, tested at
 * each vertex in head-group space) sets where the shell sits: at 1 it's `outer` times the radii, at
 * 0 it sinks to `inner` (under the skin). Edges are where it dips below the skin, so they follow
 * the mask smoothly instead of stair-stepping along triangles.
 */
function softShell(
  center: THREE.Vector3,
  radii: THREE.Vector3,
  mask: (p: THREE.Vector3) => number,
  inner: number,
  outer: number,
  w = 56,
  h = 36,
) {
  const sphere = new THREE.SphereGeometry(1, w, h);
  sphere.deleteAttribute("uv");
  sphere.deleteAttribute("normal");
  // Weld the seam and poles so normals are smooth across them.
  const g = mergeVertices(sphere);
  sphere.dispose();
  const pos = g.attributes.position;
  const m = new Float32Array(pos.count);
  const v = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    p.copy(v).multiply(radii).add(center);
    m[i] = THREE.MathUtils.clamp(mask(p), 0, 1);
    const k = inner + (outer - inner) * m[i];
    pos.setXYZ(i, center.x + v.x * radii.x * k, center.y + v.y * radii.y * k, center.z + v.z * radii.z * k);
  }
  const idx = g.index!;
  const keep: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i);
    const b = idx.getX(i + 1);
    const c = idx.getX(i + 2);
    if (Math.max(m[a], m[b], m[c]) > 0.002) keep.push(a, b, c);
  }
  g.setIndex(keep);
  g.computeVertexNormals();
  return g;
}

/** 0 well below `at`, 1 well above it, smooth over `soft` either side. */
const edge = (x: number, at: number, soft: number) => smooth(at - soft, at + soft, x);

/** Glasses rim: a superellipse, flatter on top for `nTop` > 2 (panto frames). */
class Rim extends THREE.Curve<THREE.Vector3> {
  constructor(
    private f: Frame,
    private w: number,
    private h: number,
    private nTop: number,
    private nBot: number,
  ) {
    super();
  }
  getPoint(t: number, out = new THREE.Vector3()) {
    const a = t * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const n = s >= 0 ? this.nTop : this.nBot;
    const x = this.w * Math.sign(c) * Math.abs(c) ** (2 / n);
    const y = this.h * Math.sign(s) * Math.abs(s) ** (2 / n);
    return out.set(x, y, 0).applyQuaternion(this.f.q).add(this.f.p);
  }
}

// ---------------------------------------------------------------------------------------------
// Face

function buildFace(head: THREE.Group, f: HeadFrame, L: PersonLook, hr: number) {
  const skin = mat(L.skin, { rough: 0.7 });
  const dark = mat("#2b1d1b", { rough: 0.3 });
  const white = mat("#ffffff", { rough: 0.3 });
  const e = L.eyes;
  const eyes: THREE.Object3D[] = [];
  const beardOut = L.beard.style === "short" ? 0.045 * hr : L.beard.style === "stubble" ? 0.02 * hr : 0;

  // Eyes are groups so the player can blink them (scale y).
  for (const side of [1, -1]) {
    const fr = f.at(side * e.spacing, e.y, -0.012 * hr, side * e.tilt);
    const g = new THREE.Group();
    g.position.copy(fr.p);
    g.quaternion.copy(fr.q);
    head.add(g);
    eyes.push(g);
    const s = 0.13 * hr * e.size;
    const o = { shadow: false };
    if (e.style === "dot" || e.style === "sleepy") {
      part(g, ball(), dark, 0, e.style === "sleepy" ? -s * 0.12 : 0, 0, {
        ...o,
        sx: s,
        sy: s * (e.style === "sleepy" ? 0.95 : 1.3),
        sz: s * 0.55,
      });
      if (e.shine)
        part(g, ball(), white, s * 0.32, s * (e.style === "sleepy" ? 0.12 : 0.42), s * 0.42, {
          ...o,
          sx: s * 0.3,
          sy: s * 0.3,
          sz: s * 0.2,
        });
      // Heavy lids: a thick dark line over a squashed eye.
      if (e.style === "sleepy")
        part(g, ball(), dark, 0, s * 0.42, s * 0.12, { ...o, sx: s * 1.32, sy: s * 0.22, sz: s * 0.45, rz: 0 });
    } else if (e.style === "iris") {
      part(g, ball(), white, 0, 0, 0, { ...o, sx: s * 1.18, sy: s * 1.12, sz: s * 0.4 });
      part(g, ball(), mat(e.color, { rough: 0.35 }), 0, -s * 0.05, s * 0.1, {
        ...o,
        sx: s * 0.8,
        sy: s * 0.95,
        sz: s * 0.4,
      });
      part(g, ball(), dark, 0, -s * 0.05, s * 0.16, { ...o, sx: s * 0.42, sy: s * 0.52, sz: s * 0.38 });
      if (e.shine)
        part(g, ball(), white, s * 0.3, s * 0.32, s * 0.3, { ...o, sx: s * 0.24, sy: s * 0.24, sz: s * 0.15 });
      part(g, geo.torus(1, 0.13, Math.PI), dark, 0, 0, s * 0.1, { ...o, sx: s * 1.22, sy: s * 1.14, sz: s });
    } else {
      // Happy closed eyes: an upside-down U.
      part(g, geo.torus(1, 0.22, Math.PI), dark, 0, -s * 0.35, s * 0.1, { ...o, sx: s, sy: s * 0.9, sz: s });
    }
    if (e.lashes) {
      const y = e.style === "smile" ? -s * 0.3 : e.style === "iris" ? s * 0.8 : s * 0.95;
      part(g, ball(), dark, side * s * 1.08, y, s * 0.12, {
        ...o,
        sx: s * 0.36,
        sy: s * 0.11,
        sz: s * 0.14,
        rz: side * 0.55,
      });
    }
  }

  // Brows: three overlapping strokes along an arc.
  const b = L.brows;
  const bm = mat(b.color, { rough: 0.6 });
  const brows = [1, -1].map((side) => {
    const brow = group(head);
    const fr = f.at(side * (e.spacing + 0.03), e.y + b.y, 0.004 * hr, side * b.tilt);
    const len = 0.26 * hr * b.length;
    const t = 0.036 * hr * b.thick;
    for (const k of [-1, 0, 1]) {
      put(
        brow,
        fr,
        bm,
        k * len * 0.33,
        b.arch * (1 - k * k) * len * 0.18,
        0,
        len * 0.24,
        t * (k === 0 ? 1 : 0.82),
        0.02 * hr,
        Math.atan(-b.arch * k * 0.7),
      );
    }
    return brow;
  });

  // Nose.
  const n = L.nose;
  const nf = f.at(0, n.y, beardOut * 0.3);
  const ns = n.size * hr;
  if (n.style === "dot")
    put(head, nf, mat(shade(L.skin, 0.8), { rough: 0.7 }), 0, 0, 0, 0.04 * ns, 0.028 * ns, 0.02 * ns);
  else if (n.style === "button") put(head, nf, skin, 0, 0, 0.02 * hr, 0.075 * ns, 0.062 * ns, 0.06 * ns);
  else if (n.style === "long") {
    put(head, nf, skin, 0, 0.09 * ns, 0.012 * hr, 0.048 * ns, 0.15 * ns, 0.05 * ns);
    put(head, nf, skin, 0, -0.01 * ns, 0.042 * ns, 0.068 * ns, 0.058 * ns, 0.06 * ns);
  }

  // Mouth.
  const mo = L.mouth;
  const mf = f.at(0, mo.y, 0.006 * hr + beardOut);
  const mw = mo.width * hr;
  const lip = mat("#6b3434", { rough: 0.5 });
  const rest = group(head);
  if (mo.style === "smile")
    put(rest, mf, lip, 0, 0.03 * hr, 0, 0.1 * mw, 0.1 * mw, 0.05 * mw, Math.PI, geo.torus(1, 0.3, Math.PI));
  else if (mo.style === "soft")
    put(
      rest,
      mf,
      lip,
      0,
      0.06 * hr,
      0,
      0.13 * mw,
      0.12 * mw,
      0.06 * mw,
      Math.PI * 1.5 - Math.PI * 0.275,
      geo.torus(1, 0.24, Math.PI * 0.55),
    );
  else {
    put(rest, mf, mat("#8e3b3e", { rough: 0.5 }), 0, 0.02 * hr, 0, 0.15 * mw, 0.12 * hr, 0.03 * hr, 0, halfDownGeo());
    put(rest, mf, white, 0, -0.005 * hr, 0.018 * hr, 0.12 * mw, 0.032 * hr, 0.02 * hr);
    put(rest, mf, mat("#e98a8f", { rough: 0.6 }), 0, -0.065 * hr, 0.012 * hr, 0.07 * mw, 0.035 * hr, 0.02 * hr);
  }
  const open = openMouth(head, 0.13 * mw);
  open.position.copy(mf.p).addScaledVector(mf.n, 0.012 * hr);
  open.quaternion.copy(mf.q);

  // Cheeks.
  const h = L.head;
  if (h.blush > 0.05) {
    const bl = mat(h.blushColor, { rough: 0.9 });
    for (const side of [1, -1]) {
      const r = 0.15 * hr * h.blush;
      put(head, f.at(side * 0.56, -0.3, 0.002 * hr), bl, 0, 0, 0, r, r * 0.72, r * 0.3);
    }
  }

  // Where a mood can add more.
  const cheeks = [1, -1].map((side) => {
    const g = group(head);
    const at = f.at(side * 0.56, -0.3, 0.004 * hr);
    g.position.copy(at.p);
    g.quaternion.copy(at.q);
    return g;
  });

  if (h.ears) {
    for (const side of [1, -1]) {
      ell(head, skin, side * f.r.x * 0.97, f.c.y - 0.06 * f.r.y, f.c.z + 0.02 * hr, 0.07 * hr, 0.17 * hr, 0.12 * hr, {
        rz: -side * 0.12,
      });
    }
  }

  // Stubble or a beard: a shell over the lower face.
  const bd = L.beard;
  if (bd.style !== "none") {
    const short = bd.style === "short";
    const color = short
      ? mix(L.skin, bd.color, 0.75 + 0.25 * bd.amount)
      : mix(L.skin, bd.color, 0.08 + 0.2 * bd.amount);
    const mask = (p: THREE.Vector3) => {
      const k = f.norm(p);
      return edge(k.z, -0.15, 0.12) * edge(-0.3 + 0.3 * k.x * k.x - k.y, 0, 0.07);
    };
    const g1 = short ? 1.04 : 1.014;
    const m = mat(color, { rough: short ? 0.9 : 0.8 });
    part(head, softShell(f.c, f.r, mask, 0.97, g1, 64, 44), m, 0, 0, 0, { shadow: false });
    part(head, softShell(f.jc, f.jr, mask, 0.97, g1, 64, 44), m, 0, 0, 0, { shadow: false });
  }

  // Glasses.
  const gl = L.glasses;
  if (gl.style !== "none") {
    const fm = mat(gl.color, { rough: 0.35 });
    const w = 0.2 * hr * gl.size;
    const hgt = w * (gl.style === "round" ? 0.94 : gl.style === "panto" ? 0.86 : 0.74);
    const [nTop, nBot] = gl.style === "round" ? [2, 2] : gl.style === "panto" ? [3.2, 2.1] : [3.6, 3.6];
    const tube = 0.02 * hr * gl.thick;
    const rims: Rim[] = [];
    for (const side of [1, -1]) {
      const base = f.at(side * e.spacing, e.y + 0.01, 0);
      const nn = new THREE.Vector3(base.n.x * 0.4, base.n.y * 0.3, base.n.z).normalize();
      const fr: Frame = {
        p: base.p.clone().addScaledVector(nn, 0.1 * hr),
        q: new THREE.Quaternion().setFromUnitVectors(Z, nn),
        n: nn,
      };
      const rim = new Rim(fr, w, hgt, nTop, nBot);
      rims.push(rim);
      part(head, new THREE.TubeGeometry(rim, 44, tube, 6, true), fm, 0, 0, 0, { shadow: false });
      // Arm back to the ear.
      const outer = rim.getPoint(side > 0 ? 0 : 0.5);
      const arm = new THREE.CatmullRomCurve3([
        outer,
        new THREE.Vector3(side * f.r.x * 1.03, outer.y, f.c.z + f.r.z * 0.35),
        new THREE.Vector3(side * f.r.x * 0.99, outer.y - 0.01 * hr, f.c.z - f.r.z * 0.12),
      ]);
      part(head, new THREE.TubeGeometry(arm, 10, tube * 0.8, 5, false), fm, 0, 0, 0, { shadow: false });
    }
    const a = rims[0].getPoint(0.5 - 0.06);
    const c = rims[1].getPoint(0.06);
    const mid = a.clone().add(c).multiplyScalar(0.5);
    mid.y += 0.03 * hr;
    mid.z += 0.01 * hr;
    part(
      head,
      new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, c), 8, tube * 0.9, 5, false),
      fm,
      0,
      0,
      0,
      { shadow: false },
    );
  }

  return { eyes, mouth: { rest, open }, face: { eyeR: 0.13 * hr * e.size, brows, cheeks, cheekR: 0.13 * hr } };
}

// ---------------------------------------------------------------------------------------------
// Hair

function buildHair(head: THREE.Group, f: HeadFrame, L: PersonLook, hr: number, hatted: boolean) {
  const h = L.hair;
  const m = mat(h.color, { rough: 0.6 });
  const rnd = seeded(7 + Math.round(h.mess * 100) + Math.round(h.volume * 1000));
  const { c, r } = f;
  const hl = h.hairline;
  /** How much a normalized head direction is face (0..1): below the hairline, in front. */
  const faceAmt = (k: THREE.Vector3) =>
    edge(k.z, 0.1, 0.14) * edge(hl - 0.45 * k.x * k.x - k.y, 0, 0.05) * edge(0.93 - Math.abs(k.x), 0, 0.07);
  /** Around the ears, so short hair doesn't bury them. */
  const earAmt = (k: THREE.Vector3) =>
    L.head.ears
      ? edge(0.26 - Math.abs(k.z - 0.02), 0, 0.08) * edge(0.16 - k.y, 0, 0.07) * edge(Math.abs(k.x) - 0.7, 0, 0.08)
      : 0;
  const isFace = (k: THREE.Vector3) => faceAmt(k) > 0.5;
  const shortCut = h.style === "messy" || h.style === "short";
  const wavy = h.style === "wavy";
  const longCut = h.style === "bob" || wavy || h.style === "halfUp" || h.style === "shoulder" || h.style === "long";

  // The cap: a shell of the head with the face (and for short cuts, the ears and neck) left out.
  // Under a hat it lies flat so nothing pokes through.
  const grow = hatted ? 1.025 : 1.03 + 0.025 * h.volume;
  const capMask = (p: THREE.Vector3) => {
    const k = f.norm(p);
    const back = smooth(-0.5, 0.1, k.z);
    const low = shortCut
      ? THREE.MathUtils.lerp(-0.8, -0.04, back)
      : h.style === "bun"
        ? THREE.MathUtils.lerp(-0.7, -0.25, back)
        : -0.3;
    return (1 - faceAmt(k)) * (shortCut ? 1 - earAmt(k) : 1) * edge(k.y, low, 0.07);
  };
  const keep = (p: THREE.Vector3) => capMask(p) > 0.5;
  part(head, softShell(c, r, capMask, 0.96, grow, 72, 48), m);
  // Short cuts with volume pile up on top: a raised copy of the cap over the crown.
  const crown = shortCut && !hatted ? (h.style === "messy" ? 0.11 : 0.05) * h.volume : 0;
  if (crown > 0.01) {
    const raised = c.clone().setY(c.y + crown * r.y);
    const mask = (p: THREE.Vector3) => {
      const k = f.norm(p.clone().setY(p.y - crown * r.y));
      return edge(k.y, 0.1, 0.12) * (1 - faceAmt(k));
    };
    part(head, softShell(raised, r, mask, grow * 0.9, grow * 0.99, 48, 30), m);
  }

  /**
   * A tuft lying on the scalp at normalized direction `d`, its long axis combed toward `w` (world
   * direction projected onto the scalp), tips lifted off the head by `lift` radians.
   */
  const tuft = (
    d: THREE.Vector3,
    w: THREE.Vector3,
    width: number,
    len: number,
    thick: number,
    lift: number,
    roll: number,
  ) => {
    const n = new THREE.Vector3(d.x / r.x, d.y / r.y, d.z / r.z).normalize();
    const t = w.clone().addScaledVector(n, -n.dot(w)).normalize();
    const x = new THREE.Vector3().crossVectors(t, n);
    const qq = new THREE.Quaternion()
      .setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, t, n))
      .multiply(qz(roll))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), lift));
    const p = c.clone().add(new THREE.Vector3(d.x * r.x, d.y * r.y, d.z * r.z).multiplyScalar(grow * 0.98));
    p.y += crown * r.y * smooth(-0.1, 0.6, d.y);
    p.addScaledVector(t, len * 0.3).addScaledVector(n, thick * 0.2);
    const mesh = part(head, geo.sphere(1, 12, 8), m, p.x, p.y, p.z, { sx: width, sy: len, sz: thick });
    mesh.quaternion.copy(qq);
  };
  // Combing direction: forward and across the forehead at the front, back over the crown, down at the back.
  const comb = (d: THREE.Vector3) => {
    if (d.z > 0.4 && d.y < 0.8) return new THREE.Vector3(-h.part * 0.9, -0.7, 0.45).normalize();
    if (d.z < -0.35) return new THREE.Vector3(-h.part * 0.2, -1, -0.25).normalize();
    return new THREE.Vector3(-h.part * 0.55, 0.1, -1).normalize();
  };

  // Short cuts are all tufts; a wavy perm has curly tufts over the crown above its curtain.
  if (shortCut || wavy) {
    const messy = h.style === "messy" || wavy;
    const mess = messy ? h.mess : h.mess * 0.3;
    const vol = (messy ? 0.8 : 0.6) + 0.3 * h.volume;
    const d = new THREE.Vector3();
    if (!hatted) {
      // Tufts spread evenly over the scalp (golden spiral), jittered by messiness.
      const n = Math.round((messy ? 28 : 18) + (messy ? 14 : 6) * h.volume);
      for (let i = 0; i < n; i++) {
        const y = 1 - ((i + 0.5) / n) * 1.3;
        const rr = Math.sqrt(Math.max(0, 1 - y * y));
        const ph = i * 2.39996 + (rnd() - 0.5) * mess;
        d.set(rr * Math.sin(ph), y, rr * Math.cos(ph)).normalize();
        if (wavy && d.y < 0.05) continue;
        if (isFace(d) || !keep(c.clone().add(new THREE.Vector3(d.x * r.x, d.y * r.y, d.z * r.z)))) continue;
        const k = (0.8 + rnd() * 0.4) * vol * hr;
        tuft(d, comb(d), 0.22 * k, 0.3 * k, 0.1 * k, (messy ? 0.08 : 0.02) + rnd() * 0.32 * mess, (rnd() - 0.5) * mess);
      }
    }
    // A row along the hairline makes the fringe.
    if (shortCut && h.fringe > 0.03 && !hatted) {
      const n = 4 + Math.round(h.fringe * 3);
      for (let i = 0; i < n; i++) {
        const u = -0.62 + (i / (n - 1)) * 1.24 + (rnd() - 0.5) * 0.08;
        const y = hl + 0.06 - 0.45 * u * u;
        d.set(u, y, Math.sqrt(Math.max(0.05, 1 - u * u - y * y))).normalize();
        const k = (0.85 + rnd() * 0.3) * hr;
        const len = (0.2 + 0.3 * h.fringe) * k;
        tuft(
          d,
          comb(new THREE.Vector3(0, 0, 1)),
          0.17 * k,
          len,
          0.09 * k,
          0.06 + rnd() * 0.2 * mess,
          (rnd() - 0.5) * mess * 0.8,
        );
      }
    }
  }

  // Fringe for longer cuts.
  if (h.fringe > 0.03 && !shortCut) {
    // Side-swept: one big swoop from the parting across the forehead, with a few strands.
    const sweep = -Math.sign(h.part || 0.001);
    const centered = Math.abs(h.part) < 0.25;
    const len = (0.16 + 0.24 * h.fringe) * hr;
    if (centered) {
      for (const side of [1, -1]) {
        for (let i = 0; i < 3; i++) {
          const u = side * (0.12 + i * 0.17);
          put(
            head,
            f.at(u, hl - 0.04 - i * 0.04, 0.03 * hr, side * (0.35 + i * 0.12)),
            m,
            0,
            -len * 0.4,
            0,
            0.14 * hr,
            len * (1 - i * 0.1),
            0.09 * hr,
          );
        }
      }
    } else {
      const px = h.part * 0.45;
      put(
        head,
        f.at(px * 0.3, hl - 0.04 - h.fringe * 0.06, 0.035 * hr, sweep * -0.38),
        m,
        0,
        0,
        0,
        0.5 * hr,
        (0.17 + 0.12 * h.fringe) * hr,
        0.12 * hr,
      );
      for (let i = 0; i < 4; i++) {
        const u = px + sweep * (0.1 + i * 0.2);
        if (Math.abs(u) > 0.75) continue;
        put(
          head,
          f.at(u, hl - 0.05 - i * 0.03, 0.03 * hr, sweep * (0.75 - i * 0.08)),
          m,
          0,
          -len * 0.45,
          0,
          0.13 * hr,
          len * (1.1 - i * 0.1),
          0.09 * hr,
        );
      }
    }
  }

  if (longCut) buildCurtain(head, f, h, grow, m);

  if (h.style === "bun" || h.style === "halfUp") {
    const big = h.style === "bun";
    const k = (big ? 0.36 : 0.26) * hr * (0.8 + 0.3 * h.volume);
    ell(head, m, c.x, c.y + r.y * (big ? 0.5 : 0.4), c.z - r.z * (big ? 0.88 : 1.0), k, k * 0.9, k * 0.85);
    if (big) {
      // Loose strands framing the face.
      for (const side of [1, -1])
        put(head, f.at(side * 0.84, -0.18, 0.02 * hr, side * 0.08), m, 0, 0, 0, 0.065 * hr, 0.36 * hr, 0.07 * hr);
    }
  }
}

/**
 * Longer hair: a curtain around the head, open at the front for the face. Its top melts into the
 * cap, it thins out toward the open edges (so no flat slab shows beside the face), has a few soft
 * ridges like strands, and ends in a curl (bob), a flip (shoulder), straight (long), or waves that
 * fan out and tuck under (wavy).
 */
function buildCurtain(head: THREE.Group, f: HeadFrame, h: PersonLook["hair"], grow: number, m: THREE.Material) {
  const { c, r } = f;
  const wavy = h.style === "wavy";
  const len =
    h.style === "bob"
      ? 0.25 + h.length * 0.5
      : wavy
        ? h.length * 0.5
        : h.style === "long"
          ? 0.6 + h.length * 0.8
          : 0.4 + h.length * 0.7;
  const bottom = -(0.95 + len);
  const top = 0.7;
  const bulge = wavy ? 0.06 + 0.07 * h.volume : 0.03 + 0.05 * h.volume;
  const thick = 0.12;
  const outerAt = (y: number) => {
    const yy = Math.min(Math.max(y, 0), grow * 0.999);
    let o = grow * Math.sqrt(1 - (yy / grow) ** 2) * 0.995 + bulge * smooth(top, -0.25, y);
    // Below the head it falls in a little toward the neck instead of hanging like a box.
    o -= 0.09 * smooth(-0.35, -1.15, y);
    if (h.style === "shoulder") o += 0.12 * smooth(bottom + 0.45, bottom + 0.04, y);
    else if (h.style === "bob") o -= 0.05 * smooth(bottom + 0.35, bottom + 0.02, y);
    // A perm fans out toward the jaw, then tucks under at the ends.
    else if (wavy) o += 0.11 * h.volume * smooth(top - 0.3, bottom + 0.2, y) - 0.05 * smooth(bottom + 0.2, bottom, y);
    else o += 0.03 * smooth(bottom + 0.6, bottom, y);
    return o;
  };
  const thickAt = (y: number) => 0.012 + thick * smooth(top, top - 0.4, y);
  // Profile loop: inner surface top to bottom, round end, outer surface bottom to top.
  const ys: number[] = [];
  const n = 14;
  for (let i = 0; i <= n; i++) ys.push(bottom + 0.07 + ((top - bottom - 0.07) * i) / n);
  const pts: THREE.Vector2[] = [];
  const mids: number[] = [];
  const add = (x: number, y: number, mid: number) => {
    pts.push(new THREE.Vector2(x, y));
    mids.push(mid);
  };
  for (let i = n; i >= 0; i--) {
    const y = ys[i];
    const o = outerAt(y);
    add(o - thickAt(y), y, o - thickAt(y) / 2);
  }
  const ob = outerAt(bottom + 0.07);
  const tb = thickAt(bottom);
  const curl = h.style === "bob" ? 0.04 : wavy ? 0.03 : 0;
  add(ob - tb * 0.85 - curl, bottom + 0.03 + curl, ob - tb / 2);
  add(ob - tb * 0.5 - curl * 0.5, bottom - curl * 0.2, ob - tb / 2);
  add(ob - tb * 0.1, bottom + 0.025, ob - tb / 2);
  for (let i = 0; i <= n; i++) {
    const y = ys[i];
    const o = outerAt(y);
    add(o, y, o - thickAt(y) / 2);
  }

  const seg = 48;
  // Open for the face; longer cuts open further below the chin so the front falls behind the shoulders.
  const gapAt = (y: number) => 1.62 + (h.style === "bob" || wavy ? 0 : 0.5 * smooth(-0.6, bottom + 0.2, y));
  const g = new THREE.LatheGeometry(pts, seg);
  const pos = g.attributes.position;
  const P = pts.length;
  const bobFront = h.style === "bob" ? 0.14 : wavy ? 0.1 : 0.06;
  for (let i = 0; i < pos.count; i++) {
    const s = Math.floor(i / P);
    const j = i % P;
    const y0 = pts[j].y;
    const gap = gapAt(y0);
    const phi = gap / 2 + (s / seg) * (Math.PI * 2 - gap);
    const d = Math.min(phi - gap / 2, Math.PI * 2 - gap / 2 - phi);
    // Thin out toward the open edges, rounded.
    const w = Math.sqrt(smooth(0, 0.6, d));
    let rho = mids[j] + (pts[j].x - mids[j]) * w;
    // Soft ridges, like strands, on the hanging part.
    if (wavy) {
      // Waves: ridges that slant as they fall, crossed by finer ones.
      const hang = smooth(top - 0.15, top - 0.6, y0);
      rho += (0.032 * Math.sin(phi * 9 + y0 * 5) + 0.012 * Math.sin(phi * 21 - y0 * 9)) * hang * (0.6 + 0.6 * h.mess);
    } else rho += 0.024 * Math.sin(phi * 19 + 0.7) * smooth(top - 0.35, top - 0.9, y0);
    // A little longer toward the face, and uneven tips.
    const ends = smooth(bottom + 0.5, bottom, y0);
    const tips =
      (0.045 * Math.sin(phi * 7 + 1) + 0.03 * Math.sin(phi * 17 + 2)) *
      smooth(bottom + 0.3, bottom, y0) *
      (wavy ? 1.8 : 1);
    const y = y0 - bobFront * ((1 + Math.cos(phi)) / 2) * ends + tips;
    pos.setXYZ(i, c.x + rho * Math.sin(phi) * r.x, c.y + y * r.y, c.z + rho * Math.cos(phi) * r.z);
  }
  g.computeVertexNormals();
  part(head, g, m);
}

// ---------------------------------------------------------------------------------------------
// Body and clothes

type Profile = THREE.Vector2[];
const v2 = (pts: number[][]): Profile => pts.map(([x, y]) => new THREE.Vector2(x, y));

/** Torso outline (bottom to top). `rib` gives a knit hem: a slightly narrower band at the bottom. */
function torsoProfile(
  sw: number,
  wa: number,
  hw: number,
  nr: number,
  T: number,
  grow: number,
  bottom: number,
  rib = false,
): Profile {
  const ch = ((sw + wa) / 2) * 1.04;
  const hem = rib
    ? [
        [0, bottom],
        [hw * 0.95 + grow, bottom],
        [hw * 0.96 + grow, bottom + 0.045],
        [hw + grow, bottom + 0.06],
      ]
    : [
        [0, bottom],
        [hw * 0.96 + grow, bottom],
        [hw + grow, bottom + 0.05],
      ];
  return v2([
    ...hem,
    [wa + grow, T * 0.45],
    [ch + grow, T * 0.74],
    [sw * 0.96 + grow, T * 0.9],
    [sw * 0.76 + grow, T * 0.985],
    [nr + grow, T * 1.03],
    [0, T * 1.03],
  ]);
}

/** The same outline with extra points around the hips, so a skirt or coat folds there when its wearer sits (`skirt.ts`). */
function foldable(p: Profile, legR: number): Profile {
  const rows = creaseRows(1, p[0].y, legR).slice(1, -1).reverse();
  return p.flatMap((a, i) => {
    const b = p[i + 1];
    if (!b) return [a];
    return [
      a,
      ...rows.filter((y) => y > a.y + 0.004 && y < b.y - 0.004).map((y) => new THREE.Vector2(radiusAt([a, b], y), y)),
    ];
  });
}

/** Radius of a profile at height y. */
function radiusAt(p: Profile, y: number) {
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1];
    const b = p[i];
    if ((y >= a.y && y <= b.y) || (y <= a.y && y >= b.y)) {
      const t = b.y === a.y ? 0 : (y - a.y) / (b.y - a.y);
      return a.x + (b.x - a.x) * t;
    }
  }
  return p[Math.floor(p.length / 2)].x;
}

/**
 * A lathed surface, squashed front to back by `depth`. `gap(y)` (radians) leaves it open at the
 * front, by a different amount at each height: open jackets and V-necked coats.
 */
function lathe(
  parent: THREE.Object3D,
  pts: Profile,
  m: THREE.Material,
  depth: number,
  seg = 28,
  gap?: (y: number) => number,
) {
  const g = new THREE.LatheGeometry(pts, seg);
  if (gap) {
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const P = pts.length;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const gp = gap(y);
      const phi = gp / 2 + (Math.floor(i / P) / seg) * (Math.PI * 2 - gp);
      const rho = Math.hypot(pos.getX(i), pos.getZ(i));
      const nr = Math.hypot(nrm.getX(i), nrm.getZ(i));
      pos.setXYZ(i, rho * Math.sin(phi), y, rho * Math.cos(phi));
      nrm.setXYZ(i, nr * Math.sin(phi), nrm.getY(i), nr * Math.cos(phi));
    }
  }
  if (depth !== 1) g.scale(1, 1, depth);
  return part(parent, g, m);
}

/** A ring lying flat, open at the front by `gap` radians. Scale x/z for its size, y for its height. */
function openRing(tube: number, gap: number) {
  const arc = Math.PI * 2 - gap;
  const g = new THREE.TorusGeometry(1, tube, 6, 28, arc);
  g.rotateZ(-Math.PI / 2 - arc / 2);
  g.rotateX(Math.PI / 2);
  return g;
}

/** A point on a lathed surface (ellipse in x/z) at angle `a` (0 = front) and height y, with its normal. */
function onSurface(p: Profile, depth: number, a: number, y: number, out: number) {
  const r = radiusAt(p, y);
  const n = new THREE.Vector3(Math.sin(a), 0, Math.cos(a) / depth).normalize();
  const pos = new THREE.Vector3(r * Math.sin(a), y, r * depth * Math.cos(a)).addScaledVector(n, out);
  return { p: pos, q: new THREE.Quaternion().setFromUnitVectors(Z, n), n } as Frame;
}

/**
 * A string lying on a torso, as a closed loop of points held `out` off the cloth: round the neck at
 * radius `R` behind, and in front a U that hangs from the sides of the neck down to height `yLow`.
 */
function drape(p: Profile, depth: number, R: number, yLow: number, out: number) {
  const top = p[p.length - 2].y;
  // The profile only narrows from the shoulders up, so a radius there has one height.
  const yAt = (r: number) => {
    let y = top;
    while (y > yLow && radiusAt(p, y) < r) y -= 0.001;
    return y;
  };
  const lift = (x: number, y: number, z: number) => {
    const slope = (radiusAt(p, Math.min(top, y + 0.008)) - radiusAt(p, y - 0.008)) / 0.016;
    const r = Math.hypot(x, z / depth);
    const n = new THREE.Vector3(x / r, -slope, z / (depth * depth * r)).normalize();
    return new THREE.Vector3(x, y, z).addScaledVector(n, out);
  };
  const ySide = yAt(R);
  const pts: THREE.Vector3[] = [];
  const N = 24;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI;
    const x = R * Math.cos(a);
    const y = ySide - (ySide - yLow) * Math.sin(a);
    pts.push(lift(x, y, depth * Math.sqrt(Math.max(0, radiusAt(p, y) ** 2 - x * x))));
  }
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI;
    const x = -R * Math.cos(a);
    const z = -R * Math.sin(a);
    pts.push(lift(x, yAt(Math.hypot(x, z / depth)), z));
  }
  return pts;
}

/** A limb's radius at y (0 at the joint, negative going down), from [y, r] keys listed top to bottom. */
function limbRadius(keys: number[][]) {
  return (y: number) => {
    if (y >= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [y1, r1] = keys[i];
      const [y0, r0] = keys[i - 1];
      if (y >= y1) return r1 + ((r0 - r1) * (y - y1)) / (y0 - y1);
    }
    return keys[keys.length - 1][1];
  };
}

/**
 * Outline (bottom to top) of a limb, or of a sleeve or trouser leg over it: radius `rf(y) + grow`
 * from `yBot` up to the joint, then a dome over the joint so it stays joined to the body as it
 * swings. Open ends (sleeves) finish in a lip; `flare` widens the opening.
 */
function limbProfile(
  rf: (y: number) => number,
  grow: number,
  yBot: number,
  o: { open?: boolean; flare?: number; dome?: number } = {},
): Profile {
  const flare = o.flare ?? 0;
  const pts: number[][] = [];
  const r0 = rf(yBot) + grow;
  if (o.open) pts.push([Math.max(0.005, r0 - 0.01), yBot + 0.008], [r0 + flare, yBot]);
  else pts.push([0, yBot], [r0 * 0.9, yBot]);
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const y = yBot * (1 - t);
    pts.push([rf(y) + grow + flare * Math.max(0, 1 - t * 3) ** 2, y]);
  }
  const rt = rf(0) + grow;
  for (let i = 1; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2);
    pts.push([i === 5 ? 0 : rt * Math.cos(a), rt * Math.sin(a) * (o.dome ?? 1)]);
  }
  return v2(pts);
}

/** Upper half of a sphere, for hat crowns. */
let domeG: THREE.SphereGeometry | null = null;
const domeGeo = () => (domeG ??= new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2));

export interface PersonModel extends Avatar {
  look: PersonLook;
  outfit: Outfit;
}

export function buildPerson(L: PersonLook, o: Outfit): PersonModel {
  const root = new THREE.Group();
  const squash = group(root);
  const H = L.height;
  const k = Math.sqrt(H / 1.7);
  const hr = 0.27 * L.head.size;
  const radii = new THREE.Vector3(hr * L.head.width, hr * L.head.length, hr * 0.95);

  // Vertical layout: head on top, a short neck, shoulders, then hips at a fraction of shoulder height.
  const probe = new HeadFrame(new THREE.Vector3(), radii, L.head.jaw);
  const hcY = H - radii.y;
  const shoulderY = hcY + probe.chin - 0.03 * k;
  const hipY = shoulderY * L.body.legs;
  const T = shoulderY - hipY;
  const sw = L.body.shoulders;
  const hw = L.body.hips;
  const wa = Math.min(sw, hw) * L.body.waist;
  const nr = 0.056 * k * Math.sqrt(L.body.build);
  const depth = 0.62;
  const B = L.body.build;
  // Thighs fit side by side inside the hips, so trouser tops stay under the shirt.
  const tr = Math.min(0.07 * k * B, hw * 0.46);
  const legX = hw * 0.46;
  const skirtDepth = o.layer.kind === "coat" ? 0.6 : 0.74;

  const skin = mat(L.skin, { rough: 0.7 });
  const knit = o.top.kind === "sweater";
  const topM = mat(o.top.color, { rough: knit ? 1 : 0.8 });
  const layered = o.layer.kind !== "none";
  const layerM = mat(o.layer.color, { rough: 0.85 });
  const bottomM = mat(o.bottom.color, { rough: 0.85 });
  const legSkin = o.legs ? mat(o.legs, { rough: 0.6 }) : skin;
  const box = () => geo.box(1, 1, 1);

  // --- Body (everything above the hips): torso, arms, head ---
  const body = group(squash, 0, hipY, 0);
  const dress = o.top.kind === "dress" || o.top.kind === "yukata";
  const topProfile = torsoProfile(sw, wa, hw, nr, T, 0.006, dress ? 0.02 : -0.045, knit);
  lathe(body, topProfile, topM, depth);

  // Necklines.
  if (o.top.collar === "turtle")
    part(body, geo.cyl(1, 1, 1, 18), topM, 0, T * 1.03 + 0.03 * k, 0, { sx: nr * 1.3, sy: 0.08 * k, sz: nr * 1.25 });
  else if (o.top.collar === "crew" && !dress)
    part(body, geo.torus(1, 0.12), mat(shade(o.top.color, 0.88), { rough: 0.9 }), 0, T * 1.01, 0, {
      rx: Math.PI / 2,
      sx: nr * 1.45,
      sy: nr * 1.3,
      sz: nr * 1.2,
    });
  else if (o.top.collar === "camp") {
    for (const side of [1, -1]) {
      const fr = onSurface(topProfile, depth, side * 0.38, T * 0.9, 0.006);
      put(body, fr, topM, 0, 0, 0, 0.06 * k, 0.035 * k, 0.006, -side * 0.7, box());
    }
    for (let i = 0; i < 4; i++) {
      put(
        body,
        onSurface(topProfile, depth, 0, T * (0.78 - i * 0.2), 0.004),
        mat("#f6f1e6", { rough: 0.4 }),
        0,
        0,
        0,
        0.009,
        0.009,
        0.005,
      );
    }
  }
  if (o.top.print) {
    const pm = mat(o.top.print, { rough: 0.8 });
    const rnd = seeded(31);
    for (let i = 0; i < 46; i++) {
      const a = rnd() * Math.PI * 2;
      const y = T * (0.06 + rnd() * 0.82);
      put(
        body,
        onSurface(topProfile, depth, a, y, 0.003),
        pm,
        0,
        0,
        0,
        0.026 * k,
        0.011 * k,
        0.004,
        rnd() * Math.PI,
        pebble(),
      );
    }
  }

  // Dresses and skirts: a lathed skirt from the waist down, closed inside.
  if (dress) {
    const hem = -hipY * o.top.hem;
    const fl = 1.04 + o.top.flare * 0.3;
    const pts = v2([
      [0, T * 0.4],
      [wa + 0.008, T * 0.4],
      [hw * 1.03 + 0.01, 0.0],
      [hw * fl + 0.01, hem + 0.02],
      [hw * fl * 0.97, hem],
      [hw * 0.8, hem + 0.01],
      [0, hem + 0.01],
    ]).reverse();
    lathe(body, foldable(pts, tr), topM, skirtDepth);
    if (o.top.kind === "yukata") {
      // The sash round the waist, its knot at the back, and the wrapped collar's V.
      const sash = mat(o.accent, { rough: 0.8 });
      const r = Math.max(wa, radiusAt(topProfile, T * 0.44)) + 0.016;
      lathe(
        body,
        v2([
          [r, T * 0.14],
          [r + 0.004, T * 0.16],
          [r + 0.004, T * 0.42],
          [r, T * 0.44],
        ]),
        sash,
        0.8,
      );
      part(body, geo.rbox(0.2, 0.14, 0.07, 0.03), sash, 0, T * 0.32, -r * 0.8 - 0.02, { shadow: false });
      const trim = mat("#fff6ea", { rough: 0.85 });
      for (const side of [1, -1])
        put(
          body,
          onSurface(topProfile, depth, side * 0.24, T * 0.78, 0.005),
          trim,
          0,
          0,
          0,
          0.022 * k,
          T * 0.42,
          0.008,
          -side * 0.36,
          box(),
        );
    }
  }

  // Jackets, coats and cardigans go over the top, open at the front so what's underneath shows.
  let opening: (y: number) => number = () => Math.PI * 2;
  if (layered) {
    const kind = o.layer.kind;
    const coat = kind === "coat";
    const bottom = coat ? -hipY * o.layer.length : -0.04;
    const lp = torsoProfile(sw, wa, hw, nr, T, 0.016, -0.04);
    if (!coat) lp[1].x = hw + 0.016;
    else {
      lp.splice(1, 2, new THREE.Vector2(hw * 1.15 + 0.02, bottom), new THREE.Vector2(hw * 1.1 + 0.02, -0.02));
      lp[0].set(0, bottom);
    }
    const gap =
      kind === "denim"
        ? (y: number) => 0.3 + 0.75 * smooth(T * 0.1, T, y)
        : kind === "cardigan"
          ? (y: number) => 0.15 + 0.7 * smooth(T * 0.3, T, y)
          : (y: number) => 0.85 * smooth(T * 0.45, T, y);
    opening = gap;
    lathe(body, coat ? foldable(lp, tr) : lp, layerM, depth, 32, gap);
    const trim = mat(shade(o.layer.color, 0.84), { rough: 0.85 });
    // Collar standing up behind the neck.
    part(body, openRing(0.22, 1.9), kind === "denim" ? trim : layerM, 0, T * 1.0, -0.004, {
      sx: nr * 1.85,
      sy: 0.13,
      sz: nr * 1.85,
    });
    for (const side of [1, -1]) {
      if (kind === "denim") {
        // Pointed collar tips folded down on the chest, flat chest pockets with flaps.
        const y = T * 0.9;
        put(
          body,
          onSurface(lp, depth, side * (gap(y) / 2 + 0.14), y, 0.006),
          trim,
          0,
          0,
          0,
          0.05 * k,
          0.075 * k,
          0.007,
          -side * 0.55,
          box(),
        );
        const py = T * 0.6;
        put(
          body,
          onSurface(lp, depth, side * 0.55, py, 0.003),
          mat(shade(o.layer.color, 0.94), { rough: 0.85 }),
          0,
          0,
          0,
          0.065 * k,
          0.06 * k,
          0.005,
          0,
          box(),
        );
        put(
          body,
          onSurface(lp, depth, side * 0.55, py + 0.035 * k, 0.005),
          trim,
          0,
          0,
          0,
          0.07 * k,
          0.02 * k,
          0.006,
          0,
          box(),
        );
      } else {
        // Lapels along the open front.
        const y = T * 0.78;
        put(
          body,
          onSurface(lp, depth, side * (gap(y) / 2 + 0.1), y, 0.005),
          coat ? mat(shade(o.layer.color, 0.92), { rough: 0.85 }) : layerM,
          0,
          0,
          0,
          0.05 * k,
          T * 0.36,
          0.007,
          -side * 0.3,
          box(),
        );
      }
    }
    if (kind === "denim") {
      const R = radiusAt(lp, -0.022);
      part(body, openRing(0.08, gap(-0.02)), trim, 0, -0.022, 0, { sx: R + 0.002, sy: 0.22, sz: (R + 0.002) * depth });
    }
    const btn = mat(coat ? "#3a2c22" : "#c9a45c", { rough: 0.4 });
    for (let i = 0; i < 3; i++) {
      const y = coat ? T * (0.35 - i * 0.28) : T * (0.68 - i * 0.24);
      put(body, onSurface(lp, depth, gap(y) / 2 + 0.07, y, 0.003), btn, 0, 0, 0, 0.011, 0.011, 0.006);
    }
  }

  // Arms pivot at the shoulders. One tapered limb from shoulder to wrist, sleeves over it.
  const A = T * 1.02 + 0.08 * k;
  const W = A * 0.86;
  const ur = 0.047 * k * B;
  const armR = limbRadius([
    [0, ur],
    [-A * 0.25, ur * 0.94],
    [-A * 0.47, ur * 0.78],
    [-A * 0.6, ur * 0.84],
    [-W + 0.03, ur * 0.64],
    [-W, ur * 0.6],
  ]);
  const sleeves = layered ? "long" : o.top.sleeves;
  const sleeveM = layered ? layerM : topM;
  const sleeveGrow = layered ? (o.layer.kind === "coat" ? 0.016 : 0.012) : knit ? 0.011 : 0.007;
  const arms = [1, -1].map((side) => {
    const arm = group(body, side * (sw - ur), T * 0.86, 0);
    lathe(arm, limbProfile(armR, 0, -W), skin, 1, 14);
    if (sleeves === "long")
      lathe(
        arm,
        limbProfile(armR, sleeveGrow, -W + 0.014, { open: true, flare: knit || layered ? 0.002 : 0.005 }),
        sleeveM,
        1,
        14,
      );
    else if (sleeves === "short")
      lathe(arm, limbProfile(armR, 0.01, -A * 0.3, { open: true, flare: 0.012 }), sleeveM, 1, 14);
    // A yukata's sleeves hang down in a wide flap.
    if (o.top.kind === "yukata") part(arm, geo.rbox(0.075, 0.22, 0.17, 0.03), topM, side * 0.008, -A * 0.62, -0.035);
    ell(arm, skin, 0, -W - 0.038 * k, 0.004, 0.04 * k, 0.055 * k, 0.033 * k);
    return arm;
  });

  // Head.
  const head = group(body, 0, T + 0.01, 0);
  const hc = new THREE.Vector3(0, hcY - (hipY + T + 0.01), 0);
  const frame = new HeadFrame(hc, radii, L.head.jaw);
  part(head, geo.sphere(1, 32, 24), skin, hc.x, hc.y, hc.z, { sx: radii.x, sy: radii.y, sz: radii.z });
  part(head, geo.sphere(1, 24, 18), skin, frame.jc.x, frame.jc.y, frame.jc.z, {
    sx: frame.jr.x,
    sy: frame.jr.y,
    sz: frame.jr.z,
  });
  const neckTop = hc.y - radii.y * 0.5;
  part(head, geo.capsule(q(nr, 0.002), q(Math.max(0.02, neckTop + 0.02), 0.01)), skin, 0, (neckTop - 0.02) / 2, -0.01);
  const { eyes, mouth, face } = buildFace(head, frame, L, hr);
  const hatted = o.extras.includes("beanie") || o.extras.includes("sunHat") || o.extras.includes("cap");
  buildHair(head, frame, L, hr, hatted);
  const center = new THREE.Object3D();
  center.position.copy(hc);
  head.add(center);

  // --- Legs pivot at the hips: one tapered limb each, trouser legs over it ---
  const L0 = hipY - 0.02;
  const fl = 0.125 * k;
  const legR = limbRadius([
    [0, tr],
    [-L0 * 0.42, tr * 0.8],
    [-L0 * 0.52, tr * 0.7],
    [-L0 * 0.68, tr * 0.76],
    [-L0 * 0.92, tr * 0.5],
    [-L0, tr * 0.5],
  ]);
  const legs = [1, -1].map((side) => {
    const leg = group(squash, side * legX, hipY, 0);
    const b = o.bottom;
    const dome = 0.5;
    if (b.kind === "none" || b.kind === "shorts") lathe(leg, limbProfile(legR, 0, -L0, { dome }), legSkin, 1, 14);
    if (b.kind === "shorts")
      lathe(leg, limbProfile(legR, 0.009, -L0 * b.length, { open: true, flare: 0.022, dome }), bottomM, 1, 16);
    else if (b.kind === "trousers")
      lathe(
        leg,
        limbProfile((y) => Math.max(legR(y), tr * 0.86), 0.009, -L0 + 0.03, { open: true, flare: 0.003, dome }),
        bottomM,
        1,
        16,
      );
    else if (b.kind === "jeans") {
      const rf = (y: number) => Math.max(legR(y), tr * 0.72);
      const y0 = -L0 + 0.045;
      lathe(leg, limbProfile(rf, 0.01, y0, { open: true, dome }), bottomM, 1, 16);
      // Rolled-up cuff.
      const r = rf(y0) + 0.012;
      lathe(
        leg,
        v2([
          [r - 0.006, y0 - 0.002],
          [r + 0.004, y0 - 0.002],
          [r + 0.005, y0 + 0.04],
          [r - 0.004, y0 + 0.045],
        ]),
        mat(shade(b.color, 1.15), { rough: 0.9 }),
        1,
        16,
      );
    } else if (b.kind === "wide") {
      lathe(
        leg,
        limbProfile((y) => Math.max(legR(y), tr * (1.02 + 0.4 * smooth(-L0 * 0.25, -L0, y))), 0.012, -L0 + 0.012, {
          open: true,
          dome,
        }),
        bottomM,
        1,
        16,
      );
    }

    // Shoes.
    const s = o.shoes;
    const sm = mat(s.color, { rough: 0.5 });
    const so = mat(s.sole, { rough: 0.6 });
    const y0 = -L0 - 0.02;
    if (s.kind === "sneakers" || s.kind === "loafers") {
      const lo = s.kind === "loafers" ? 0.8 : 1;
      ell(leg, sm, 0, y0 + fl * 0.36 * lo, fl * 0.3, fl * 0.48, fl * 0.4 * lo, fl);
      ell(leg, so, 0, y0 + 0.012, fl * 0.3, fl * 0.52, fl * 0.13, fl * 1.04);
    } else if (s.kind === "flats") {
      ell(leg, legSkin, 0, y0 + fl * 0.3, fl * 0.22, fl * 0.4, fl * 0.3, fl * 0.85);
      ell(leg, sm, 0, y0 + fl * 0.2, fl * 0.3, fl * 0.46, fl * 0.24, fl * 0.98);
    } else if (s.kind === "sandals") {
      ell(leg, legSkin, 0, y0 + fl * 0.28, fl * 0.26, fl * 0.42, fl * 0.28, fl * 0.92);
      ell(leg, so, 0, y0 + 0.01, fl * 0.3, fl * 0.5, fl * 0.1, fl * 1.02);
      part(leg, box(), sm, 0, y0 + fl * 0.42, fl * 0.5, { sx: fl * 0.9, sy: 0.016, sz: 0.035 });
      part(leg, box(), sm, 0, y0 + fl * 0.42, fl * 0.05, { sx: fl * 0.9, sy: 0.016, sz: 0.03 });
    } else {
      const br = legR(-L0 * 0.85) * 1.3;
      part(leg, geo.cyl(1, 1, 1, 14), sm, 0, y0 + 0.13 * k, 0, { sx: br, sy: 0.2 * k, sz: br });
      ell(leg, sm, 0, y0 + fl * 0.36, fl * 0.3, fl * 0.48, fl * 0.42, fl);
      ell(leg, so, 0, y0 + 0.012, fl * 0.3, fl * 0.52, fl * 0.13, fl * 1.04);
    }
    return leg;
  });

  // Hips/seat of trousers and shorts.
  if (!dress) {
    const g = 0.003;
    const pts = v2([
      [0, -0.12],
      [hw * 0.9 + g, -0.12],
      [hw + g, -0.07],
      [hw * 0.97 + g, -0.045],
      [hw * 0.88, -0.03],
      [0, -0.03],
    ]);
    lathe(body, pts, o.bottom.kind === "none" ? topM : bottomM, depth);
  }

  // --- Extras ---
  const acc = mat(o.accent, { rough: 0.85 });
  /** Beads on a string round the neck: snug at the back and sides, hanging `dip` down the chest in a U. */
  const necklace = (dip: number, slack: number, spacing: number, bead: number, m: THREE.Material) => {
    const R = nr + slack + bead;
    const path = new THREE.CatmullRomCurve3(
      drape(topProfile, depth, R, T * 1.03 - dip, bead * 0.9),
      true,
      "centripetal",
    );
    path.arcLengthDivisions = 400;
    const n = Math.round(path.getLength() / (bead * 2 * spacing));
    for (let i = 0; i < n; i++) {
      const at = path.getPointAt(i / n);
      // Under a jacket only what's in its opening shows.
      if (Math.abs(Math.atan2(at.x, at.z / depth)) > opening(at.y) / 2) continue;
      part(body, pebble(), m, at.x, at.y, at.z, { sx: bead, sy: bead, sz: bead });
    }
  };
  if (o.extras.includes("pearls")) necklace(0.12 * k, 0.016 * k, 1.08, 0.0125 * k, mat("#f5f0e6", { rough: 0.25 }));
  if (o.extras.includes("goldChain")) necklace(0.07 * k, 0.004 * k, 1.1, 0.0055 * k, mat("#d9b45a", { rough: 0.3 }));
  if (o.extras.includes("scarf")) {
    part(body, geo.torus(1, 0.32), acc, 0, T * 1.0, 0, { rx: Math.PI / 2, sx: nr * 2.1, sy: nr * 1.9, sz: nr * 1.7 });
    const outer = layered ? torsoProfile(sw, wa, hw, nr, T, 0.016, -0.04) : topProfile;
    put(body, onSurface(outer, depth, 0.28, T * 0.76, 0.022), acc, 0, 0, 0, 0.05 * k, 0.14 * k, 0.022, 0.08);
  }
  if (o.extras.includes("tote")) {
    const bag = group(body, -(sw + 0.04), 0.02, 0.02);
    part(bag, geo.rbox(0.07, 0.3, 0.27, 0.03), acc);
    part(bag, box(), mat(shade(o.accent, 0.8)), 0.01, (T * 0.9) / 2 + 0.07, 0, {
      sx: 0.012,
      sy: T * 0.9 - 0.06,
      sz: 0.03,
      rz: -0.08,
    });
  }
  // Hats are bigger than the flattened hair under them, so nothing pokes through. Each sits tilted
  // back on the head with a crisp edge (a half sphere) and a band or cuff along it.
  if (o.extras.includes("beanie")) {
    const hat = group(head, hc.x, hc.y + radii.y * 0.04, hc.z - 0.005);
    hat.rotation.x = -0.22;
    part(hat, domeGeo(), acc, 0, 0, 0, { sx: radii.x * 1.1, sy: radii.y * 1.08, sz: radii.z * 1.13 });
    part(hat, geo.torus(1, 0.08), mat(shade(o.accent, 0.88)), 0, 0.012, 0, {
      rx: Math.PI / 2,
      sx: radii.x * 1.1,
      sy: radii.z * 1.13,
      sz: radii.x * 0.9,
    });
    ell(hat, mat(shade(o.accent, 1.15)), 0, radii.y * 1.1, 0, 0.06 * k, 0.055 * k, 0.06 * k);
  }
  if (o.extras.includes("sunHat")) {
    const hat = group(head, hc.x, hc.y + radii.y * 0.48, hc.z - 0.01);
    hat.rotation.x = -0.12;
    part(hat, geo.cyl(1, 1, 1, 32), acc, 0, 0, 0, { sx: radii.x * 1.65, sy: 0.012, sz: radii.z * 1.7 });
    part(hat, domeGeo(), acc, 0, 0, 0, { sx: radii.x * 1.06, sy: radii.y * 0.62, sz: radii.z * 1.1 });
    part(hat, geo.torus(1, 0.06), mat(o.top.color), 0, 0.022, 0, {
      rx: Math.PI / 2,
      sx: radii.x * 1.04,
      sy: radii.z * 1.08,
      sz: radii.x * 0.6,
    });
  }
  if (o.extras.includes("cap")) {
    const hat = group(head, hc.x, hc.y + radii.y * 0.12, hc.z - 0.005);
    hat.rotation.x = -0.18;
    part(hat, domeGeo(), acc, 0, 0, 0, { sx: radii.x * 1.08, sy: radii.y * 1.0, sz: radii.z * 1.1 });
    part(hat, box(), acc, 0, 0.01, radii.z * 1.3, { sx: radii.x * 1.0, sy: 0.012, sz: radii.z * 0.6, rx: 0.12 });
  }

  // One draw call per material per joint.
  const keep = new Set<THREE.Object3D>(eyes);
  root.traverse((ob) => {
    if (ob.children.length > 1) mergeChildren(ob, keep);
  });

  // Dresses and coats lie over the legs when they sit.
  let skirt: Skirt | undefined;
  if (dress || o.layer.kind === "coat") {
    const rx = dress ? hw * 1.03 + 0.01 : hw * 1.1 + 0.02;
    const legR = tr + (o.bottom.kind === "none" ? 0 : 0.013);
    const hem = hipY * Math.max(dress ? o.top.hem : 0, o.layer.kind === "coat" ? o.layer.length : 0);
    skirt = new Skirt(body, legs[0], legs[1], { legX, legR, rx, rz: rx * (dress ? skirtDepth : depth), hem });
  }

  return {
    root,
    squash,
    body,
    head,
    armL: arms[0],
    armR: arms[1],
    legL: legs[0],
    legR: legs[1],
    eyes,
    mouth,
    face,
    tails: [],
    skirt,
    hipY,
    height: H,
    handY: -(W + 0.045 * k),
    headCenter: center,
    look: L,
    outfit: o,
  };
}
