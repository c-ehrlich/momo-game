import type * as THREE from "three";
import { geo } from "../../engine/kit";
import { Clay, cachedClay, rigCat, type Joints, type V } from "./clay";
import { at, earGeo, eyes, mouth, pinned } from "./face";
import { spots } from "./spots";
import type { CatParts } from "./types";

const COATS = [
  {
    base: "#f5ad62",
    mark: "#dd8238",
    white: "#fff6e8",
    inner: "#ffb3b0",
    nose: "#ff8fa3",
    blush: "#ff9d8a",
    iris: undefined,
  },
  {
    base: "#453e4c",
    mark: "#453e4c",
    white: "#fdf6ee",
    inner: "#e79aa6",
    nose: "#ff8fa3",
    blush: "#ff9fae",
    iris: "#ffce54",
  },
  {
    base: "#c3beb9",
    mark: "#857f7c",
    white: "#f7f3ee",
    inner: "#f3aeb4",
    nose: "#ff8fa3",
    blush: "#ffa3ae",
    iris: undefined,
  },
];

const J: Joints = {
  y: 0.145,
  head: [0, 0.075, 0.075],
  legs: [
    [0.05, -0.035, 0.065],
    [0.055, -0.035, -0.075],
  ],
  ear: [0.095, 0.285, 0.085],
  tail: [0, 0.02, -0.12],
  step: 0.04,
};
const HEAD: V = [0, 0.185, 0.095];

function sculpt() {
  const c = new Clay();
  // A bean for a body, a big rice-cake head right on top of it.
  c.ball("body", [0, 0.0, -0.035], [0.098, 0.092, 0.115], 0);
  c.ball("body", [0, 0.02, 0.045], [0.08, 0.085, 0.075], 0.05);
  c.ball("head", HEAD, [0.165, 0.13, 0.135], 0.035);
  for (const s of [1, -1]) {
    c.ball("head", [s * 0.075, 0.145, 0.125], [0.09, 0.075, 0.09], 0.05);
    const [f, h] = s > 0 ? (["leg0", "leg2"] as const) : (["leg1", "leg3"] as const);
    c.limb(f, [s * 0.05, -0.035, 0.065], [s * 0.05, -0.108, 0.07], 0.036, 0.037, 0.03);
    c.limb(h, [s * 0.055, -0.03, -0.075], [s * 0.057, -0.108, -0.07], 0.046, 0.038, 0.035);
  }
  for (const s of [1, -1]) {
    // Paws a little ahead of the legs.
    c.ball(s > 0 ? "leg0" : "leg1", [s * 0.05, -0.114, 0.08], [0.037, 0.031, 0.042], 0.02);
    c.ball(s > 0 ? "leg2" : "leg3", [s * 0.057, -0.114, -0.062], [0.038, 0.031, 0.044], 0.02);
  }
  const t = J.tail;
  for (let i = 0; i < 5; i++) {
    const z = t[2] - i * J.step;
    c.limb(
      `tail${i as 0 | 1 | 2 | 3 | 4}`,
      [0, t[1], z],
      [0, t[1], z - J.step],
      0.031 + i * 0.0015,
      0.0325 + i * 0.0015,
      i ? 0.004 : 0.03,
    );
  }
  return c;
}

const ell = (x: number, y: number, z: number, c: V, r: V) =>
  1 - Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2]);

/** Size of the triangles, close up and far away (about 4x fewer). */
const NEAR = 0.0145;
const FAR = 0.029;

function dress(k: number, h: number) {
  const C = COATS[k];
  const c = sculpt().mesh(h, C.base);
  // Few, big markings.
  if (C.mark !== C.base) {
    const bar = (z0: number, w: number) => (x: number, y: number, z: number) =>
      Math.min(w - Math.abs(z - z0) - Math.abs(x) * 0.12, y - 0.015);
    for (const z of [0.0, -0.055, -0.108])
      c.paint(C.mark, (x, y, zz) => (y < 0.12 && zz < 0.03 && zz > -0.13 ? bar(z, 0.013)(x, y, zz) : -1));
    // Three strokes on the forehead.
    for (const s of [0, 1, -1])
      c.paint(C.mark, (x, y, z) =>
        y < 0.2 ? -1 : Math.min(0.0115 - Math.abs(x - s * 0.037), y - (s ? 0.262 : 0.25), z - 0.05),
      );
    // Rings on the tail.
    c.paint(C.mark, (_x, _y, z) => (z > -0.15 ? -1 : 0.012 - Math.abs(((z + 0.2 + 0.0245) % 0.049) + 0.0245)));
  }
  // White: muzzle and cheeks up between the eyes, bib and belly, socks, tail tip.
  c.paint(C.white, (x, y, z) =>
    z < 0.08
      ? -1
      : Math.max(
          ell(x, y, z, [0, 0.118, 0.2], [0.1, 0.062, 0.12]),
          y > 0.1 && y < 0.21 ? 0.017 - Math.abs(x) - Math.max(0, y - 0.16) * 0.3 : -1,
        ),
  );
  c.paint(C.white, (x, y, z) => (y > 0.1 || z < -0.13 ? -1 : ell(x, y, z, [0, -0.03, 0.08], [0.062, 0.1, 0.13])));
  c.paint(C.white, (_x, y) => -0.096 - y);
  c.paint(C.white, (_x, _y, z) => -0.288 - z);
  for (const s of [1, -1]) {
    const ear = s > 0 ? "ear0" : "ear1";
    const m = at([s * 0.092, 0.262, 0.08], [-0.08, s * 0.25, -s * 0.36]);
    c.piece(ear, earGeo(0.058, 0.092, 0.034, 0.55), k === 2 ? C.mark : C.base, m);
    c.piece(ear, earGeo(0.058, 0.092, 0.034, 0.55, true), C.inner, m);
    c.piece("head", geo.sphere(1, 10, 6), C.blush, pinned(c, s * 0.123, 0.132, [0.022, 0.014, 0.004]));
  }
  c.piece("head", geo.sphere(1, 8, 6), C.nose, pinned(c, 0, 0.152, [0.0135, 0.009, 0.007]));
  mouth(c, 0.136, 0.0125, 0.0032, "#4a2f2b");
  return c.finish(J.y);
}

/** Rice cake: as chibi as Momo, almost all head. */
/**
 * The cat: chibi like Momo, a big soft head on a bean of a body, stubby legs and a fat little tail.
 * One skinned mesh per coat (`clay.ts`), plus its eyes.
 */
export function buildCat(root: THREE.Group, coat: number): CatParts {
  const k = coat % COATS.length;
  const C = COATS[k];
  const j = rigCat(
    root,
    J,
    cachedClay(`mochi${k}`, () => ({ near: dress(k, NEAR), far: dress(k, FAR) })),
  );
  const clay = sculpt();
  return {
    ...j,
    ...eyes(clay, j.head, J.head, {
      x: 0.077,
      y: 0.172,
      rx: C.iris ? 0.026 : 0.022,
      ry: C.iris ? 0.03 : 0.029,
      iris: C.iris,
      pupil: [0.62, 0.8],
      dark: "#33211f",
      shine: 0.0085,
      arc: [0.024, 0.0065],
      lash: k === 1 ? "#ffe9c9" : "#33211f",
    }),
    spots: spots(j.body, j.head, {
      headTop: [0, 0.24, 0.01],
      face: [0, 0.1, 0.1],
      chin: [0, 0.0, 0.12, 2.6],
      neck: [0, 0.11, 0.0],
      back: [0, 0.095, -0.04],
      rump: [0, 0.085, -0.11],
      belly: [0, -0.09, 0.0, Math.PI],
    }),
    pose: {
      y: J.y,
      head: J.head,
      swing: 0.62,
      sit: {
        drop: 0.018,
        back: 0,
        pitch: -0.5,
        front: 0.46,
        frontLen: 1.12,
        hind: -0.75,
        hindLen: 0.95,
        splay: 0.28,
        head: 0.47,
        headShift: [-0.005, 0.01],
      },
      tail: { stand: -0.35, sit: 0.45, bend: 0.22, sitBend: 0.05, wrap: 0.42 },
      nap: {
        y: 0.09,
        scale: [1.1, 0.95, 0.96],
        front: [-1.08, 0.2, 0.8],
        hind: [-1.15, -0.15, 0.7],
        head: [0.012, 0.0, 0.1],
        headTurn: [-0.04, -0.3, 0.12],
        tail: { turn: [0.2, 0.3, 0.4, 0.6, 0.6], pitch: [-0.75, 0, 0, 0.7, 0] },
      },
      flop: { y: 0.11, leg: 0.5, head: -1.0, headUp: 0.05 },
    },
  };
}
