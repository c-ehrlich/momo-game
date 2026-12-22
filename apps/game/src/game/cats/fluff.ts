import * as THREE from "three";
import { geo, seeded } from "../../engine/kit";
import { Clay, cachedClay, rigCat, type Bone, type Joints, type V } from "./clay";
import { at, earGeo, eyes, mouth, pinned, whiskers } from "./face";
import { spots } from "./spots";
import type { CatModel } from "./types";

const COATS = [
  {
    base: "#eda055",
    deep: "#d5803a",
    ruff: "#fff1dc",
    inner: "#f8bda6",
    nose: "#f08c88",
    iris: "#8ecbe8",
    line: "#54321f",
  },
  {
    base: "#443d4b",
    deep: "#352f3c",
    ruff: "#fbf3ea",
    inner: "#b98592",
    nose: "#ee96a0",
    iris: "#f4c94c",
    line: "#1f1a22",
  },
  {
    base: "#bdb7b3",
    deep: "#8f8986",
    ruff: "#f4efe9",
    inner: "#e2aeae",
    nose: "#dd8b8e",
    iris: "#86bfe0",
    line: "#403a39",
  },
];

const J: Joints = {
  y: 0.165,
  head: [0, 0.075, 0.115],
  legs: [
    [0.056, -0.05, 0.085],
    [0.062, -0.05, -0.085],
  ],
  ear: [0.066, 0.225, 0.13],
  tail: [0, 0.05, -0.15],
  step: 0.058,
};
const HEAD: V = [0, 0.155, 0.14];
/** The tail's plume: how thick it is at each joint. */
const PLUME = [0.036, 0.05, 0.062, 0.066, 0.056, 0.03];

function sculpt() {
  const c = new Clay();
  c.ball("body", [0, 0.0, -0.045], [0.115, 0.108, 0.135], 0);
  c.ball("body", [0, 0.015, 0.075], [0.105, 0.112, 0.085], 0.05);
  c.ball("body", [0, 0.065, 0.055], [0.09, 0.075, 0.075], 0.05);
  c.ball("head", HEAD, [0.118, 0.096, 0.098], 0.03);
  c.ball("head", [0, 0.128, 0.222], [0.036, 0.026, 0.026], 0.03);
  for (const s of [1, -1]) {
    c.ball("head", [s * 0.055, 0.13, 0.165], [0.068, 0.054, 0.062], 0.03);
    const f = s > 0 ? "leg0" : "leg1";
    const h = s > 0 ? "leg2" : "leg3";
    c.limb(f, [s * 0.056, -0.05, 0.085], [s * 0.054, -0.13, 0.088], 0.04, 0.034, 0.03);
    c.ball(f, [s * 0.054, -0.137, 0.1], [0.037, 0.028, 0.044], 0.015);
    c.limb(h, [s * 0.062, -0.05, -0.085], [s * 0.06, -0.13, -0.082], 0.055, 0.036, 0.03);
    c.ball(h, [s * 0.06, -0.137, -0.07], [0.037, 0.028, 0.044], 0.015);
  }
  const [, ty, tz] = J.tail;
  for (let i = 0; i < 5; i++)
    c.limb(
      `tail${i as 0 | 1 | 2 | 3 | 4}`,
      [0, ty, tz - i * J.step + (i ? 0 : 0.03)],
      [0, ty, tz - (i + 1) * J.step],
      PLUME[i],
      PLUME[i + 1],
      i ? 0.02 : 0.03,
    );
  return c;
}

const ell = (x: number, y: number, z: number, c: V, r: V) =>
  (1 - Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2])) * Math.min(...r);

/** A lock of fur: a flat, curved flame from its root at the origin toward +Y, bending to -Z. */
let lockGeo: THREE.BufferGeometry | null = null;
function lock() {
  if (lockGeo) return lockGeo;
  const g = new THREE.CylinderGeometry(1, 1, 1, 6, 3, true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    // Widest a third of the way up, then to a point.
    const r =
      t < 0.3 ? 0.75 + 0.25 * Math.sin((t / 0.3) * (Math.PI / 2)) : Math.cos(((t - 0.3) / 0.7) * (Math.PI / 2)) ** 0.85;
    p.setXYZ(i, p.getX(i) * r, t, p.getZ(i) * r * 0.3 - t * t * 0.3);
  }
  g.computeVertexNormals();
  return (lockGeo = g);
}

function dress(k: number) {
  const C = COATS[k];
  const c = sculpt().mesh(0.016, C.base);
  // Big soft fields of color: a dark saddle and cap, a pale ruff, muzzle, belly and paws.
  const saddle = (x: number, y: number, z: number) =>
    z > 0.05
      ? -1
      : z < J.tail[2] - 0.02
        ? 0.012 + Math.sin(z * 60) * 0.006 - Math.abs(x) + (y - J.tail[1]) * 0.6
        : y - 0.055 - Math.abs(x) * 0.25 + Math.sin(z * 55) * 0.007;
  const cap = (x: number, y: number, z: number) =>
    y < 0.18 ? -1 : y - 0.204 - Math.abs(Math.abs(x) - 0.03) * 0.7 + (0.2 - z) * 0.18;
  const bib = (x: number, y: number, z: number) =>
    z < 0.02 || y > 0.105 ? -1 : ell(x, y, z, [0, 0.01, 0.13], [0.105, 0.135, 0.1]);
  const paws = (_x: number, y: number) => -0.112 - y;
  const plume = (_x: number, _y: number, z: number) => J.tail[2] - 4.3 * J.step - z;
  c.paint(C.deep, saddle);
  c.paint(C.deep, cap);
  c.paint(C.ruff, (x, y, z) =>
    z < 0.15
      ? -1
      : Math.max(
          ell(x, y, z, [0, 0.115, 0.22], [0.07, 0.042, 0.09]),
          y > 0.12 && y < 0.24 ? 0.014 - Math.abs(x) - (y - 0.14) * 0.14 : -1,
        ),
  );
  c.paint(C.ruff, bib);
  c.paint(C.ruff, paws);
  c.paint(C.ruff, plume);
  const hue = (p: THREE.Vector3) =>
    bib(p.x, p.y, p.z) > -0.008 || plume(p.x, p.y, p.z) > 0 ? C.ruff : saddle(p.x, p.y, p.z) > 0 ? C.deep : C.base;

  const rnd = seeded(5);
  /**
   * One lock on `bone` where a ray from `from` toward `to` meets the skin, combed along `flow`,
   * standing `lift` radians off the skin.
   */
  const tuft = (bone: Bone, from: V, to: V, flow: V, len: number, w: number, lift: number, color?: string) => {
    const h = c.hit(from, [to[0] - from[0], to[1] - from[1], to[2] - from[2]]);
    const dir = new THREE.Vector3(...flow);
    dir.addScaledVector(h.n, -dir.dot(h.n)).normalize();
    const y = dir.multiplyScalar(Math.cos(lift)).addScaledVector(h.n, Math.sin(lift)).normalize();
    // The lock lies flat: its thin side (Z) faces out, and its tip curls back in.
    const z = h.n.clone().addScaledVector(y, -h.n.dot(y)).normalize();
    const x = new THREE.Vector3().crossVectors(y, z);
    const l = len * (0.88 + rnd() * 0.24);
    const m = new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(w, l, w));
    m.setPosition(
      h.p
        .clone()
        .addScaledVector(h.n, -w * 0.3)
        .addScaledVector(y, -l * 0.1),
    );
    c.piece(bone, lock(), color ?? hue(h.p), m);
  };
  // The ruff: long locks around the neck, then the bib they fall onto.
  for (const [y0, len, n, spread, w] of [
    [0.06, 0.12, 7, 1.7, 0.044],
    [0.0, 0.1, 4, 0.8, 0.042],
  ])
    for (let i = 0; i < n; i++) {
      const a = ((i - (n - 1) / 2) / ((n - 1) / 2)) * spread;
      tuft(
        "body",
        [Math.sin(a) * 0.4, y0, 0.05 + Math.cos(a) * 0.4],
        [0, y0, 0.05],
        [Math.sin(a) * 0.35, -1, 0],
        len,
        w,
        0.2,
        C.ruff,
      );
    }
  // Cheeks.
  for (const s of [1, -1]) {
    for (const [y, z, len, up] of [
      [0.155, 0.13, 0.058, 0.0],
      [0.128, 0.14, 0.066, -0.35],
      [0.1, 0.15, 0.056, -0.75],
    ])
      tuft("head", [s * 0.4, y, z], [0, y, z], [s * 0.6, up, -0.9], len, 0.024, 0.55);
    // A skirt along the flanks and breeches behind.
    for (let i = 0; i < 4; i++) {
      const z = 0.03 - i * 0.055;
      tuft("body", [s * 0.4, -0.05, z], [0, -0.03, z], [0, -1, -0.6], 0.085, 0.04, 0.1);
    }
    for (const [x, y] of [
      [0.03, -0.045],
      [0.08, -0.02],
    ])
      tuft("body", [s * x, y, -0.5], [s * x * 0.7, y, 0], [s * 0.25, -1, -0.2], 0.085, 0.038, 0.3);
    // Tufted ears.
    const ear = s > 0 ? "ear0" : "ear1";
    const m = at([s * 0.068, 0.212, 0.128], [-0.08, s * 0.35, -s * 0.36]);
    c.piece(ear, earGeo(0.046, 0.076, 0.03, 0.25), C.deep, m);
    c.piece(ear, earGeo(0.046, 0.076, 0.03, 0.25, true), C.inner, m);
    for (const [x, y, rz, l] of [
      [0.0, 0.066, 0, 0.032],
      [-0.012, 0.008, 0.25, 0.042],
      [0.012, 0.006, -0.15, 0.038],
    ])
      c.piece(
        ear,
        lock(),
        y > 0.05 ? C.deep : C.ruff,
        m.clone().multiply(at([x, y, y > 0.05 ? 0 : 0.012], [0.1, 0, rz], [0.008, l, 0.012])),
      );
  }
  // A forelock, and one down the back of the neck.
  tuft("head", [0, 0.5, 0.17], [0, 0, 0.15], [0, 0.1, -1], 0.05, 0.018, 0.5, C.deep);
  // The plume.
  const [, ty, tz] = J.tail;
  for (let i = 2; i < 5; i++)
    for (let q = 0; q < 4; q++) {
      const a = ((q + (i % 2) * 0.5) / 4) * Math.PI * 2;
      const z = tz - (i + 0.35) * J.step;
      const dx = Math.sin(a);
      const dy = Math.cos(a);
      tuft(
        `tail${i as 2 | 3 | 4}`,
        [dx * 0.4, ty + dy * 0.4, z],
        [0, ty, z],
        [dx * 0.15, dy * 0.15, -1],
        0.105,
        0.042,
        0.13,
      );
    }
  c.piece("head", geo.sphere(1, 8, 6), C.nose, pinned(c, 0, 0.139, [0.0118, 0.008, 0.0065]));
  mouth(c, 0.1255, 0.0098, 0.0024, C.line);
  whiskers(c, 0.036, 0.122, 0.085, 0.0018, C.ruff, 2, 0.26);
  return c.finish(J.y, 0.014);
}

/** Long-haired: a cloud with a face. */
export const fluff: CatModel = {
  id: "fluff",
  name: "Fluff",
  about: "A long-haired cat: ruff, breeches, tufted ears and a big plume of a tail, all in chunky locks.",
  build(root, coat) {
    const k = coat % COATS.length;
    const C = COATS[k];
    const j = rigCat(
      root,
      J,
      cachedClay(`fluff${k}`, () => dress(k)),
    );
    return {
      ...j,
      ...eyes(sculpt(), j.head, J.head, {
        x: 0.05,
        y: 0.164,
        rx: 0.024,
        ry: 0.024,
        tilt: -0.15,
        flat: 0.4,
        iris: C.iris,
        pupil: [0.66, 0.78],
        liner: C.line,
        dark: "#221a1c",
        shine: 0.0062,
        arc: [0.021, 0.0055],
        lash: k === 1 ? "#ffe9c9" : C.line,
      }),
      spots: spots(j.body, j.head, {
        headTop: [0, 0.175, 0.02],
        face: [0, 0.08, 0.1],
        chin: [0, 0.015, 0.11, 2.6],
        neck: [0, 0.13, 0.03],
        back: [0, 0.112, -0.04],
        rump: [0, 0.1, -0.13],
        belly: [0, -0.105, 0.0, Math.PI],
      }),
      pose: {
        y: J.y,
        head: J.head,
        swing: 0.55,
        sit: {
          drop: 0.012,
          back: 0,
          pitch: -0.52,
          front: 0.5,
          frontLen: 1.22,
          hind: -0.7,
          hindLen: 0.9,
          splay: 0.2,
          head: 0.5,
          headShift: [0, 0],
        },
        tail: { stand: 0.1, sit: 0.5, bend: 0.2, sitBend: 0.03, wrap: 0.45 },
        nap: {
          y: 0.102,
          scale: [1.1, 0.94, 0.94],
          front: [-1.0, 0.15, 0.75],
          hind: [-1.15, -0.12, 0.65],
          head: [0.012, 0.005, 0.125],
          headTurn: [0.04, -0.32, 0.13],
          tail: { turn: [0.15, 0.35, 0.75, 0.7, 0.5], pitch: [-0.8, 0, 0.75, 0, 0] },
        },
        flop: { y: 0.125, leg: 0.5, head: -1.1, headUp: 0.045 },
      },
    };
  },
};
