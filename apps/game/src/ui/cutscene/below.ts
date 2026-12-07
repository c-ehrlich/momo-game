import * as THREE from "three";
import { geo, mat, part, group } from "../../engine/kit";

/**
 * The city she's flying to, seen from above at the end of the flight: a little diorama with ground,
 * streets, its river (and the sea), buildings standing on their blocks and one big landmark in the
 * middle that reads from the air. The landmark is at the origin; the camera ends looking down at it.
 * Unknown cities get the generic streets and towers.
 *
 * `corridor` keeps a strip along x (at that z) clear of buildings and trees, for a railway to run
 * through (the train ride ends here too); Konan's own track and parked train are left out then.
 */
export function cityBelow(parent: THREE.Object3D, city: string, o: { corridor?: number } = {}): THREE.Group {
  const g = group(parent);
  const build = BUILDERS[city] ?? generic;
  corridor = o.corridor ?? null;
  build(g, rng(city.length * 977 + 13));
  corridor = null;
  return g;
}

/** The clear strip of the city being built (see `cityBelow`), or null. */
let corridor: number | null = null;
const inCorridor = (z: number, margin: number) => corridor !== null && Math.abs(z - corridor) < margin;

type Rnd = () => number;
type Pt = [number, number];

function rng(seed: number): Rnd {
  let r = seed;
  return () => (r = (r * 9301 + 49297) % 233280) / 233280;
}

/** Ground big enough to fill the view, with a road grid on it. */
function ground(g: THREE.Group, color: string, road = "#e9e4da", reach = 72) {
  part(g, geo.box(320, 1, 320), mat(color, { rough: 1 }), 0, -0.5, 0, { shadow: false });
  const m = mat(road, { rough: 1 });
  for (let k = -reach; k <= reach; k += 16) {
    part(g, geo.box(reach * 2, 0.06, 1.6), m, 0, 0.03, k + 8, { shadow: false });
    part(g, geo.box(1.6, 0.06, reach * 2), m, k + 8, 0.03, 0, { shadow: false });
  }
}

/** A river (or canal) along a line of points, as boxes end to end. */
function river(g: THREE.Group, pts: Pt[], width: number, color: string) {
  const m = mat(color, { rough: 0.3 });
  for (let i = 1; i < pts.length; i++) {
    const [x0, z0] = pts[i - 1];
    const [x1, z1] = pts[i];
    const len = Math.hypot(x1 - x0, z1 - z0) + width;
    part(g, geo.box(len, 0.1, width), m, (x0 + x1) / 2, 0.08, (z0 + z1) / 2, {
      ry: -Math.atan2(z1 - z0, x1 - x0),
      shadow: false,
    });
  }
}

/** How far a point is from a line of points. */
function distTo(pts: Pt[], x: number, z: number) {
  let best = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1];
    const [bx, bz] = pts[i];
    const dx = bx - ax;
    const dz = bz - az;
    const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - k * dx, z - az - k * dz));
  }
  return best;
}

/** Every street block's centre within `reach`, skipping the landmark's square and the water. */
function lots(clear: number, water: Pt[][], widths: number[], reach = 64) {
  const out: Pt[] = [];
  for (let x = -reach; x <= reach; x += 16)
    for (let z = -reach; z <= reach; z += 16) {
      if (Math.hypot(x, z) < clear || inCorridor(z, 9)) continue;
      if (water.some((w, i) => distTo(w, x, z) < widths[i] / 2 + 7)) continue;
      out.push([x, z]);
    }
  return out;
}

function trees(g: THREE.Group, rnd: Rnd, n: number, spots: Pt[], spread = 5, color = "#5f9e5a") {
  const m = mat(color, { rough: 1 });
  for (let i = 0; i < n; i++) {
    const [x, z] = spots[i % spots.length];
    const s = 1.4 + rnd() * 1.2;
    const tx = x + (rnd() - 0.5) * spread * 2;
    const tz = z + (rnd() - 0.5) * spread * 2;
    if (inCorridor(tz, 4 + s)) continue;
    part(g, geo.sphere(1, 8, 6), m, tx, s, tz, {
      sx: s,
      sy: s,
      sz: s,
      shadow: false,
    });
  }
}

/** A tower with window bands, standing on the ground. */
function tower(g: THREE.Group, x: number, z: number, w: number, h: number, color: string, windows: THREE.Material) {
  part(g, geo.box(w, h, w), mat(color), x, h / 2, z, { shadow: false });
  for (let y = 1.6; y < h - 0.8; y += 1.8)
    part(g, geo.box(w + 0.06, 0.55, w + 0.06), windows, x, y, z, { shadow: false });
}

function generic(g: THREE.Group, rnd: Rnd) {
  ground(g, "#a9c98f");
  const windows = mat("#fff1b8", { emissive: "#ffe28a", emissiveIntensity: 0.25 });
  const colors = ["#ff8a9a", "#ffd166", "#8fa8ff", "#7bd389"];
  for (const [i, [x, z]] of lots(0, [], []).entries())
    tower(g, x, z, 6 + rnd() * 4, 4 + rnd() * 14, colors[i % colors.length], windows);
}

/** Bangkok: the Chao Phraya curling past Wat Arun's prang, towers beyond, palms along the banks. */
function bangkok(g: THREE.Group, rnd: Rnd) {
  ground(g, "#a7c98b");
  const water: Pt[] = [
    [-160, 34],
    [-70, 26],
    [-24, 20],
    [16, 24],
    [70, 40],
    [160, 48],
  ];
  river(g, water, 16, "#8fb6c4");
  // Wat Arun: a white central prang in tiers with a gold tip, four small prangs at the corners.
  const white = mat("#f4efe6");
  const cream = mat("#e9dcc2");
  const gold = mat("#e8b93a", { emissive: "#a8741a", emissiveIntensity: 0.2 });
  part(g, geo.box(18, 1.6, 18), cream, 0, 0.8, 0);
  part(g, geo.box(12, 1.4, 12), white, 0, 2.3, 0);
  const tiers: [number, number, number, THREE.Material][] = [
    [6.2, 4.6, 5, white],
    [4.6, 3.3, 5, cream],
    [3.3, 2.1, 5, white],
    [2.1, 1.0, 4, cream],
  ];
  let y = 3;
  for (const [rb, rt, h, m] of tiers) {
    part(g, geo.cyl(rt, rb, h, 12), m, 0, y + h / 2, 0);
    part(g, geo.cyl(rt + 0.15, rt + 0.15, 0.4, 12), gold, 0, y + h, 0);
    y += h;
  }
  part(g, geo.cone(1.0, 6, 12), gold, 0, y + 3, 0);
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      part(g, geo.cyl(1.2, 2.0, 5, 10), white, sx * 7, 4.2, sz * 7);
      part(g, geo.cone(1.1, 4, 10), gold, sx * 7, 8.7, sz * 7);
    }
  // Temple halls with steep orange and green roofs on either side.
  const roofO = mat("#e8792b");
  const roofG = mat("#3f9a6a");
  for (const [x, z, r] of [
    [-16, 6, roofO],
    [16, 6, roofG],
    [0, -16, roofO],
  ] as const) {
    part(g, geo.box(9, 3, 5.5), white, x, 1.5, z);
    part(g, geo.cyl(0, 5.2, 3.6, 4), r, x, 4.8, z, { ry: Math.PI / 4, sx: 1.25, sz: 0.8 });
  }
  // Towers across the city, taller away from the temple.
  const windows = mat("#fff1b8", { emissive: "#ffe28a", emissiveIntensity: 0.25 });
  const colors = ["#ff8a9a", "#ffd166", "#8fa8ff", "#7bd389", "#f4f1ea"];
  for (const [i, [x, z]] of lots(26, [water], [16]).entries()) {
    const far = Math.min(1, Math.hypot(x, z) / 70);
    tower(
      g,
      x + (rnd() - 0.5) * 3,
      z + (rnd() - 0.5) * 3,
      5 + rnd() * 4,
      4 + rnd() * 8 + far * 9,
      colors[i % colors.length],
      windows,
    );
  }
  // Palms along the banks and round the temple.
  const banks: Pt[] = water.flatMap(([x, z]): Pt[] => [
    [x, z - 11],
    [x, z + 11],
  ]);
  trees(g, rnd, 40, banks, 8, "#4f9a4e");
  trees(g, rnd, 16, [[0, 0]], 13, "#4f9a4e");
}

/** Vienna: the Danube to the north, Stephansdom in the middle, the Riesenrad, courtyard blocks. */
function vienna(g: THREE.Group, rnd: Rnd) {
  ground(g, "#b4cf95");
  const water: Pt[] = [
    [-160, -58],
    [-40, -40],
    [40, -32],
    [160, -14],
  ];
  river(g, water, 18, "#6fa3d8");
  // Stephansdom: a long nave with a steep golden roof and its tall south tower.
  const stone = mat("#d9cfb9");
  const dark = mat("#8a7f6d");
  part(g, geo.box(7, 8, 22), stone, 0, 4, 0);
  part(g, geo.box(5.2, 5.2, 21), mat("#d4a72c"), 0, 8, 0, { rz: Math.PI / 4 });
  for (let z = -8; z <= 8; z += 4) part(g, geo.box(5.3, 0.6, 1.2), mat("#2f6b4a"), 0, 9.4, z, { rz: Math.PI / 4 });
  part(g, geo.cyl(2.0, 2.6, 12, 8), stone, 4.5, 6, 4);
  part(g, geo.cone(2.2, 18, 8), dark, 4.5, 21, 4);
  // The Riesenrad in the Prater, across from the cathedral.
  const red = mat("#c8352f");
  const wx = 21;
  const wz = 14;
  const wheel = group(g, wx, 13, wz);
  part(wheel, geo.torus(10, 0.45), red);
  part(wheel, geo.torus(9.4, 0.25), red);
  for (let i = 0; i < 8; i++) part(wheel, geo.box(0.25, 19, 0.25), red, 0, 0, 0, { rz: (i / 8) * Math.PI });
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * Math.PI * 2;
    part(wheel, geo.box(1.4, 1.1, 1.6), red, Math.cos(a) * 10, Math.sin(a) * 10 - 0.8, 0);
  }
  for (const s of [-1, 1]) part(g, geo.box(0.6, 15, 0.6), mat("#5a5a62"), wx + s * 3, 6.5, wz, { rz: s * 0.25 });
  // Courtyard blocks with tiled roofs.
  const walls = ["#efe0b8", "#e9cf9a", "#f3ead6", "#e8d2c0"].map((c) => mat(c));
  const roof = mat("#b5523b");
  for (const [i, [x, z]] of lots(22, [water], [18]).entries()) {
    if (Math.hypot(x - wx, z - wz) < 16) continue;
    const h = 5 + rnd() * 3;
    const w = walls[i % walls.length];
    for (const [dx, dz, bw, bd] of [
      [0, -5, 13, 3],
      [0, 5, 13, 3],
      [-5, 0, 3, 7],
      [5, 0, 3, 7],
    ]) {
      part(g, geo.box(bw, h, bd), w, x + dx, h / 2, z + dz, { shadow: false });
      part(g, geo.box(bw + 0.3, 0.8, bd + 0.3), roof, x + dx, h + 0.4, z + dz, { shadow: false });
    }
  }
  trees(
    g,
    rnd,
    30,
    [
      [wx, wz],
      [-20, 20],
    ],
    10,
    "#5f9e5a",
  );
}

/** Konan: her town by the Kiso river, rice paddies all round, little houses, the station and its train. */
function japan(g: THREE.Group, rnd: Rnd) {
  ground(g, "#9cc77a", "#d9d4c8", 40);
  const water: Pt[] = [
    [-160, -46],
    [-60, -56],
    [20, -70],
    [160, -76],
  ];
  river(g, water, 26, "#6ab0de");
  // Paddies outside the town.
  const greens = ["#8fc46a", "#a3d17a", "#7fb85e", "#b5d88a"].map((c) => mat(c, { rough: 1 }));
  let n = 0;
  for (let x = -110; x <= 110; x += 11)
    for (let z = -60; z <= 90; z += 11) {
      if (Math.abs(x) < 46 && Math.abs(z) < 46) continue;
      if (distTo(water, x, z) < 20) continue;
      part(g, geo.box(10, 0.2, 10), greens[n++ % greens.length], x, 0.1, z, { shadow: false });
    }
  // The railway and the station at the middle, with a train in it (unless a real train is coming).
  if (corridor === null) part(g, geo.box(320, 0.4, 3), mat("#8c8f96"), 0, 0.2, 10, { shadow: false });
  part(g, geo.box(18, 4, 7), mat("#f1ece1"), 0, 2, 2);
  part(g, geo.box(19, 0.8, 8), mat("#5c6b82"), 0, 4.4, 2);
  part(g, geo.box(30, 0.9, 3), mat("#cfc9bc"), 0, 0.45, 13.5);
  const green = mat("#3f9a5c");
  const cream = mat("#f4efe0");
  for (let i = 0; i < (corridor === null ? 4 : 0); i++) {
    const x = -15 + i * 10;
    part(g, geo.box(9.4, 2.6, 2.6), cream, x, 1.7, 10);
    part(g, geo.box(9.5, 0.8, 2.7), green, x, 1.2, 10);
  }
  // Houses with dark tiled roofs, and a red torii at the shrine in its grove.
  const walls = ["#f1ece1", "#e7dcc8", "#efe6d2"].map((c) => mat(c));
  const roofs = ["#4a5568", "#5c4a4a", "#3e4a5c"].map((c) => mat(c));
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * 84;
    const z = (rnd() - 0.5) * 84;
    if (Math.abs(z - 8) < 9 || inCorridor(z, 7) || Math.hypot(x + 24, z + 24) < 9) continue;
    const w = 4 + rnd() * 2;
    const ry = rnd() < 0.5 ? 0 : Math.PI / 2;
    part(g, geo.box(w, 2.6, w * 0.8), walls[i % 3], x, 1.3, z, { ry, shadow: false });
    part(g, geo.cyl(0, w * 0.8, 1.8, 4), roofs[i % 3], x, 3.5, z, {
      ry: ry + Math.PI / 4,
      sx: 1.1,
      sz: 0.9,
      shadow: false,
    });
  }
  trees(g, rnd, 18, [[-24, -24]], 6, "#3f7f4a");
  const torii = mat("#d8432f");
  for (const s of [-1, 1]) part(g, geo.cyl(0.35, 0.35, 5, 8), torii, -24 + s * 2.2, 2.5, -15);
  part(g, geo.box(6.4, 0.6, 0.7), torii, -24, 5.2, -15);
  part(g, geo.box(5, 0.4, 0.5), torii, -24, 4.2, -15);
  trees(
    g,
    rnd,
    20,
    [
      [30, -30],
      [-36, 30],
    ],
    8,
    "#5f9e5a",
  );
}

const BUILDERS: Partial<Record<string, (g: THREE.Group, rnd: Rnd) => void>> = { bangkok, vienna, japan };
