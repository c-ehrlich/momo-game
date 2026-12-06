import * as THREE from "three";
import { geo, glows, m4, mat, part, seeded } from "../../../engine/kit";
import { C, M } from "./palette";
import { Repeats, frontProfile, leafGeo, lowCyl, sideProfile, withRepeats, yx } from "./shapes";
import { signFace } from "./street";
import { solid, solidAlongZ } from "../../../engine/solids";

/** Buildings and structures of the Bangkok kit. Each faces +z. */

export type ShopFront = "gate" | "shutter" | "open";
export type Awning = "orange" | "teal" | null;

export interface ShophouseOpts {
  /** Facade color (one of `SHOP_WALLS`, or any). */
  wall?: string;
  front?: ShopFront;
  awning?: Awning;
  /** Upstairs window shutters. */
  shutters?: string;
  /** Sign over the shop: background, glyph color and a seed for the glyphs; null = none. */
  sign?: { bg: string; fg: string; seed: number } | null;
  /** A little balcony with balusters upstairs. */
  balcony?: boolean;
  /** A blue water tank on the roof. */
  tank?: boolean;
  /** Seed for the goods in an open shop. */
  seed?: number;
}

export const SHOP_W = 4;
export const SHOP_D = 6;
export const SHOP_H = 7.1;
const F1 = 3.4;

export const SHOP_WALLS = [C.wallCream, C.wallMustard, C.wallMint, C.wallPeach, C.wallPink, C.sand];
const GOODS = [C.marigold, C.btsRed, C.potBlue, C.leafLight, C.signPink, C.white, C.tukYellow];

/**
 * Shophouse module (ตึกแถว): two floors, 4 m wide and 6 m deep, origin at the bottom middle of the
 * front face (so modules tile along x at 4 m). Shop on the ground floor behind a folding gate, a
 * roller shutter or open with goods; a sign; a striped or teal awning; shuttered windows upstairs
 * with an AC unit underneath. Pass one `Repeats` (and its `origin`) to share AC units and balusters
 * across a row: see `shophouseRow`.
 */
export function shophouse(o: ShophouseOpts = {}, rep?: Repeats) {
  const g = new THREE.Group();
  const W = SHOP_W;
  const H = SHOP_H;
  const wall = M.wall(o.wall ?? C.wallCream);
  const trim = M.trim();
  const front = o.front ?? "shutter";
  part(g, geo.box(W - 0.02, H, SHOP_D), wall, 0, H / 2, -SHOP_D / 2);
  for (const s of [-1, 1]) part(g, geo.box(0.12, H, 0.14), trim, s * (W / 2 - 0.06), H / 2, 0.07);
  part(g, geo.box(W, 0.18, 0.26), trim, 0, F1, 0.1);
  part(g, geo.box(W, 0.14, 0.32), trim, 0, H - 0.55, 0.1);
  part(g, geo.box(W, 0.1, 0.2), trim, 0, H + 0.02, 0.0);

  // Ground floor: a dark shop interior behind the front.
  const ow = W - 0.5;
  part(g, geo.box(ow, 2.85, 0.04), mat("#2e2622", { rough: 0.9 }), 0, 1.43, 0.02, { shadow: false });
  if (front === "shutter") {
    part(g, geo.box(ow, 2.6, 0.05), M.tin(), 0, 1.3, 0.05);
    for (let i = 0; i < 8; i++)
      part(g, geo.box(ow, 0.035, 0.03), M.steel(), 0, 0.25 + i * 0.32, 0.085, { shadow: false });
    part(g, geo.box(ow + 0.1, 0.3, 0.3), M.tin(), 0, 2.72, 0.15);
  } else {
    // Light strip and goods on shelves (seen through the gate, or open to the street).
    part(g, geo.box(ow - 0.2, 0.06, 0.06), M.lamp(), 0, 2.7, 0.08, { shadow: false });
    const rnd = seeded(o.seed ?? 7);
    for (const y of [0.55, 1.25]) {
      part(g, geo.box(ow - 0.3, 0.04, 0.4), M.teak(), 0, y - 0.2, 0.22, { shadow: false });
      for (let i = 0; i < 5; i++)
        part(
          g,
          geo.box(0.42, 0.34, 0.3),
          mat(GOODS[Math.floor(rnd() * GOODS.length)]),
          -ow / 2 + 0.45 + i * ((ow - 0.9) / 4),
          y,
          0.22,
          {
            shadow: false,
          },
        );
    }
    if (front === "gate") {
      const gate = M.gateBlue();
      for (let i = 0; i <= 10; i++)
        part(g, geo.box(0.035, 2.6, 0.035), gate, -ow / 2 + (i * ow) / 10, 1.3, 0.42, { shadow: false });
      for (const y of [0.08, 2.6]) part(g, geo.box(ow, 0.06, 0.06), gate, 0, y, 0.42);
    }
  }
  // Sign over the shop, then the awning just under it.
  if (o.sign !== null) {
    const sg = o.sign ?? { bg: "#fff3d8", fg: C.btsRed, seed: 1 };
    part(g, geo.box(W - 0.6, 0.5, 0.06), M.darkSteel(), 0, 3.07, 0.1);
    part(
      g,
      new THREE.PlaneGeometry(W - 0.66, 0.44),
      signFace(sg.bg, sg.fg, sg.seed, (W - 0.66) / 0.44, 6),
      0,
      3.07,
      0.135,
      {
        shadow: false,
      },
    );
  }
  if (o.awning) {
    const tilt = 0.38;
    const len = 1.3;
    const y = 2.84 - (Math.sin(tilt) * len) / 2;
    const z = (Math.cos(tilt) * len) / 2 + 0.05;
    if (o.awning === "orange") {
      const n = 9;
      const sw = (W - 0.3) / n;
      for (let i = 0; i < n; i++) {
        const c = i % 2 ? M.cloth(C.awningCream) : M.cloth(C.awningOrange);
        part(g, geo.box(sw, 0.04, len), c, -(W - 0.3) / 2 + sw * (i + 0.5), y, z, { rx: tilt });
      }
      part(
        g,
        geo.box(W - 0.3, 0.2, 0.03),
        M.cloth(C.awningOrange),
        0,
        2.84 - Math.sin(tilt) * len - 0.09,
        Math.cos(tilt) * len + 0.05,
        {
          shadow: false,
        },
      );
    } else {
      part(g, geo.box(W - 0.3, 0.04, len), M.cloth(C.awningTeal), 0, y, z, { rx: tilt });
      part(
        g,
        geo.box(W - 0.3, 0.2, 0.03),
        M.cloth(C.awningTeal),
        0,
        2.84 - Math.sin(tilt) * len - 0.09,
        Math.cos(tilt) * len + 0.05,
        {
          shadow: false,
        },
      );
    }
  }

  // Upstairs: two shuttered windows, a cornice over each.
  const shutter = M.paint(o.shutters ?? C.teal);
  shutter.userData.grime = 1.4;
  for (const s of [-1, 1]) {
    const x = s * 0.95;
    part(g, geo.box(1.1, 1.75, 0.08), trim, x, 5.0, 0.04);
    part(g, geo.box(0.9, 1.5, 0.06), M.litGlass(), x, 5.0, 0.07, { shadow: false });
    part(g, geo.box(1.3, 0.12, 0.2), trim, x, 5.98, 0.1);
    for (const t of [-1, 1]) part(g, geo.box(0.42, 1.5, 0.04), shutter, x + t * 0.69, 5.0, 0.09, { shadow: false });
  }
  withRepeats(g, rep, (r) => {
    // AC unit under the right window, on a bracket.
    r.add(
      "ac",
      () => geo.box(0.8, 0.52, 0.3),
      () => mat("#d8d6cf", { rough: 0.6 }),
      m4(0.95, 3.85, 0.25),
    );
    r.add(
      "acFan",
      () => lowCyl(0.18, 0.18, 0.02, 8),
      M.charcoal,
      m4(1.05, 3.85, 0.41, 0, 1, 1, 1, Math.PI / 2),
      undefined,
      false,
    );
    if (o.balcony) {
      for (let i = 0; i < 9; i++)
        r.add("baluster", () => lowCyl(0.035, 0.035, 0.7, 4), M.trim, m4(-1.6 + i * 0.25, 3.92, 0.68));
    }
  });
  if (o.balcony) {
    part(g, geo.box(2.3, 0.12, 0.75), trim, -0.95, 3.53, 0.38);
    part(g, geo.box(2.3, 0.08, 0.1), trim, -0.95, 4.3, 0.7);
  }
  if (o.tank) {
    part(g, lowCyl(0.55, 0.55, 1.1, 8), M.plastic(C.potBlue), -1.0, H + 0.62, -3.5);
    part(g, geo.box(1.3, 0.12, 1.3), M.concrete(), -1.0, H + 0.06, -3.5);
  }
  // The whole block, out to the gate and the goods in an open front.
  solid(g, 0, H / 2, -SHOP_D / 2 + 0.22, W, H, SHOP_D + 0.44);
  return g;
}

/**
 * A row of `n` shophouse modules along x, centered on x = 0, fronts on z = 0. Facades, fronts,
 * awnings and signs vary by `seed`; `pick` can override any module. AC units and balusters of the
 * whole row are instanced together.
 */
export function shophouseRow(n: number, seed = 1, pick?: (i: number) => ShophouseOpts) {
  const g = new THREE.Group();
  const rnd = seeded(seed);
  const rep = new Repeats();
  const fronts: ShopFront[] = ["shutter", "gate", "open"];
  const awnings: Awning[] = ["orange", "teal", null, "orange"];
  const signs = [
    { bg: "#fff3d8", fg: C.btsRed },
    { bg: C.signPink, fg: "#ffffff" },
    { bg: "#ffe08a", fg: C.btsBlue },
    { bg: C.teal, fg: "#fff3d8" },
  ];
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * SHOP_W;
    const k = Math.floor(rnd() * 1000);
    const o: ShophouseOpts = {
      wall: SHOP_WALLS[(seed + i * 2 + (k % 2)) % SHOP_WALLS.length],
      front: fronts[(i + k) % fronts.length],
      awning: awnings[(i + seed) % awnings.length],
      shutters: [C.teal, C.deepTeal, C.teakDark, C.gateBlue][k % 4],
      sign: { ...signs[(i + k) % signs.length], seed: k },
      balcony: k % 3 === 0,
      tank: k % 4 === 1,
      seed: k,
      ...pick?.(i),
    };
    rep.origin.makeTranslation(x, 0, 0);
    const m = shophouse(o, rep);
    m.position.x = x;
    g.add(m);
  }
  rep.flush(g);
  return g;
}

/**
 * Timber house on stilts (บ้านริมคลอง): weathered teak walls with battens, a rusty corrugated gable
 * roof, a veranda with a railing and a lean-to, potted plants, and steps down to a little landing at
 * water level. The floor is 1.5 m up; water is expected at y ≈ 0. 5 m wide.
 */
export function stiltHouse(rep?: Repeats) {
  const g = new THREE.Group();
  const W = 5;
  const D = 4;
  const FY = 1.5;
  const WH = 2.3;
  const teak = M.teak();
  const dark = M.teakDark();
  const light = M.teakLight();
  const VZ = D / 2 + 1.4;
  withRepeats(g, rep, (r) => {
    for (const x of [-2.3, 0, 2.3])
      for (const z of [-1.8, 0.2, 2.2, VZ - 0.1])
        r.add("stilt", () => lowCyl(0.08, 0.1, FY + 0.6, 5), M.teakDark, m4(x, (FY - 0.6) / 2, z));
  });
  part(g, geo.box(W + 0.2, 0.14, VZ + D / 2), light, 0, FY, (VZ - D / 2) / 2);
  part(g, geo.box(W, WH, D), teak, 0, FY + WH / 2, 0);
  for (let i = 0; i < 8; i++)
    part(g, geo.box(0.07, WH, 0.04), dark, -W / 2 + 0.2 + (i * (W - 0.4)) / 7, FY + WH / 2, D / 2 + 0.02, {
      shadow: false,
    });
  part(g, geo.box(0.85, 1.85, 0.06), mat("#2b211c"), -1.2, FY + 0.95, D / 2 + 0.04, { shadow: false });
  part(g, geo.box(1.1, 0.8, 0.06), M.litGlass(), 1.05, FY + 1.35, D / 2 + 0.04, { shadow: false });
  for (const s of [-1, 1])
    part(g, geo.box(0.5, 0.85, 0.04), light, 1.05 + s * 0.85, FY + 1.35, D / 2 + 0.07, { shadow: false });
  // Gable attic and the rusty roof.
  const RH = 1.3;
  const top = FY + WH;
  part(
    g,
    sideProfile(
      [
        [-D / 2, 0],
        [D / 2, 0],
        [0, RH],
      ],
      W,
    ),
    dark,
    0,
    top,
    0,
  );
  const slope = Math.atan2(RH, D / 2);
  const run = Math.hypot(RH, D / 2) + 0.5;
  for (const s of [-1, 1])
    part(g, geo.box(W + 0.7, 0.06, run), M.rust(), 0, top + RH / 2 + 0.06, s * (D / 4 + 0.22), { rx: s * slope });
  part(g, geo.box(W + 0.75, 0.1, 0.16), M.rustDark(), 0, top + RH + 0.04, 0);
  // Veranda: lean-to roof on two posts, a railing, plants.
  part(g, geo.box(W + 0.4, 0.05, 1.7), M.rust(), 0, top - 0.25, D / 2 + 0.8, { rx: 0.2 });
  for (const x of [-2.4, 2.4]) part(g, geo.box(0.1, WH - 0.35, 0.1), dark, x, FY + (WH - 0.35) / 2, VZ - 0.1);
  part(g, geo.box(W - 1.4, 0.07, 0.07), light, -0.7, FY + 0.85, VZ - 0.08);
  withRepeats(g, rep, (r) => {
    for (let i = 0; i < 7; i++)
      r.add("rail", () => geo.box(0.05, 0.8, 0.05), M.teakLight, m4(-2.4 + i * 0.56, FY + 0.45, VZ - 0.08));
    for (const [x, n] of [
      [-1.6, 5],
      [0.2, 4],
    ] as const) {
      for (let i = 0; i < n; i++)
        r.add(
          "vleaf",
          () => leafGeo(0.55, 0.24),
          () => M.leaf("#ffffff"),
          yx(x, FY + 0.45, D / 2 + 0.6, (i / n) * Math.PI * 2, -0.7),
          [C.leaf, C.leafDark, C.leafLight][i % 3],
        );
    }
  });
  for (const x of [-1.6, 0.2]) part(g, lowCyl(0.2, 0.15, 0.36, 8), M.wall(C.terracotta), x, FY + 0.25, D / 2 + 0.6);
  // Steps down to a landing at the water.
  const SX = 1.75;
  const steps: [number, number][] = [[VZ, FY]];
  const n = 6;
  for (let i = 0; i < n; i++) {
    const z = VZ + (i + 1) * 0.3;
    const y = FY - ((i + 1) * (FY - 0.2)) / n;
    steps.push([z - 0.3, y], [z, y]);
  }
  steps.push([VZ + n * 0.3, 0.05], [VZ + 0.3, FY - 0.6]);
  part(g, sideProfile(steps, 1.0), light, SX, 0, 0);
  part(g, geo.box(1.8, 0.1, 1.3), light, SX, 0.2, VZ + n * 0.3 + 0.6);
  for (const [x, z] of [
    [SX - 0.8, VZ + n * 0.3 + 0.05],
    [SX + 0.8, VZ + n * 0.3 + 0.05],
    [SX - 0.8, VZ + n * 0.3 + 1.2],
    [SX + 0.8, VZ + n * 0.3 + 1.2],
  ])
    part(g, lowCyl(0.06, 0.06, 0.9, 5), dark, x, 0.1, z);
  // The house down to the water, a walkable veranda floor, its rail (open where the steps arrive),
  // posts and pots, then the steps and the landing at the water.
  solid(g, 0, (top + RH) / 2, 0, W, top + RH, D);
  solid(g, 0, (FY + 0.07) / 2, (D / 2 + VZ) / 2, W + 0.2, FY + 0.07, VZ - D / 2);
  solid(g, -0.7, FY + 0.95, VZ - 0.08, W - 1.4, 1.9, 0.1);
  for (const x of [-2.4, 2.4]) solid(g, x, FY + (WH - 0.35) / 2, VZ - 0.1, 0.12, WH - 0.35, 0.12);
  for (const x of [-1.6, 0.2]) solid(g, x, FY + 0.3, D / 2 + 0.6, 0.45, 0.6, 0.45);
  solidAlongZ(g, SX, 1.0, [VZ, FY + 0.07], [VZ + n * 0.3, 0.25], 0.3);
  solid(g, SX, 0.125, VZ + n * 0.3 + 0.6, 1.8, 0.25, 1.3);
  return g;
}

/**
 * Covered station stairs: a concrete flight of 16 steps with yellow nosings, blue railings, a
 * landing on two pillars at 3.2 m and a sloped tin roof on steel posts. The foot is at z = +2.4;
 * the flight rises toward −z.
 */
export function stationStairs(rep?: Repeats) {
  const g = new THREE.Group();
  const N = 16;
  const RISE = 0.2;
  const RUN = 0.3;
  const Z0 = 2.4;
  const W = 2.0;
  const TOP = N * RISE;
  const pts: [number, number][] = [[Z0, 0]];
  for (let i = 0; i < N; i++) pts.push([Z0 - i * RUN, (i + 1) * RISE], [Z0 - (i + 1) * RUN, (i + 1) * RISE]);
  pts.push([Z0 - N * RUN, TOP - 0.45], [Z0 - 0.6, 0]);
  part(g, sideProfile(pts, W), M.concrete());
  withRepeats(g, rep, (r) => {
    for (let i = 0; i < N; i++)
      r.add(
        "nosing",
        () => geo.box(W, 0.025, 0.07),
        () => mat(C.tukYellow, { rough: 0.6 }),
        m4(0, (i + 1) * RISE + 0.012, Z0 - i * RUN - 0.035),
        undefined,
        false,
      );
    // Balusters along both sides of the flight.
    for (const s of [-1, 1])
      for (let i = 1; i < N; i += 3)
        r.add(
          "stairBar",
          () => geo.box(0.04, 0.95, 0.04),
          M.gateBlue,
          m4(s * (W / 2 - 0.03), (i + 1) * RISE + 0.47, Z0 - i * RUN - 0.15),
        );
  });
  const slope = Math.atan2(RISE, RUN);
  const len = Math.hypot(N * RISE, N * RUN);
  const midZ = Z0 - (N * RUN) / 2;
  for (const s of [-1, 1])
    part(g, geo.box(0.06, 0.06, len), M.gateBlue(), s * (W / 2 - 0.03), TOP / 2 + 0.98, midZ - 0.15, { rx: slope });
  // Landing on pillars, with a railing round the back.
  const LZ = Z0 - N * RUN - 1.1;
  part(g, geo.box(W + 0.6, 0.3, 2.2), M.concrete(), 0, TOP - 0.15, LZ);
  for (const s of [-1, 1])
    part(g, geo.box(0.42, TOP - 0.3, 0.42), M.dampConcrete(), s * 1.0, (TOP - 0.3) / 2, LZ - 0.6);
  part(g, geo.box(W + 0.6, 0.06, 0.06), M.gateBlue(), 0, TOP + 0.95, LZ - 1.08);
  for (const s of [-1, 1]) part(g, geo.box(0.06, 0.06, 1.0), M.gateBlue(), s * (W / 2 + 0.28), TOP + 0.95, LZ - 0.55);
  // Roof: sloped over the flight, flat over the landing, blue fascia, posts, lights.
  const RO = 2.6;
  part(g, geo.box(W + 0.8, 0.06, len + 0.4), M.tinBlue(), 0, TOP / 2 + RO, midZ, { rx: slope });
  part(g, geo.box(W + 0.8, 0.06, 2.4), M.tinBlue(), 0, TOP + RO - 0.1, LZ);
  part(g, geo.box(0.5, 0.14, len + 0.4), M.tinBlue(), 0, TOP / 2 + RO + 0.08, midZ, { rx: slope });
  part(g, geo.box(0.5, 0.14, 2.4), M.tinBlue(), 0, TOP + RO + 0.02, LZ);
  for (const s of [-1, 1]) {
    part(g, geo.box(0.06, 0.3, len + 0.4), M.gateBlue(), s * (W / 2 + 0.4), TOP / 2 + RO - 0.12, midZ, { rx: slope });
    part(g, geo.box(0.06, 0.3, 2.4), M.gateBlue(), s * (W / 2 + 0.4), TOP + RO - 0.22, LZ);
  }
  part(g, geo.box(W + 0.86, 0.3, 0.06), M.gateBlue(), 0, TOP + RO - 0.22, LZ - 1.2);
  for (const [z, y] of [
    [Z0 - 0.75, 0.6],
    [Z0 - 3.15, 2.2],
    [LZ - 1.0, TOP],
  ] as const)
    for (const s of [-1, 1]) {
      const landing = z < Z0 - N * RUN;
      const h = (landing ? TOP + RO - 0.1 : TOP / 2 + RO - (z - midZ) * Math.tan(slope)) - y;
      part(g, geo.box(0.07, h, 0.07), M.steel(), s * (landing ? W / 2 + 0.2 : W / 2 - 0.06), y + h / 2, z);
    }
  for (const z of [Z0 - 1.5, Z0 - 3.8])
    part(g, geo.box(0.6, 0.05, 0.12), M.lamp(), 0, TOP / 2 + RO - 0.07 - (z - midZ) * Math.tan(slope), z, {
      shadow: false,
    });
  // The flight as one ramp through the backs of the treads, rails as walls beside it, the landing,
  // its pillars and its rails. The roof is overhead.
  const foot = [Z0, 0] as const;
  const head = [Z0 - N * RUN, TOP] as const;
  solidAlongZ(g, 0, W, foot, head, 0.45);
  for (const s of [-1, 1]) solidAlongZ(g, s * (W / 2 - 0.03), 0.08, foot, head, 0, 1.9);
  solid(g, 0, TOP - 0.15, LZ, W + 0.6, 0.3, 2.2);
  for (const s of [-1, 1]) solid(g, s * 1.0, (TOP - 0.3) / 2, LZ - 0.6, 0.42, TOP - 0.3, 0.42);
  solid(g, 0, TOP + 0.95, LZ - 1.08, W + 0.6, 1.9, 0.1);
  for (const s of [-1, 1]) solid(g, s * (W / 2 + 0.28), TOP + 0.95, LZ - 0.55, 0.1, 1.9, 1.0);
  return g;
}

/**
 * Low concrete footbridge over a khlong: one arched deck with ramps, end piers going down into the
 * water, and a post-and-rail parapet. Spans z from −4.2 to 4.2 (walk along z); deck 1.8 m wide,
 * 1 m high in the middle.
 */
export function footbridge(rep?: Repeats) {
  const g = new THREE.Group();
  const top: [number, number][] = [
    [4.2, 0.15],
    [2.6, 0.75],
    [1.0, 1.0],
    [-1.0, 1.0],
    [-2.6, 0.75],
    [-4.2, 0.15],
  ];
  const prof: [number, number][] = [
    [-4.2, -0.6],
    [-2.8, -0.6],
    [-2.8, 0.15],
    [-2.0, 0.45],
    [-1.0, 0.62],
    [0, 0.66],
    [1.0, 0.62],
    [2.0, 0.45],
    [2.8, 0.15],
    [2.8, -0.6],
    [4.2, -0.6],
    ...top,
  ];
  const W = 1.8;
  part(g, sideProfile(prof, W), M.dampConcrete());
  withRepeats(g, rep, (r) => {
    for (const s of [-1, 1])
      for (const [z, y] of top)
        r.add("bridgePost", () => geo.box(0.14, 0.75, 0.14), M.concrete, m4(s * (W / 2 - 0.07), y + 0.37, z));
  });
  for (const s of [-1, 1])
    for (let i = 0; i < top.length - 1; i++) {
      const [z0, y0] = top[i];
      const [z1, y1] = top[i + 1];
      const L = Math.hypot(z1 - z0, y1 - y0);
      part(g, geo.box(0.12, 0.1, L + 0.1), M.concrete(), s * (W / 2 - 0.07), (y0 + y1) / 2 + 0.75, (z0 + z1) / 2, {
        rx: Math.atan2(y1 - y0, z0 - z1),
      });
    }
  // The deck, one slab per stretch of the arch, and a parapet wall along each side.
  for (let i = 0; i < top.length - 1; i++) {
    solidAlongZ(g, 0, W, top[i], top[i + 1], 0.4);
    for (const s of [-1, 1]) solidAlongZ(g, s * (W / 2 - 0.07), 0.14, top[i], top[i + 1], 0, 1.9);
  }
  return g;
}

/** Height of the Skytrain rails above the street on `viaduct`. */
export const RAIL_Y = 7.42;

/**
 * One Skytrain viaduct segment (single track) and its pier: a concrete box girder with parapets,
 * rails, and a hammerhead pier in the middle. `len` along z, deck at 7 m.
 */
export function viaduct(len = 20) {
  const g = new THREE.Group();
  const DY = 7.0;
  part(
    g,
    frontProfile(
      [
        [-1.6, -1.1],
        [1.6, -1.1],
        [2.6, -0.2],
        [2.6, 0.9],
        [2.35, 0.9],
        [2.35, 0.3],
        [-2.35, 0.3],
        [-2.35, 0.9],
        [-2.6, 0.9],
        [-2.6, -0.2],
      ],
      len,
    ),
    M.concrete(),
    0,
    DY,
    0,
  );
  part(g, geo.box(2.4, 0.08, len), M.charcoal(), 0, DY + 0.34, 0, { shadow: false });
  for (const s of [-1, 1]) part(g, geo.box(0.08, 0.1, len), M.steel(), s * 0.72, DY + 0.42, 0, { shadow: false });
  part(g, geo.box(2.6, 0.3, 2.6), M.dampConcrete(), 0, 0.15, 0);
  part(g, lowCyl(0.9, 1.05, 4.9, 8), M.dampConcrete(), 0, 0.3 + 2.45, 0);
  part(
    g,
    frontProfile(
      [
        [-1.0, 0],
        [1.0, 0],
        [2.3, 0.75],
        [2.3, 0.95],
        [-2.3, 0.95],
        [-2.3, 0.75],
      ],
      1.9,
    ),
    M.concrete(),
    0,
    DY - 1.1 - 0.95,
    0,
  );
  // A lamp on the parapet.
  part(g, lowCyl(0.04, 0.04, 1.6, 5), M.darkSteel(), 2.48, DY + 1.7, 0);
  part(
    g,
    geo.box(0.5, 0.08, 0.16),
    glows(mat("#fff4d6", { emissive: "#ffe2a8", emissiveIntensity: 0.4 }), 2.5),
    2.3,
    DY + 2.5,
    0,
    {
      shadow: false,
    },
  );
  // Pier and footing; the girder too, though she can't reach it.
  solid(g, 0, 0.15, 0, 2.6, 0.3, 2.6);
  solid(g, 0, 2.6, 0, 2.1, 5.2, 2.1);
  solid(g, 0, DY - 0.1, 0, 5.2, 2.0, len);
  return g;
}
