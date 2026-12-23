import * as THREE from "three";
import { geo, part } from "../../../engine/kit";
import { BAY, C, DEPTH, FACADES, M, facadeHeight, gruenderzeitRow, type GzOpts } from "../../kits/vienna";
import { THEME } from "../../kits/vienna/theme";
import { ARM, BOXES, CYLS, SLAB, type Box, type Side } from "./plan";

/**
 * Dresses the plan's building boxes with kit façades. Every side of a box that faces open ground
 * (checked a little way out from it at three points) gets a `gruenderzeitRow` that fills the side's
 * length exactly (its bays stretched a little), as deep as the box (half of it when the opposite side
 * also has a row), and each box gets a plain plastered mass behind its rows so narrow or hidden sides
 * never show a hole. The boxes themselves stay the colliders: the rows are only looks.
 *
 * Rows stand 3 cm proud of their side, so where two rows meet at a corner each front covers the
 * other row's plain end wall instead of fighting with it.
 */

const SIDES: { side: Side; nx: number; nz: number }[] = [
  { side: "n", nx: 0, nz: -1 },
  { side: "s", nx: 0, nz: 1 },
  { side: "e", nx: 1, nz: 0 },
  { side: "w", nx: -1, nz: 0 },
];
const PROUD = 0.03;
/** Sides shorter than this get no row (the mass's plain wall shows). */
const MIN_SIDE = 2.6;

/** Box frame: center, half sizes and turn. */
function frame(b: Box) {
  return {
    cx: (b.x0 + b.x1) / 2,
    cz: (b.z0 + b.z1) / 2,
    hx: (b.x1 - b.x0) / 2,
    hz: (b.z1 - b.z0) / 2,
    ry: b.ry ?? 0,
  };
}

/** Local (x, z) of a box's frame to world (three.js rotation.y: local +z goes to (sin, cos)). */
function toWorld(f: ReturnType<typeof frame>, lx: number, lz: number): [number, number] {
  const c = Math.cos(f.ry);
  const s = Math.sin(f.ry);
  return [f.cx + lx * c + lz * s, f.cz - lx * s + lz * c];
}

function inside(b: Box, x: number, z: number) {
  const f = frame(b);
  const dx = x - f.cx;
  const dz = z - f.cz;
  const c = Math.cos(f.ry);
  const s = Math.sin(f.ry);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  return Math.abs(lx) <= f.hx && Math.abs(lz) <= f.hz;
}

/** Things that block a side: anything tall standing at eye height. */
const OCCLUDERS = BOXES.filter(
  (b) => (b.cat === "building" || b.cat === "backdrop" || b.cat === "landmark") && b.y0 < 2 && b.y1 > 3,
);
const onSlab = (x: number, z: number) =>
  (x > SLAB.x0 && x < SLAB.x1 && z > SLAB.z0 && z < SLAB.z1) || (x > ARM.x0 && x < ARM.x1 && z > ARM.z0 && z < ARM.z1);

function blocked(self: Box, x: number, z: number) {
  if (!onSlab(x, z)) return true;
  for (const o of OCCLUDERS) if (o !== self && inside(o, x, z)) return true;
  for (const c of CYLS) if (c.y0 < 2 && c.y1 > 3 && (x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true;
  return false;
}

/** Which sides of a box face open ground. */
function openSides(b: Box) {
  const f = frame(b);
  const open = new Set<Side>();
  for (const { side, nx, nz } of SIDES) {
    const half = nx === 0 ? f.hx : f.hz;
    const len = half * 2;
    if (len < MIN_SIDE) continue;
    let n = 0;
    for (const t of [-0.35, 0, 0.35]) {
      // Along the side: local x for n/s sides, local z for e/w sides.
      const lx = nx === 0 ? t * len : nx * (f.hx + 1.2);
      const lz = nx === 0 ? nz * (f.hz + 1.2) : t * len;
      const [x, z] = toWorld(f, lx, lz);
      if (!blocked(b, x, z)) n++;
    }
    if (n >= 2) open.add(side);
  }
  return open;
}

export interface FacadeStats {
  rows: number;
  bays: number;
}

/** Build every building box's rows and mass into `parent`. */
export function facades(parent: THREE.Object3D): FacadeStats {
  const stats: FacadeStats = { rows: 0, bays: 0 };
  let seed = 7;
  for (const b of BOXES) {
    if (b.cat !== "building" && b.cat !== "backdrop") continue;
    const kind = b.face?.kind ?? "rows";
    if (kind === "special") continue;
    const f = frame(b);
    const floors = b.face?.floors;
    const massH = facadeHeight(floors ?? 3) - 0.1;
    const wallC = THEME?.mass ?? FACADES[seed % FACADES.length];
    // The mass: plain plaster, a hair inside the box so row fronts stay in front of it.
    const massTop = kind === "plain" ? b.y1 : b.y0 + massH;
    const mass = part(
      parent,
      geo.box(1, 1, 1),
      M.wall(kind === "plain" ? C.cream : wallC),
      f.cx,
      (b.y0 + massTop) / 2,
      f.cz,
      { ry: f.ry, sx: f.hx * 2 - 0.06, sy: massTop - b.y0, sz: f.hz * 2 - 0.06 },
    );
    mass.userData.facadeMass = true;
    if (kind === "plain") {
      // A plain wall with a stone cap and a plinth.
      part(parent, geo.box(1, 1, 1), M.trim(), f.cx, b.y1 + 0.1, f.cz, {
        ry: f.ry,
        sx: f.hx * 2 + 0.24,
        sy: 0.2,
        sz: f.hz * 2 + 0.24,
      });
      part(parent, geo.box(1, 1, 1), M.stone(C.stoneGrey), f.cx, b.y0 + 0.3, f.cz, {
        ry: f.ry,
        sx: f.hx * 2 + 0.08,
        sy: 0.6,
        sz: f.hz * 2 + 0.08,
      });
      continue;
    }
    const open = b.face?.sides ? new Set(b.face.sides) : openSides(b);
    for (const { side, nx, nz } of SIDES) {
      if (!open.has(side)) continue;
      const alongX = nx === 0;
      const len = (alongX ? f.hx : f.hz) * 2;
      const full = (alongX ? f.hz : f.hx) * 2;
      const opposite: Side = side === "n" ? "s" : side === "s" ? "n" : side === "e" ? "w" : "e";
      const depth = Math.min(DEPTH, b.face?.depth ?? (open.has(opposite) ? full / 2 : full));
      const n = Math.max(1, Math.round(len / BAY));
      const pick = (): GzOpts => (floors !== undefined ? { floors } : {});
      const row = gruenderzeitRow(n, seed++, pick);
      const [x, z] = toWorld(f, nx * (f.hx + PROUD), nz * (f.hz + PROUD));
      row.position.set(x, b.y0, z);
      row.rotation.y = f.ry + Math.atan2(nx, nz);
      row.scale.set(len / (n * BAY), 1, depth / DEPTH);
      parent.add(row);
      stats.rows++;
      stats.bays += n;
    }
  }
  return stats;
}
