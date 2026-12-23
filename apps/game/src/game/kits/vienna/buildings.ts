import * as THREE from "three";
import { geo, m4, mat, part, seeded } from "../../../engine/kit";
import { C, M } from "./palette";
import {
  Repeats,
  arcColliders,
  blob,
  boxC,
  collide,
  frontProfile,
  lathe,
  lowCyl,
  onArc,
  roundArchPts,
  sideProfile,
  topProfile,
  vault,
  withRepeats,
} from "./shapes";
import { settsGround, signMat } from "./textures";
import { ornateGround, ornateUpper, ornateWindow, penAt, roofMat } from "./ornate";
import { BAROQUE_ACCENT, THEME, lookFor, type HouseLook } from "./theme";

/**
 * Buildings of the Vienna kit. Each faces +z with its front on z = 0 and its origin at the bottom
 * middle of the front (the corner building: at the corner), so modules tile along x.
 *
 * Real scale: a Viennese ground floor is tall (4.5 m), upper floors 3.5 m, windows tall and double
 * (1.25 × 2.3 m). One bay is 4.4 m with two window axes.
 */

export const BAY = 4.4;
export const DEPTH = 10;
export const GROUND = 4.5;
export const FLOOR = 3.5;
const AXIS = 1.1;
const WIN_W = 1.25;

/** Height of the main cornice of a building with `floors` upper floors. */
export const facadeHeight = (floors: number) => GROUND + floors * FLOOR;

/** A color `dl` lighter (or darker, negative) in HSL lightness. */
export function shade(hex: string, dl: number, ds = 0) {
  return `#${new THREE.Color(hex).offsetHSL(0, ds, dl).getHexString()}`;
}

export type Ground = "shop" | "door" | "windows" | "arch";
export type RoofKind = "slate" | "tile" | "copper";
export type Head = "triangle" | "segment" | "flat" | "none";

export const FACADES = [C.cream, C.beige, C.ochre, C.schoenbrunn, C.stoneGrey, C.rose, C.sage] as const;
export const SHOPFRONTS = [C.timber, C.oxblood, C.kioskDark, C.timberDark, C.enamel] as const;

export interface GzOpts {
  /** Plaster color (one of `FACADES`, or any). */
  wall?: string;
  /** Upper floors above the tall ground floor (default 4). */
  floors?: number;
  ground?: Ground;
  /** Shopfront paint for `ground: "shop"`. */
  shop?: string;
  /** Mansard roof material; null = none (a neighbor or a backdrop covers it). */
  roof?: RoofKind | null;
  /** Window heads on the first floor (the piano nobile). */
  head?: Head;
  /** A wrought-iron balcony across the first floor, its windows becoming doors. */
  balcony?: boolean;
  /** Index of the open window (floor * 2 + 0 left / 1 right, counting from the first floor up). */
  open?: number | null;
  /** Window indices (as for `open`) with a box of red geraniums. */
  flowers?: number[];
  /** Pilaster strips at the left and right edges (where this building ends). */
  edgeL?: boolean;
  edgeR?: boolean;
  dormers?: boolean;
  chimney?: boolean;
  /** For `ground: "arch"`: build the courtyard seen through the passage. */
  courtyard?: boolean;
  seed?: number;
  /** For `THEME`s: how the house is painted and dressed (default: by its `wall` color). */
  look?: HouseLook;
  /** For ornate `THEME`s: an oriel on this bay; balusters and urns on the roof's edge. */
  oriel?: boolean;
  crown?: boolean;
}

const pedTri = () =>
  frontProfile(
    [
      [-0.95, 0],
      [0.95, 0],
      [0, 0.45],
    ],
    0.22,
  );
const pedSeg = () => {
  const pts: [number, number][] = [];
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * (0.15 + (0.7 * i) / 6);
    pts.push([-Math.cos(a) * 1.05, Math.sin(a) * 0.62 - 0.28]);
  }
  return frontProfile(pts, 0.22);
};

/**
 * A tall double window (surround, sill, glass with a cross of white frames, a head by floor) with
 * its bottom at (x, y0). Every part is instanced through `r`, so a row of buildings shares them.
 * An open window shows a lit room, a curtain and both casements swung out.
 */
export function tallWindow(
  r: Repeats,
  x: number,
  y0: number,
  o: { h?: number; head?: Head; open?: boolean; flowers?: boolean; ry?: number; z?: number; lit?: boolean } = {},
) {
  const h = o.h ?? 2.3;
  const ry = o.ry ?? 0;
  const z = o.z ?? 0;
  // Positions are in the wall's frame: local (lx, ly, lz) turned by ry about (x, z).
  const at = (lx: number, ly: number, lz: number, ry2 = 0, sx = 1, sy = 1, sz = 1) => {
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    return m4(x + lx * c + lz * s, ly, z - lx * s + lz * c, ry + ry2, sx, sy, sz);
  };
  r.add("surround", () => geo.box(1.55, 1, 0.08), M.trim, at(0, y0 + h / 2, 0.04, 0, 1, h + 0.3, 1));
  r.add("sill", () => geo.box(1.75, 0.1, 0.24), M.trim, at(0, y0 - 0.1, 0.12));
  if (o.open) {
    r.add("room", () => geo.box(WIN_W, 1, 0.04), M.litRoom, at(0, y0 + h / 2, 0.085, 0, 1, h, 1), undefined, false);
    r.add(
      "curtain",
      () => geo.box(0.34, 1, 0.05),
      () => M.cloth(C.tramCream),
      at(-0.4, y0 + h / 2, 0.11, 0, 1, h - 0.1, 1),
    );
    for (const s of [-1, 1]) {
      const swing = 1.15;
      const hx = s * (WIN_W / 2);
      const cx = hx - s * Math.cos(swing) * 0.31;
      const cz = 0.1 + Math.sin(swing) * 0.31;
      r.add(
        "leaf",
        () => geo.box(0.62, 1, 0.05),
        () => mat(C.white, { rough: 0.6 }),
        at(cx, y0 + h / 2, cz, s * swing, 1, h, 1),
      );
      r.add(
        "leafGlass",
        () => geo.box(0.46, 1, 0.055),
        M.glass,
        at(cx, y0 + h / 2 + 0.02, cz, s * swing, 1, h - 0.3, 1),
        undefined,
        false,
      );
    }
  } else {
    const lit = o.lit ?? true;
    r.add(
      lit ? "glass" : "glassDark",
      () => geo.box(WIN_W, 1, 0.06),
      lit ? M.litGlass : M.darkGlass,
      at(0, y0 + h / 2, 0.08, 0, 1, h, 1),
      undefined,
      false,
    );
    r.add(
      "mullion",
      () => geo.box(0.08, 1, 0.04),
      () => mat(C.white, { rough: 0.6 }),
      at(0, y0 + h / 2, 0.12, 0, 1, h, 1),
    );
    r.add(
      "transom",
      () => geo.box(WIN_W, 0.08, 0.04),
      () => mat(C.white, { rough: 0.6 }),
      at(0, y0 + h * 0.72, 0.12),
    );
  }
  const head = o.head ?? "none";
  const top = y0 + h + 0.15;
  if (head === "triangle") {
    r.add("hood", () => geo.box(1.9, 0.14, 0.26), M.trim, at(0, top + 0.07, 0.13));
    r.add("pedTri", pedTri, M.trim, at(0, top + 0.14, 0.11));
  } else if (head === "segment") {
    r.add("hood", () => geo.box(1.9, 0.14, 0.26), M.trim, at(0, top + 0.07, 0.13));
    r.add("pedSeg", pedSeg, M.trim, at(0, top + 0.14, 0.11));
  } else if (head === "flat") {
    r.add("hood", () => geo.box(1.9, 0.14, 0.26), M.trim, at(0, top + 0.07, 0.13));
  } else {
    r.add("key", () => geo.box(0.26, 0.34, 0.12), M.trim, at(0, top - 0.02, 0.1));
  }
  if (o.flowers) {
    r.add(
      "flowerbox",
      () => geo.box(1.3, 0.26, 0.26),
      () => M.paint(C.kioskDark),
      at(0, y0 + 0.08, 0.36),
    );
    for (let i = 0; i < 3; i++) {
      const red = i !== 1;
      r.add(
        "bloom",
        () => blob(0.17),
        () => M.leaf("#ffffff"),
        at(-0.4 + i * 0.4, y0 + 0.3 + (red ? 0.05 : 0), 0.38, i, 1.45, 0.85, 1),
        red ? C.geranium : C.leaf,
        false,
      );
    }
  }
}

/** A wrought-iron balcony `w` wide, `d` deep, its floor at y (see-through bars, not panels). */
function balcony(g: THREE.Group, r: Repeats, x: number, y: number, w: number, d: number) {
  part(g, geo.box(w, 0.16, d), M.trim(), x, y - 0.08, d / 2);
  for (const s of [-1, 1])
    part(
      g,
      sideProfile(
        [
          [0, 0],
          [d - 0.1, 0],
          [0, -0.7],
        ],
        0.22,
      ),
      M.trim(),
      x + s * (w / 2 - 0.35),
      y - 0.16,
      0,
    );
  const rail = M.iron();
  part(g, geo.box(w, 0.06, 0.06), rail, x, y + 1.0, d - 0.04);
  part(g, geo.box(w, 0.04, 0.04), rail, x, y + 0.1, d - 0.04);
  for (const s of [-1, 1]) part(g, geo.box(0.06, 0.06, d), rail, x + s * (w / 2 - 0.03), y + 1.0, d / 2);
  const n = Math.round(w / 0.16);
  for (let i = 0; i <= n; i++)
    r.add("bar", () => lowCyl(0.016, 0.016, 0.92, 4, true), M.iron, m4(x - w / 2 + (i * w) / n, y + 0.54, d - 0.04));
  for (const s of [-1, 1])
    for (let i = 1; i < 4; i++)
      r.add(
        "bar",
        () => lowCyl(0.016, 0.016, 0.92, 4, true),
        M.iron,
        m4(x + s * (w / 2 - 0.03), y + 0.54, (i * d) / 4),
      );
  // One iron curl in the middle of the front.
  r.add("curl", () => new THREE.TorusGeometry(0.16, 0.018, 3, 10), M.iron, m4(x, y + 0.55, d - 0.04), undefined, false);
}

/**
 * A heavy timber double door with raised panels and a polished brass lever on a long plate, `w` wide
 * and `h` tall, bottom middle at the origin, front at z = 0.
 */
export function timberDoor(w = 1.6, h = 2.9) {
  const g = new THREE.Group();
  const wood = M.timber();
  const dark = M.timberDark();
  part(g, geo.box(w + 0.2, h + 0.12, 0.12), dark, 0, (h + 0.12) / 2, -0.06);
  for (const s of [-1, 1]) {
    const lx = (s * w) / 4;
    part(g, geo.box(w / 2 - 0.02, h, 0.1), wood, lx, h / 2, 0.02);
    // Two raised panels per leaf.
    part(g, geo.box(w / 2 - 0.26, h * 0.42, 0.05), dark, lx, h * 0.68, 0.08, { shadow: false });
    part(g, geo.box(w / 2 - 0.26, h * 0.3, 0.05), dark, lx, h * 0.24, 0.08, { shadow: false });
  }
  const brass = M.brass();
  for (const s of [-1, 1]) {
    part(g, geo.box(0.07, 0.38, 0.02), brass, s * 0.1, 1.08, 0.08, { shadow: false });
    part(g, geo.box(0.17, 0.035, 0.035), brass, s * 0.16, 1.16, 0.12, { shadow: false });
  }
  collide(g, boxC(-w / 2 - 0.1, 0, -0.12, w / 2 + 0.1, h, 0.1));
  return g;
}

/** Arch opening of the carriage passage. */
const AW = 3.0;
const SPRING = 2.5;
const ARCH_TOP = SPRING + AW / 2;

/**
 * Gründerzeit façade module: one 4.4 m bay of a late-19th-century apartment house, 10 m deep,
 * with a rusticated ground floor (shop, entrance door, arched windows or a carriage arch), a string
 * course, `floors` floors of tall double windows (pediments on the piano nobile, hoods above), a
 * bracketed cornice and a mansard roof with dormers. Pass one `Repeats` to share windows across a
 * row (see `gruenderzeitRow`).
 */
export function gruenderzeit(o: GzOpts = {}, rep?: Repeats) {
  const g = new THREE.Group();
  const floors = o.floors ?? 4;
  const H = facadeHeight(floors);
  const look = THEME ? (o.look ?? lookFor(o.wall ?? C.cream)) : null;
  const wallC = look?.wall ?? o.wall ?? C.cream;
  const wall = M.wall(wallC);
  const base = M.wall(look?.base ?? shade(wallC, -0.06, -0.05));
  const trim = M.trim();
  const ground = o.ground ?? "shop";
  const rnd = seeded(o.seed ?? 3);

  // Body and rusticated ground floor.
  if (ground === "arch") {
    const pw = (BAY - AW) / 2;
    for (const s of [-1, 1]) {
      part(g, geo.box(pw, ARCH_TOP, DEPTH), wall, s * (AW / 2 + pw / 2), ARCH_TOP / 2, -DEPTH / 2);
      part(g, geo.box(pw, GROUND, 0.06), base, s * (AW / 2 + pw / 2), GROUND / 2, 0.03);
      part(g, geo.box(pw, 0.45, 0.12), M.stone(), s * (AW / 2 + pw / 2), 0.225, 0.06);
      for (let i = 1; i <= 2; i++)
        part(g, geo.box(pw, 0.04, 0.02), M.stone(C.stoneDark), s * (AW / 2 + pw / 2), i * 0.85, 0.07, {
          shadow: false,
        });
      collide(g, boxC(s * (AW / 2), 0, -DEPTH, s * (BAY / 2), H, 0.2));
    }
    part(g, geo.box(BAY, H - ARCH_TOP, DEPTH), wall, 0, (H + ARCH_TOP) / 2, -DEPTH / 2);
    const notch: [number, number][] = [[-BAY / 2, 0]];
    for (const [x, y] of roundArchPts(AW, 0, 8).slice(1, -1)) notch.push([x, y]);
    notch.push([BAY / 2, 0], [BAY / 2, GROUND - SPRING], [-BAY / 2, GROUND - SPRING]);
    const spandrel = frontProfile(notch, 0.06);
    part(g, spandrel, base, 0, SPRING, 0.03);
    part(g, spandrel, base, 0, SPRING, -DEPTH - 0.03);
    // Archivolt and keystone.
    const ringPts: [number, number][] = [];
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI - (Math.PI * i) / 8;
      ringPts.push([Math.cos(a) * (AW / 2 + 0.28), Math.sin(a) * (AW / 2 + 0.28)]);
    }
    for (let i = 8; i >= 0; i--) {
      const a = Math.PI - (Math.PI * i) / 8;
      ringPts.push([Math.cos(a) * (AW / 2), Math.sin(a) * (AW / 2)]);
    }
    part(g, frontProfile(ringPts, 0.12), trim, 0, SPRING, 0.1);
    part(g, geo.box(0.4, 0.62, 0.2), trim, 0, ARCH_TOP + 0.12, 0.12);
    carriagePassage(g, o.courtyard ?? true, wallC);
  } else if (THEME?.ornate && look) {
    part(g, geo.box(BAY, H, DEPTH), wall, 0, H / 2, -DEPTH / 2);
    collide(g, boxC(-BAY / 2, 0, -DEPTH, BAY / 2, H, 0.2));
    ornateGround(g, rep, look, ground, { lit: rnd() < 0.6, awning: rnd() < 0.45, door: timberDoor });
  } else {
    part(g, geo.box(BAY, H, DEPTH), wall, 0, H / 2, -DEPTH / 2);
    part(g, geo.box(BAY, GROUND, 0.06), base, 0, GROUND / 2, 0.03);
    part(g, geo.box(BAY, 0.45, 0.12), M.stone(), 0, 0.225, 0.06);
    for (let i = 1; i <= 4; i++)
      part(g, geo.box(BAY, 0.04, 0.02), M.stone(C.stoneDark), 0, i * 0.85, 0.07, { shadow: false });
    collide(g, boxC(-BAY / 2, 0, -DEPTH, BAY / 2, H, 0.2));
    if (ground === "shop") shopfront(g, o.shop ?? C.timber);
    else if (ground === "door") {
      part(g, frontProfile(roundArchPts(2.3, 3.0, 8), 0.1), trim, 0, 0, 0.1);
      part(g, frontProfile(roundArchPts(1.7, 3.0, 8), 0.06), M.litGlass(), 0, 0, 0.13, { shadow: false });
      const d = timberDoor(1.7, 3.0);
      d.position.set(0, 0, 0.2);
      g.add(d);
      part(g, geo.box(1.9, 0.1, 0.06), trim, 0, 3.02, 0.19);
      for (const s of [-1, 1]) {
        part(g, geo.box(0.95, 2.0, 0.06), trim, s * 1.6, 2.3, 0.08);
        part(g, geo.box(0.75, 1.8, 0.06), M.litGlass(), s * 1.6, 2.3, 0.11, { shadow: false });
        for (let i = 0; i < 4; i++)
          part(g, geo.box(0.03, 1.8, 0.03), M.iron(), s * 1.6 - 0.27 + i * 0.18, 2.3, 0.16, { shadow: false });
      }
    } else {
      for (const s of [-1, 1]) {
        part(g, frontProfile(roundArchPts(1.55, 2.2, 8), 0.08), trim, s * AXIS, 0.9, 0.08);
        part(g, frontProfile(roundArchPts(1.25, 2.1, 8), 0.06), M.litGlass(), s * AXIS, 1.0, 0.11, { shadow: false });
        part(g, geo.box(0.08, 2.7, 0.04), mat(C.white, { rough: 0.6 }), s * AXIS, 2.3, 0.15, { shadow: false });
        part(g, geo.box(0.28, 0.4, 0.14), trim, s * AXIS, 3.88, 0.12);
      }
    }
  }

  if (THEME?.ornate && look) {
    const upper = {
      floors,
      H,
      edgeL: o.edgeL ?? true,
      edgeR: o.edgeR ?? true,
      balcony: o.balcony ?? false,
      oriel: o.oriel ?? false,
      flowers: o.flowers ?? [],
      crown: o.crown ?? false,
      alt: o.head === "segment",
      roof: o.roof !== null,
      chimney: o.chimney ?? true,
      rnd,
    };
    ornateUpper(g, rep, look, upper);
    if (ground === "arch") {
      // Both ends of a passage face open ground: dress the back like the front.
      const back = new THREE.Group();
      back.position.z = -DEPTH;
      back.rotation.y = Math.PI;
      g.add(back);
      ornateUpper(back, undefined, look, { ...upper, roof: false, balcony: false });
    }
    g.userData.height = H;
    return g;
  }

  // String course over the ground floor, and a band under the second floor.
  part(g, geo.box(BAY, 0.32, 0.34), trim, 0, GROUND, 0.17);
  part(g, geo.box(BAY, 0.12, 0.14), trim, 0, GROUND + FLOOR + 0.55, 0.07);
  for (const [on, s] of [
    [o.edgeL ?? true, -1],
    [o.edgeR ?? true, 1],
  ] as const)
    if (on) part(g, geo.box(0.42, H - GROUND, 0.1), trim, s * (BAY / 2 - 0.21), (H + GROUND) / 2, 0.05);

  withRepeats(g, rep, (r) => {
    for (let f = 0; f < floors; f++) {
      const bal = f === 0 && o.balcony;
      const y0 = GROUND + f * FLOOR + (bal ? 0.32 : 0.85);
      const h = bal ? 2.75 : f === 0 ? 2.4 : 2.25;
      const head: Head = f === 0 ? (o.head ?? "triangle") : f === 1 ? "flat" : f === floors - 1 ? "none" : "flat";
      for (const s of [-1, 1]) {
        const i = f * 2 + (s > 0 ? 1 : 0);
        tallWindow(r, s * AXIS, y0, {
          h,
          head,
          open: o.open === i,
          flowers: !bal && o.flowers?.includes(i),
          lit: rnd() < 0.65,
        });
      }
    }
    if (o.balcony) balcony(g, r, 0, GROUND + 0.32, BAY - 1.0, 0.85);
    // Cornice: frieze, brackets, overhang.
    r.add("frieze2", () => geo.box(BAY, 0.6, 0.06), M.trim, m4(0, H - 0.6, 0.03));
    for (let i = 0; i < 5; i++)
      r.add(
        "console",
        () => geo.box(0.16, 0.34, 0.42),
        M.trim,
        m4(-BAY / 2 + 0.44 + i * ((BAY - 0.88) / 4), H - 0.36, 0.22),
      );
    r.add("cornice", () => geo.box(BAY, 0.22, 0.72), M.trim, m4(0, H - 0.08, 0.3));
    r.add("corniceCap", () => geo.box(BAY, 0.12, 0.5), M.trim, m4(0, H + 0.09, 0.2));
  });

  const roof = o.roof === undefined ? "slate" : o.roof;
  if (roof) {
    const rm = look ? roofMat(look) : roof === "copper" ? M.copper() : roof === "tile" ? M.roofTile() : M.slate();
    part(
      g,
      sideProfile(
        [
          [0.5, 0],
          [-0.55, 2.6],
          [-DEPTH / 2, 3.7],
          [-DEPTH + 0.55, 2.6],
          [-DEPTH, 0],
        ],
        BAY,
      ),
      rm,
      0,
      H + 0.15,
      0,
    );
    if (o.dormers ?? true)
      withRepeats(g, rep, (r) => {
        for (const s of [-1, 1]) {
          r.add(
            "dormer",
            () => geo.box(1.0, 1.35, 1.3),
            () => M.wall(C.trim),
            m4(s * AXIS, H + 1.0, -0.45),
          );
          r.add(
            "dormerGlass",
            () => geo.box(0.62, 0.9, 0.05),
            M.litGlass,
            m4(s * AXIS, H + 0.98, 0.22),
            undefined,
            false,
          );
          r.add(
            `dormerCap${look?.roof ?? roof}`,
            () =>
              frontProfile(
                [
                  [-0.65, 0],
                  [0.65, 0],
                  [0, 0.5],
                ],
                1.45,
              ),
            () => rm,
            m4(s * AXIS, H + 1.67, -0.45),
          );
        }
      });
    if (o.chimney ?? true)
      part(
        g,
        geo.box(0.55, 1.6, 0.8),
        M.chimney(),
        (rnd() - 0.5) * (BAY - 1.2),
        H + 0.15 + 3.4,
        -DEPTH / 2 - 1.4 + rnd(),
      );
  }
  g.userData.height = H;
  return g;
}

/** A painted timber shopfront: pilasters, fascia with a gilt band, a big lit window and a glazed door. */
function shopfront(g: THREE.Group, color: string) {
  const paint = M.paint(color);
  paint.userData.grime = 0.8;
  for (const s of [-1, 1]) part(g, geo.box(0.34, 3.9, 0.2), paint, s * (BAY / 2 - 0.32), 1.95, 0.1);
  part(g, geo.box(BAY - 0.3, 0.7, 0.22), paint, 0, 3.75, 0.11);
  if (!THEME) part(g, geo.box(BAY - 1.2, 0.09, 0.03), M.gold(), 0, 3.75, 0.235, { shadow: false });
  part(g, geo.box(2.6, 0.62, 0.16), paint, -0.5, 0.31, 0.08);
  part(g, geo.box(2.5, 2.35, 0.05), M.litGlass(), -0.5, 1.82, 0.08, { shadow: false });
  part(g, geo.box(0.08, 2.35, 0.06), paint, -0.5, 1.82, 0.12, { shadow: false });
  part(g, geo.box(1.1, 3.05, 0.12), paint, 1.32, 1.52, 0.08);
  part(g, geo.box(0.72, 2.0, 0.04), M.litGlass(), 1.32, 1.85, 0.15, { shadow: false });
  part(g, geo.box(0.04, 0.22, 0.04), M.brass(), 1.06, 1.1, 0.17, { shadow: false });
  part(g, geo.box(BAY - 0.9, 0.3, 0.05), M.litGlass(), 0, 3.22, 0.1, { shadow: false });
}

/**
 * The carriage passage behind the arch: a barrel vault, setts, a hanging lantern, the two timber gate
 * leaves folded back against the walls with their brass handles, and (if `courtyard`) the Innenhof
 * beyond: a warm yellow back wall with green shutters, pots, a vine and an autumn tree.
 */
function carriagePassage(g: THREE.Group, courtyard: boolean, wallC: string) {
  const inner = M.wall(shade(wallC, -0.04));
  for (const s of [-1, 1])
    part(g, geo.box(0.05, SPRING, DEPTH), inner, s * (AW / 2 - 0.025), SPRING / 2, -DEPTH / 2, { shadow: false });
  part(g, vault(AW / 2, DEPTH, 8), inner, 0, SPRING, 0, { shadow: false });
  const floor = settsGround(AW, DEPTH);
  floor.position.set(0, 0.01, -DEPTH / 2);
  g.add(floor);
  // Lantern on a rod from the crown of the vault.
  part(g, geo.box(0.03, 0.7, 0.03), M.iron(), 0, ARCH_TOP - 0.35, -DEPTH / 2);
  part(g, lowCyl(0.12, 0.16, 0.42, 4), M.lamp(), 0, ARCH_TOP - 0.9, -DEPTH / 2, { shadow: false, ry: Math.PI / 4 });
  part(g, lowCyl(0.02, 0.2, 0.14, 4), M.iron(), 0, ARCH_TOP - 0.62, -DEPTH / 2, { ry: Math.PI / 4 });
  // Gate leaves, open.
  const leafW = AW / 2 - 0.05;
  for (const s of [-1, 1]) {
    part(g, geo.box(0.1, 3.1, leafW), M.timber(), s * (AW / 2 - 0.1), 1.55, -0.35 - leafW / 2);
    part(g, geo.box(0.04, 1.2, leafW - 0.3), M.timberDark(), s * (AW / 2 - 0.16), 2.1, -0.35 - leafW / 2, {
      shadow: false,
    });
    part(g, geo.box(0.02, 0.36, 0.07), M.brass(), s * (AW / 2 - 0.17), 1.1, -0.35 - leafW + 0.18, { shadow: false });
    part(g, geo.box(0.04, 0.035, 0.17), M.brass(), s * (AW / 2 - 0.2), 1.18, -0.35 - leafW + 0.24, { shadow: false });
  }
  if (!courtyard) return;
  const CD = 7;
  const CW = 8;
  const z0 = -DEPTH;
  const yard = settsGround(CW, CD);
  yard.position.set(0, 0.01, z0 - CD / 2);
  g.add(yard);
  const yellow = M.wall(C.schoenbrunn);
  const side = M.wall(shade(wallC, -0.03));
  part(g, geo.box(CW + 0.8, 8.5, 0.4), yellow, 0, 4.25, z0 - CD - 0.2);
  for (const s of [-1, 1]) part(g, geo.box(0.4, 8.5, CD), side, s * (CW / 2 + 0.2), 4.25, z0 - CD / 2);
  collide(
    g,
    boxC(-CW / 2 - 0.4, 0, z0 - CD - 0.4, CW / 2 + 0.4, 8.5, z0 - CD),
    boxC(-CW / 2 - 0.4, 0, z0 - CD, -CW / 2, 8.5, z0),
    boxC(CW / 2, 0, z0 - CD, CW / 2 + 0.4, 8.5, z0),
  );
  const zb = z0 - CD;
  const shutter = M.paint(C.kioskGreen);
  for (const y of [1.0, 4.6])
    for (const x of [-2.6, 0, 2.6]) {
      if (y < 2 && x === 0) {
        part(g, geo.box(1.2, 2.4, 0.08), M.timber(), 0, 1.2, zb + 0.04);
        continue;
      }
      part(g, geo.box(1.0, 1.9, 0.06), M.litGlass(), x, y + 0.95, zb + 0.03, { shadow: false });
      part(g, geo.box(1.2, 0.1, 0.18), M.trim(), x, y - 0.05, zb + 0.09);
      for (const t of [-1, 1]) part(g, geo.box(0.48, 1.9, 0.05), shutter, x + t * 0.76, y + 0.95, zb + 0.05);
    }
  // Vine up the back wall, pots, and a small autumn tree.
  for (let i = 0; i < 6; i++)
    part(g, blob(0.45, 0), M.leaf(C.leafDark), -3.6 + (i % 2) * 0.3, 0.6 + i * 1.0, zb + 0.15, {
      sy: 1.2,
      sz: 0.4,
      shadow: false,
    });
  for (const [x, z] of [
    [2.2, zb + 0.8],
    [-1.6, zb + 0.7],
  ]) {
    part(g, lowCyl(0.32, 0.24, 0.55, 8), mat(C.terracotta, { rough: 0.9 }), x, 0.28, z);
    part(g, blob(0.5, 0), M.leaf(), x, 0.95, z, { shadow: false });
    collide(g, { kind: "cyl", x, y: 0.4, z, hh: 0.4, r: 0.34 });
  }
  part(g, lowCyl(0.12, 0.16, 2.6, 6), M.timberDark(), -2.4, 1.3, zb + 2.6);
  for (const [dx, dy, r] of [
    [0, 3.2, 1.3],
    [0.8, 2.7, 0.9],
    [-0.7, 2.8, 0.95],
  ])
    part(g, blob(r, 0), M.leaf(C.autumn), -2.4 + dx, dy, zb + 2.6 + dx * 0.3, { shadow: true });
  collide(g, { kind: "cyl", x: -2.4, y: 1.3, z: zb + 2.6, hh: 1.3, r: 0.2 });
}

const pickShop = (t: number) => {
  const shops = THEME?.shops ?? SHOPFRONTS;
  return shops[Math.floor(t * shops.length)];
};

/**
 * A row of `n` Gründerzeit bays along x, centered on x = 0, fronts on z = 0. Bays are grouped into
 * houses of one to three bays; each house has its own color, floor count, roof and window heads,
 * and pilaster strips only where it ends, so the row reads as several buildings rather than one
 * repeated module. Ground floors, flower boxes and the one open window vary per bay. `pick` can
 * override any bay. Windows, consoles and balcony bars of the whole row are instanced together.
 */
export function gruenderzeitRow(n: number, seed = 1, pick?: (i: number) => GzOpts) {
  const g = new THREE.Group();
  const rnd = seeded(seed);
  const rep = new Repeats();
  const heads: Head[] = ["triangle", "segment", "flat"];
  const roofs: RoofKind[] = ["slate", "tile", "slate", "copper"];
  const grounds: Ground[] = ["shop", "door", "shop", "windows"];
  const openBay = Math.floor(rnd() * n);
  let i = 0;
  let house = 0;
  while (i < n) {
    // Themed houses are broad, like Vienna's: three or four bays (two where a row leaves no more).
    const rest = n - i;
    const broad = rest <= 4 ? rest : rest === 5 ? 3 : 3 + Math.floor(rnd() * 2);
    const len = THEME ? broad : Math.min(rest, 1 + Math.floor(rnd() * 3));
    const themed = THEME && {
      look: THEME.houses[(seed + house) % THEME.houses.length],
      crown: rnd() < 0.55,
    };
    // An oriel over the middle bay of some houses, a balcony on the others.
    const oriel = THEME?.ornate === true && len >= 3 && rnd() < 0.45;
    const h = {
      ...themed,
      wall: FACADES[(seed + house * 3 + Math.floor(rnd() * 2)) % FACADES.length],
      floors: rnd() < 0.3 ? 3 : 4,
      roof: roofs[(house + seed) % roofs.length],
      head: heads[Math.floor(rnd() * heads.length)],
      shop: pickShop(rnd()),
      balcony: len > 1 && rnd() < 0.5,
    };
    for (let k = 0; k < len; k++, i++) {
      const x = (i - (n - 1) / 2) * BAY;
      const b = Math.floor(rnd() * 1000);
      const o: GzOpts = {
        ...h,
        balcony: h.balcony && k === Math.floor(len / 2),
        oriel: oriel && k === Math.floor(len / 2),
        ground: grounds[(b + i) % grounds.length],
        edgeL: k === 0,
        edgeR: k === len - 1,
        open: i === openBay ? 2 + (b % 2) : null,
        flowers: b % 3 === 0 ? [2, 3] : b % 3 === 1 ? [0] : [],
        chimney: k % 2 === 0,
        seed: b,
        ...pick?.(i),
      };
      rep.origin.makeTranslation(x, 0, 0);
      const m = gruenderzeit(o, rep);
      m.position.x = x;
      g.add(m);
    }
    house++;
  }
  rep.flush(g);
  return g;
}

// --- Corner building -----------------------------------------------------------------------------

/** Radius of the corner building's rounded corner. */
export const CORNER_R = 5;
/** Side of the corner building's square footprint with `wings` bays on each street. */
export const cornerSize = (wings = 1) => CORNER_R + wings * BAY;

export interface CornerOpts {
  wall?: string;
  floors?: number;
  /** Bays along each street beside the rounded corner (default 1). */
  wings?: number;
  /** Leave the ground floor recessed and dark for `kaffeehausFront` (same origin). */
  cafe?: boolean;
  /** Street sign text on the corner, or null. */
  sign?: string | null;
}

/** The corner's street fronts (wing, curve, wing), pushed in by `inset`, as x, z points. */
export function cornerFront(S: number, inset = 0, segs = 6): [number, number][] {
  const R = CORNER_R;
  const pts: [number, number][] = [[-S, -inset]];
  for (let i = 0; i <= segs; i++) pts.push(onArc(-R, -R, R - inset, -Math.PI / 2 + ((Math.PI / 2) * i) / segs));
  pts.push([-inset, -S]);
  return pts;
}

/** The corner footprint: the street fronts pushed in by `inset`, closed through the back corner. */
export function cornerOutline(S: number, inset = 0, segs = 6): [number, number][] {
  return [...cornerFront(S, inset, segs), [-S, -S]];
}

/**
 * A rounded Gründerzeit corner house (item 4): the corner of a block, streets along its +z and +x
 * faces, origin at the (missing) sharp corner, the block behind at -x, -z. Two wings of `wings` bays
 * that continue straight into `gruenderzeitRow`s (same floor heights), a curved corner of three
 * window axes with a balcony carried by two caryatids (item 5), patinated copper mansards and a
 * copper dome with a lantern on a drum over the corner.
 */
export function cornerBuilding(o: CornerOpts = {}) {
  const g = new THREE.Group();
  const floors = o.floors ?? 4;
  const wings = o.wings ?? 1;
  const H = facadeHeight(floors);
  const S = cornerSize(wings);
  const R = CORNER_R;
  const look = THEME?.corner ?? null;
  const ornate = THEME?.ornate ?? false;
  const wallC = look?.wall ?? o.wall ?? C.cream;
  const wall = M.wall(wallC);
  const base = M.wall(look?.base ?? shade(wallC, -0.06, -0.05));
  const trim = ornate && look ? M.wall(look.trim) : M.trim();
  const rep = new Repeats();
  const rnd = seeded(17);
  const arc = (a: number, r = R) => onArc(-R, -R, r, a);
  const A0 = -Math.PI / 2;

  if (o.cafe) {
    part(g, topProfile(cornerOutline(S, 1.6), GROUND), M.litRoom(), 0, 0, 0);
    part(g, topProfile(cornerOutline(S), H - GROUND + 0.02), wall, 0, GROUND - 0.02, 0);
  } else {
    part(g, topProfile(cornerOutline(S), H), wall, 0, 0, 0);
    part(g, topProfile(cornerOutline(S, -0.06), GROUND), base, 0, 0, 0);
    part(g, topProfile(cornerOutline(S, -0.12), 0.45), M.stone(), 0, 0, 0);
  }
  collide(
    g,
    boxC(-S, 0, -S, -R, H, 0.2),
    boxC(-R, 0, -S, 0.2, H, -R),
    ...arcColliders(-R, -R, R + 0.2, A0, 0, 3, R, 0, H),
  );

  // Bands that follow the outline: string course, second-floor band, cornice.
  const band = (y: number, h: number, out: number) => {
    const ring = topProfile([...cornerFront(S, -out, 5), ...cornerFront(S, 0.05, 5).reverse()], h);
    part(g, ring, trim, 0, y - h / 2, 0);
  };
  band(GROUND, 0.32, 0.34);
  band(GROUND + FLOOR + 0.55, 0.12, 0.14);
  band(H - 0.3, 0.6, 0.06);
  band(H - 0.08, 0.22, 0.72);
  band(H + 0.09, 0.12, 0.5);

  // Window axes: two per wing bay, three on the curve.
  type Axis = { x: number; z: number; ry: number };
  const axes: Axis[] = [];
  for (let b = 0; b < wings; b++)
    for (const s of [-1, 1]) {
      const along = R + b * BAY + BAY / 2 + s * AXIS;
      axes.push({ x: -along, z: 0, ry: 0 });
      axes.push({ x: 0, z: -along, ry: Math.PI / 2 });
    }
  for (let i = 0; i < 3; i++) {
    const a = A0 + ((Math.PI / 2) * (i + 0.5)) / 3;
    const [x, z] = arc(a);
    axes.push({ x, z, ry: Math.atan2(Math.cos(a), -Math.sin(a)) });
  }
  for (let f = 0; f < floors; f++) {
    axes.forEach((ax, i) => {
      const middle = i === axes.length - 2;
      const bal = f === 1 && middle;
      if (ornate && look) {
        const rank = f === floors - 1 ? "attic" : f === 0 ? "first" : f === 1 ? "second" : "third";
        ornateWindow(penAt(rep, look, ax.x, ax.z, ax.ry), 0, GROUND + f * FLOOR, rank, {
          lit: rnd() < 0.65,
          alt: middle,
        });
        return;
      }
      const y0 = GROUND + f * FLOOR + (bal ? 0.32 : 0.85);
      const h = bal ? 2.75 : f === 0 ? 2.4 : 2.25;
      const head: Head = f === 0 ? "triangle" : f === floors - 1 ? "none" : "flat";
      tallWindow(rep, ax.x, y0, {
        h,
        head,
        ry: ax.ry,
        z: ax.z,
        flowers: f === 0 && i >= axes.length - 3 && !middle,
        lit: rnd() < 0.65,
      });
    });
  }

  if (ornate && look) {
    // Balusters and urns round the roof's edge, small brackets under the cornice.
    const run = cornerFront(S, -0.45, 6);
    for (let i = 0; i < run.length - 1; i++) {
      const [ax, az] = run[i];
      const [bx, bz] = run[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      const ry = Math.atan2(-(bz - az), bx - ax);
      const pen = penAt(rep, look, (ax + bx) / 2, (az + bz) / 2, ry);
      pen.balusters(0, H + 0.15, len, 0.9, 0, 0.34);
      for (let k = 0; k < Math.round(len / 0.34); k++)
        pen.box(-len / 2 + 0.17 + k * 0.34, H - 0.24, 0.17, 0.15, 0.4, -0.4);
      if (i > 0) penAt(rep, look, ax, az, ry).box(0, H + 0.68, 0.4, 1.06, 0.4, -0.2);
    }
  }

  // Middle axis of the curve: a balcony on the second floor carried by two caryatids.
  const mid = A0 + Math.PI / 4;
  const [mx, mz] = arc(mid);
  const yaw = Math.atan2(Math.cos(mid), -Math.sin(mid));
  const bg = new THREE.Group();
  bg.position.set(mx, 0, mz);
  bg.rotation.y = yaw;
  g.add(bg);
  // The balcony's bars are instanced in its own (turned) frame.
  withRepeats(bg, undefined, (r) => balcony(bg, r, 0, GROUND + FLOOR + 0.32, 2.9, 0.9));
  for (const s of [-1, 1]) {
    const fig = caryatid();
    fig.position.set(s * 1.12, GROUND + 0.55, 0.36);
    fig.scale.setScalar(1.27);
    bg.add(fig);
    part(bg, geo.box(0.62, 0.35, 0.62), trim, s * 1.12, GROUND + 0.38, 0.32);
  }

  // Ground floor: shops on both wings (unless the café takes it), a door on the curve.
  if (!o.cafe) {
    for (let b = 0; b < wings; b++) {
      const along = R + b * BAY + BAY / 2;
      for (const [x, z, ry] of [
        [-along, 0, 0],
        [0, -along, Math.PI / 2],
      ] as const) {
        const sg = new THREE.Group();
        sg.position.set(x, 0, z);
        sg.rotation.y = ry;
        shopfront(sg, b % 2 ? C.oxblood : C.timber);
        g.add(sg);
      }
    }
    const dg = timberDoor(1.6, 3.0);
    dg.position.set(mx, 0, mz);
    dg.rotation.y = yaw;
    g.add(dg);
  }
  if (o.sign !== null) {
    const [sx, sz] = arc(A0 + 0.08, R + 0.04);
    const plate = streetSign(o.sign ?? "1., Domgasse");
    plate.position.set(sx, GROUND + 0.6, sz);
    plate.rotation.y = Math.atan2(Math.cos(A0 + 0.08), -Math.sin(A0 + 0.08));
    g.add(plate);
  }

  // Copper mansards over the wings, and the dome on a drum over the corner.
  const copper = M.copper();
  const mans = (len: number) =>
    sideProfile(
      [
        [0.5, 0],
        [-0.55, 2.6],
        [-S / 2, 3.7],
        [-S + 0.55, 2.6],
        [-S, 0],
      ],
      len,
    );
  const len = S - R;
  part(g, mans(len + 0.6), copper, -R - len / 2 + 0.3, H + 0.15, 0);
  part(g, mans(len + 0.6), copper, 0, H + 0.15, -R - len / 2 + 0.3, { ry: Math.PI / 2 });
  for (let b = 0; b < wings; b++)
    for (const s of [-1, 1]) {
      const along = R + b * BAY + BAY / 2 + s * AXIS;
      for (const [x, z, ry] of [
        [-along, -0.45, 0],
        [-0.45, -along, Math.PI / 2],
      ] as const) {
        rep.add(
          "dormer",
          () => geo.box(1.0, 1.35, 1.3),
          () => M.wall(C.trim),
          m4(x, H + 1.0, z, ry),
        );
        rep.add(
          "dormerGlass",
          () => geo.box(0.62, 0.9, 0.05),
          M.litGlass,
          m4(x + Math.sin(ry) * 0.67, H + 0.98, z + Math.cos(ry) * 0.67, ry),
          undefined,
          false,
        );
        rep.add(
          "dormerCapcopper",
          () =>
            frontProfile(
              [
                [-0.65, 0],
                [0.65, 0],
                [0, 0.5],
              ],
              1.45,
            ),
          M.copper,
          m4(x, H + 1.67, z, ry),
        );
      }
    }
  const drumR = R - 0.5;
  const top = H + 0.15;
  part(g, lowCyl(drumR, drumR, 2.6, 12), wall, -R, top + 1.3, -R);
  part(g, lowCyl(drumR + 0.25, drumR + 0.25, 0.25, 12), trim, -R, top + 2.7, -R);
  for (let i = 0; i < 3; i++) {
    const a = A0 + ((Math.PI / 2) * (i + 0.5)) / 3;
    const [x, z] = onArc(-R, -R, drumR + 0.02, a);
    // Oval windows in the drum, turned to face out (yaw first, then the tilt: YXZ).
    part(g, lowCyl(0.42, 0.42, 0.06, 10), M.litGlass(), x, top + 1.35, z, {
      rx: Math.PI / 2,
      ry: Math.atan2(Math.cos(a), -Math.sin(a)),
      sx: 0.8,
      shadow: false,
    }).rotation.order = "YXZ";
  }
  part(
    g,
    lathe(
      [
        [drumR + 0.15, 0],
        [drumR + 0.05, 0.9],
        [drumR * 0.82, 2.1],
        [drumR * 0.48, 3.0],
        [drumR * 0.22, 3.6],
        [0.45, 3.85],
      ],
      12,
    ),
    copper,
    -R,
    top + 2.8,
    -R,
  );
  part(g, lowCyl(0.4, 0.45, 1.0, 8), M.copperDark(), -R, top + 2.8 + 4.3, -R);
  part(g, lowCyl(0.02, 0.55, 0.7, 8), copper, -R, top + 2.8 + 5.15, -R);
  part(g, blob(0.15, 0), M.gold(), -R, top + 2.8 + 5.6, -R);

  rep.flush(g);
  g.userData.height = H;
  return g;
}

/**
 * A caryatid: a draped stone figure with both arms raised to hold up what's above her (one gesture:
 * a tapered robe, a head, raised arms). 2.3 m tall, standing at the origin.
 */
export function caryatid() {
  const g = new THREE.Group();
  const stone = M.stone(C.trim);
  part(
    g,
    lathe(
      [
        [0.34, 0],
        [0.3, 0.6],
        [0.22, 1.2],
        [0.26, 1.55],
        [0.2, 1.75],
        [0.1, 1.82],
      ],
      7,
    ),
    stone,
    0,
    0,
    0,
  );
  part(g, blob(0.17, 1), stone, 0, 2.0, 0.02);
  for (const s of [-1, 1]) part(g, geo.box(0.12, 0.62, 0.12), stone, s * 0.2, 2.02, 0, { rz: -s * 0.35 });
  part(g, geo.box(0.62, 0.14, 0.4), stone, 0, 2.33, 0);
  return g;
}

/** An enamel street sign (item 7): dark blue, white rim, notched corners, district number first. */
export function streetSign(text = "1., Domgasse") {
  const g = new THREE.Group();
  part(g, geo.box(0.74, 0.27, 0.025), M.paint(C.enamel), 0, 0, 0.0125);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.247), signMat(text));
  face.position.z = 0.026;
  g.add(face);
  return g;
}

// --- Baroque gable house -------------------------------------------------------------------------

/** Width of the Baroque house (three window axes). */
export const BAROQUE_W = 6.6;

/**
 * A narrow Baroque town house (item 3): three axes, three floors over the ground floor, giant
 * pilasters, eared window surrounds, and the curling gable on top: a bell-shaped outline with
 * volutes at its foot and shoulders, an oculus and an urn, standing in front of a steep tiled roof.
 */
export function baroqueHouse(o: { wall?: string; floors?: number } = {}) {
  const g = new THREE.Group();
  const W = BAROQUE_W;
  const floors = o.floors ?? 3;
  const H = facadeHeight(floors);
  const wallC = o.wall ?? "#f1e6cf";
  const wall = M.wall(wallC);
  const trim = M.trim();
  const accent = M.wall(THEME ? BAROQUE_ACCENT : C.ochre);
  part(g, geo.box(W, H, DEPTH), wall, 0, H / 2, -DEPTH / 2);
  part(g, geo.box(W, 0.5, 0.12), M.stone(), 0, 0.25, 0.06);
  collide(g, boxC(-W / 2, 0, -DEPTH, W / 2, H, 0.25));
  // Giant pilasters from the string course up, ochre against cream.
  for (const x of [-W / 2 + 0.25, -1.08, 1.08, W / 2 - 0.25])
    part(g, geo.box(0.5, H - GROUND, 0.14), accent, x, (H + GROUND) / 2, 0.07);
  part(g, geo.box(W, 0.32, 0.36), trim, 0, GROUND, 0.18);
  part(g, geo.box(W + 0.1, 0.24, 0.7), trim, 0, H - 0.1, 0.3);
  part(g, geo.box(W, 0.5, 0.08), accent, 0, H - 0.45, 0.04);

  // Ground floor: arched door between two arched windows.
  part(g, frontProfile(roundArchPts(2.2, 3.0, 8), 0.12), trim, 0, 0, 0.12);
  const d = timberDoor(1.6, 3.0);
  d.position.set(0, 0, 0.22);
  g.add(d);
  part(g, frontProfile(roundArchPts(1.6, 3.0, 8), 0.06), M.litGlass(), 0, 0, 0.16, { shadow: false });
  for (const s of [-1, 1]) {
    part(g, frontProfile(roundArchPts(1.4, 2.1, 8), 0.08), trim, s * 2.15, 0.9, 0.08);
    part(g, frontProfile(roundArchPts(1.1, 2.0, 8), 0.06), M.litGlass(), s * 2.15, 1.0, 0.11, { shadow: false });
  }

  const rep = new Repeats();
  for (let f = 0; f < floors; f++)
    for (const x of [-2.15, 0, 2.15]) {
      const y0 = GROUND + f * FLOOR + 0.8;
      tallWindow(rep, x, y0, {
        h: 2.25,
        head: f === 0 ? "segment" : f === 1 ? "triangle" : "flat",
        flowers: f === 0 && x === 0,
        open: f === 1 && x === 2.15,
        lit: (f + Math.round(x)) % 3 !== 1,
      });
      // The ears: little blocks at the top corners of the surround.
      for (const s of [-1, 1]) rep.add("ear", () => geo.box(0.2, 0.2, 0.1), M.trim, m4(x + s * 0.83, y0 + 2.25, 0.09));
    }
  rep.flush(g);

  // The gable: outline traced once (right half, mirrored), a trim-colored copy behind it as a rim.
  const half: [number, number][] = [
    [3.3, 0],
    [3.48, 0.3],
    [3.42, 0.66],
    [3.12, 0.88],
    [2.7, 0.92],
    [2.42, 1.15],
    [2.24, 1.65],
    [2.2, 2.15],
    [2.42, 2.42],
    [2.5, 2.8],
    [2.3, 3.1],
    [1.9, 3.2],
    [1.55, 3.42],
    [1.35, 3.9],
    [1.42, 4.02],
    [1.2, 4.4],
    [0.8, 4.66],
    [0.4, 4.78],
  ];
  const outline: [number, number][] = [
    ...half,
    [0, 4.82],
    ...half.map(([x, y]) => [-x, y] as [number, number]).reverse(),
  ];
  const rim: [number, number][] = outline.map(([x, y]) => [x * 1.035, y * 1.025 + (y > 0 ? 0.04 : 0)]);
  part(g, frontProfile(rim, 0.3), trim, 0, H, 0.08);
  part(g, frontProfile(outline, 0.36), wall, 0, H, 0.12);
  for (const s of [-1, 1]) {
    part(g, lowCyl(0.26, 0.26, 0.14, 10), trim, s * 3.08, H + 0.55, 0.33, { rx: Math.PI / 2 });
    part(g, lowCyl(0.2, 0.2, 0.14, 10), trim, s * 2.3, H + 2.78, 0.33, { rx: Math.PI / 2 });
    part(g, geo.box(0.36, 2.6, 0.1), accent, s * 1.08, H + 1.4, 0.33);
  }
  part(g, lowCyl(0.62, 0.62, 0.1, 12), trim, 0, H + 2.4, 0.33, { rx: Math.PI / 2 });
  part(g, lowCyl(0.48, 0.48, 0.1, 12), M.litGlass(), 0, H + 2.4, 0.36, { rx: Math.PI / 2, shadow: false });
  part(g, geo.box(2.2, 0.16, 0.42), trim, 0, H + 3.95, 0.3);
  part(
    g,
    lathe(
      [
        [0.18, 0],
        [0.3, 0.2],
        [0.22, 0.5],
        [0.1, 0.62],
        [0.16, 0.8],
        [0.02, 1.0],
      ],
      8,
    ),
    trim,
    0,
    H + 4.8,
    0.2,
  );
  // Steep tiled roof behind the gable, ridge running back from the street.
  part(
    g,
    frontProfile(
      [
        [-W / 2 - 0.15, 0],
        [W / 2 + 0.15, 0],
        [0, 4.6],
      ],
      DEPTH - 0.2,
    ),
    M.roofTile(),
    0,
    H,
    -DEPTH / 2 - 0.1,
  );
  part(g, geo.box(0.55, 1.4, 0.7), M.chimney(), 1.5, H + 3.4, -DEPTH + 2.5);
  g.userData.height = H + 5.8;
  return g;
}
