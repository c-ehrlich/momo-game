import { geo } from "../../engine/kit";
import { Clay, cachedClay, rigCat, type Joints, type V } from "./clay";
import { at, earGeo, eyes, mouth, pinned, whiskers } from "./face";
import { spots } from "./spots";
import type { CatModel } from "./types";

const COATS = [
  {
    base: "#efa45c",
    mark: "#c96f2e",
    white: "#fff4e4",
    inner: "#f4b7a4",
    nose: "#ef8a86",
    iris: "#a9c94f",
    line: "#5a3320",
  },
  {
    base: "#3f3945",
    mark: "#3f3945",
    white: "#fdf6ee",
    inner: "#a97b86",
    nose: "#e58f97",
    iris: "#f2c545",
    line: "#1f1a22",
  },
  {
    base: "#b7b0a8",
    mark: "#6f6862",
    white: "#efeae2",
    inner: "#dba7a4",
    nose: "#d98484",
    iris: "#8fc3a0",
    line: "#3b3533",
  },
];

const J: Joints = {
  y: 0.235,
  head: [0, 0.085, 0.175],
  legs: [
    [0.042, -0.03, 0.1],
    [0.042, -0.02, -0.115],
  ],
  ear: [0.05, 0.195, 0.19],
  tail: [0, 0.035, -0.185],
  step: 0.068,
};
const HEAD: V = [0, 0.14, 0.2];

function sculpt() {
  const c = new Clay();
  // Deep chest, tucked waist, round haunches, and a neck that carries the head forward.
  c.ball("body", [0, 0, 0.065], [0.066, 0.08, 0.115], 0);
  c.limb("body", [0, 0.012, 0.04], [0, 0.012, -0.11], 0.062, 0.06, 0.03);
  c.ball("body", [0, 0.002, -0.118], [0.066, 0.075, 0.08], 0.03);
  c.limb("body", [0, 0.025, 0.12], [0, 0.09, 0.17], 0.056, 0.05, 0.03);
  c.ball("head", HEAD, [0.084, 0.072, 0.076], 0.025);
  c.ball("head", [0, 0.118, 0.262], [0.036, 0.026, 0.03], 0.03);
  for (const s of [1, -1]) {
    c.ball("head", [s * 0.038, 0.12, 0.222], [0.046, 0.036, 0.042], 0.025);
    const f = s > 0 ? "leg0" : "leg1";
    const h = s > 0 ? "leg2" : "leg3";
    c.limb(f, [s * 0.042, -0.025, 0.1], [s * 0.04, -0.2, 0.1], 0.034, 0.0215, 0.025);
    c.ball(f, [s * 0.04, -0.212, 0.112], [0.026, 0.023, 0.034], 0.015);
    // Thigh, hock and foot: what makes it read as a cat from the side.
    c.limb(h, [s * 0.044, -0.015, -0.112], [s * 0.05, -0.085, -0.1], 0.056, 0.036, 0.025);
    c.limb(h, [s * 0.05, -0.085, -0.1], [s * 0.046, -0.145, -0.145], 0.034, 0.022, 0.015);
    c.limb(h, [s * 0.046, -0.145, -0.145], [s * 0.044, -0.208, -0.13], 0.022, 0.021, 0.012);
    c.ball(h, [s * 0.044, -0.213, -0.118], [0.025, 0.022, 0.034], 0.015);
  }
  const [, ty, tz] = J.tail;
  for (let i = 0; i < 5; i++)
    c.limb(
      `tail${i as 0 | 1 | 2 | 3 | 4}`,
      [0, ty, tz - i * J.step + (i ? 0 : 0.03)],
      [0, ty, tz - (i + 1) * J.step],
      0.025 - i * 0.0014,
      0.0236 - i * 0.0014,
      i ? 0.004 : 0.03,
    );
  return c;
}

const ell = (x: number, y: number, z: number, c: V, r: V) =>
  (1 - Math.hypot((x - c[0]) / r[0], (y - c[1]) / r[1], (z - c[2]) / r[2])) * Math.min(...r);

function dress(k: number) {
  const C = COATS[k];
  const c = sculpt().mesh(0.0135, C.base);
  if (C.mark !== C.base) {
    // Mackerel stripes: ribs down the flanks that taper to points, a line along the spine.
    c.paint(C.mark, (x, y, z) => {
      if (z > 0.135 || z < J.tail[2] || y < -0.14) return -1;
      const lean = z + Math.abs(x) * 0.25 - y * 0.12;
      const taper = Math.min(1, (y + 0.075) / 0.11);
      const rib = (0.0165 * taper - Math.abs(((((lean + 0.2) % 0.052) + 0.052) % 0.052) - 0.026)) / 1.5;
      return Math.max(rib, y > 0.04 ? 0.012 - Math.abs(x) : -1);
    });
    // Rings on the tail and bars on the legs.
    c.paint(C.mark, (_x, _y, z) => (z > J.tail[2] - 0.02 ? -1 : 0.012 - Math.abs((-z % 0.05) - 0.025)));
    c.paint(C.mark, (x, y, z) => {
      if (y > -0.09 || y < -0.19) return -1;
      const front = z > 0;
      return Math.min(
        0.009 - Math.abs(((((y + (front ? 0 : 0.012)) % 0.042) + 0.042) % 0.042) - 0.021),
        Math.abs(x) - 0.03,
      );
    });
    c.refine((_x, y, z) => y > 0.095 && z > 0.12 && z < 0.24);
    // The tabby's M, and a stroke back from each eye.
    for (const s of [0.0135, 0.036, -0.0135, -0.036])
      c.paint(C.mark, (x, y, z) => {
        if (y < 0.17) return -1;
        const cx = s * (1 + (z < 0.2 ? 0.1 : 0));
        return Math.min(0.0062 - Math.abs(x - cx), y - (Math.abs(s) > 0.02 ? 0.182 : 0.172), z - 0.13);
      });
    for (const d of [0, 0.03])
      c.paint(C.mark, (_x, y, z) =>
        z > 0.232 || z < 0.13 || y < 0.07
          ? -1
          : 0.0068 * Math.min(1, (0.236 - z) * 40) - Math.abs(y - 0.138 + d + (0.225 - z) * 0.28),
      );
  }
  // White muzzle and chin, bib, socks, tail tip.
  c.paint(C.white, (x, y, z) =>
    z < 0.2
      ? -1
      : Math.max(
          ell(x, y, z, [0, 0.107, 0.26], [0.052, 0.03, 0.07]),
          k === 2 ? -1 : y > 0.11 && y < 0.18 ? 0.0085 - Math.abs(x) - (y - 0.12) * 0.12 : -1,
        ),
  );
  c.paint(C.white, (x, y, z) => (z < 0.06 || y > 0.1 ? -1 : ell(x, y, z, [0, 0.0, 0.17], [0.042, 0.095, 0.085])));
  if (k !== 2) {
    c.paint(C.white, (_x, y) => -0.178 - y);
    c.paint(C.white, (_x, _y, z) => J.tail[2] - 4.35 * J.step - z);
  }
  const shape = [0.043, 0.08, 0.03, 0.2] as const;
  for (const s of [1, -1]) {
    const ear = s > 0 ? "ear0" : "ear1";
    const m = at([s * 0.05, 0.186, 0.185], [-0.1, s * 0.42, -s * 0.26]);
    c.piece(ear, earGeo(...shape), C.base, m);
    c.piece(ear, earGeo(...shape, true), C.inner, m);
  }
  c.piece("head", geo.sphere(1, 8, 6), C.nose, pinned(c, 0, 0.129, [0.0105, 0.0072, 0.006]));
  mouth(c, 0.116, 0.0085, 0.0019, C.line);
  whiskers(c, 0.03, 0.115, 0.075, 0.0016, C.white, 2, 0.24);
  return c.finish(J.y, 0.01);
}

/** Street cat: a real cat's build, drawn in clean lines. */
export const alley: CatModel = {
  id: "alley",
  name: "Alley",
  about: "A street cat with a real cat's build: long back, haunches, muzzle, whiskers, tabby stripes, green eyes.",
  build(root, coat) {
    const k = coat % COATS.length;
    const C = COATS[k];
    const j = rigCat(
      root,
      J,
      cachedClay(`alley${k}`, () => dress(k)),
    );
    return {
      ...j,
      ...eyes(sculpt(), j.head, J.head, {
        x: 0.036,
        y: 0.151,
        rx: 0.0185,
        ry: 0.0175,
        tilt: -0.32,
        flat: 0.45,
        iris: C.iris,
        pupil: [0.5, 0.92],
        liner: C.line,
        dark: "#1f1716",
        shine: 0.0045,
        arc: [0.0165, 0.0045],
        lash: k === 1 ? "#ffe9c9" : C.line,
      }),
      spots: spots(j.body, j.head, {
        headTop: [0, 0.125, 0.015],
        face: [0, 0.055, 0.07],
        chin: [0, 0.008, 0.08, 2.6],
        neck: [0, 0.115, 0.115],
        back: [0, 0.078, 0.0],
        rump: [0, 0.075, -0.14],
        belly: [0, -0.075, 0.03, Math.PI],
      }),
      pose: {
        y: J.y,
        head: J.head,
        swing: 0.5,
        sit: {
          drop: 0.076,
          back: 0,
          pitch: -0.82,
          front: 0.82,
          frontLen: 1,
          hind: -0.62,
          hindLen: 0.6,
          splay: 0.14,
          head: 0.8,
          headShift: [0, -0.012],
        },
        tail: { stand: 0.15, sit: 0.68, bend: 0.2, sitBend: 0.02, wrap: 0.5 },
        nap: {
          y: 0.078,
          scale: [1.22, 1.02, 0.86],
          front: [-1.25, 0.16, 0.6],
          hind: [-1.45, -0.12, 0.5],
          head: [0.012, 0.0, 0.165],
          headTurn: [0.2, -0.35, 0.16],
          tail: { turn: [0.15, 0.3, 0.7, 0.75, 0.6], pitch: [-0.75, 0, 0.7, 0.05, 0] },
        },
        flop: { y: 0.084, leg: 0.5, head: -1.3, headUp: 0.01 },
      },
    };
  },
};
