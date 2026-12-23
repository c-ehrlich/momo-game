import * as THREE from "three";
import { geo, glows, grime, m4, mat, part } from "../../../engine/kit";
import { M } from "./palette";
import { Repeats, blob, frontProfile, lathe, lowCyl, sideProfile, withRepeats } from "./shapes";
import { THEME, type HouseLook } from "./theme";

/**
 * Viennese stucco for the façade modules: banded ground floors with arched shops and portals, windows
 * framed by little columns under pediments, balusters, garlands, giant pilasters, oriels, a deep
 * cornice on brackets, and urns on the attic. Every piece is instanced and tinted per house, so all
 * houses share one draw call per kind of piece.
 *
 * What goes where follows the city's catalogue of Gründerzeit ornament (Werkstattbericht 133): the
 * decoration is richest on the first floor and gets lighter with every floor above it.
 */

const BAY = 4.4;
const DEPTH = 10;
const GROUND = 4.5;
const FLOOR = 3.5;
const AXIS = 1.1;
const WIN_W = 1.2;

const stucco = () => grime(mat("#ffffff", { rough: 0.9 }), 0.7);
const painted = () => grime(mat("#fefefe", { rough: 0.5 }), 0.2);
const gilt = () => grime(mat("#e3b445", { rough: 0.35 }), 0);
const litPane = () =>
  glows(grime(mat(THEME!.glass, { rough: 0.2, emissive: "#ffd9a0", emissiveIntensity: 0.04 }), 0), 1.3);
const darkPane = () => grime(mat(THEME!.glass, { rough: 0.2 }), 0);

const unit = () => geo.box(1, 1, 1);
const baluster = () =>
  lathe(
    [
      [0.06, 0],
      [0.105, 0.3],
      [0.05, 0.75],
      [0.07, 1],
    ],
    5,
  );
const urnGeo = () =>
  lathe(
    [
      [0.16, 0],
      [0.07, 0.12],
      [0.26, 0.4],
      [0.22, 0.62],
      [0.28, 0.7],
      [0.05, 0.95],
    ],
    7,
  );
const scroll = () =>
  sideProfile(
    [
      [0, 0],
      [0, -1],
      [0.3, -0.92],
      [1, -0.3],
      [1, 0],
    ],
    1,
  );
const triPed = () =>
  frontProfile(
    [
      [-0.95, 0],
      [0.95, 0],
      [0, 0.46],
    ],
    0.3,
  );
function arcPts(half: number, rise: number, n = 7): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 - 1;
    pts.push([t * half, rise * (1 - t * t)]);
  }
  return pts;
}
const segPed = () => frontProfile(arcPts(0.95, 0.42), 0.3);
/** A Baroque brow: a wavy hood that swells over the middle of the window. */
const brow = () => {
  const top: [number, number][] = [
    [-1, 0.1],
    [-0.66, 0.12],
    [-0.4, 0.3],
    [0, 0.46],
    [0.4, 0.3],
    [0.66, 0.12],
    [1, 0.1],
  ];
  return frontProfile([...top, ...top.map(([x, y]) => [x * 0.96, y - 0.17] as [number, number]).reverse()], 0.34);
};
const garland = () => {
  const g = new THREE.TorusGeometry(0.36, 0.065, 4, 7, Math.PI);
  g.deleteAttribute("uv");
  g.rotateZ(Math.PI);
  g.scale(1, 0.62, 1);
  return g;
};
/** Outline of an opening with a flat elliptical arch. */
function archPts(w: number, spring: number, rise: number, n = 8): [number, number][] {
  const pts: [number, number][] = [[-w / 2, 0]];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI - (Math.PI * i) / n;
    pts.push([(Math.cos(a) * w) / 2, spring + Math.sin(a) * rise]);
  }
  pts.push([w / 2, 0]);
  return pts;
}
/** The frame round such an opening (open at the bottom). */
function archFrame(w: number, spring: number, rise: number, t: number) {
  const inner = archPts(w, spring, rise);
  const outer = archPts(w + t * 2, spring, rise + t);
  return [...outer, ...inner.reverse()];
}

/** Adds instanced pieces in a wall's frame: `x` along it, `z` out from it, turned with it. */
class Pen {
  constructor(
    readonly r: Repeats,
    readonly look: HouseLook,
    private ox = 0,
    private oz = 0,
    private ry = 0,
  ) {
    this.dusk = `#${new THREE.Color(look.wall).multiply(new THREE.Color("#b9a795")).getHexString()}`;
  }
  private dusk: string;
  /** The same pen at another spot of the wall (an oriel's front, a corner's axis). */
  moved(x: number, z: number, ry = 0) {
    return new Pen(this.r, this.look, x, z, ry);
  }
  private at(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) {
    const c = Math.cos(this.ry);
    const s = Math.sin(this.ry);
    return m4(this.ox + x * c + z * s, y, this.oz - x * s + z * c, this.ry, sx, sy, sz, rx);
  }
  /** A box `w` × `h` with its middle at (x, y), standing `d` out from `z`. */
  box(x: number, y: number, w: number, h: number, d: number, z = 0, color = this.look.trim) {
    this.r.add("o.box", unit, stucco, this.at(x, y, z + d / 2, w, h, d), color, w > 3);
  }
  /** Painted shade under something that sticks out: toon light alone leaves a façade in shadow flat. */
  shade(x: number, y: number, w: number, h: number, z = 0) {
    this.r.add("o.box", unit, stucco, this.at(x, y - h / 2, z + 0.012, w, h, 0.024), this.dusk, false);
  }
  piece(key: string, g: () => THREE.BufferGeometry, x: number, y: number, z: number, s = [1, 1, 1], color?: string) {
    this.r.add(`o.${key}`, g, stucco, this.at(x, y, z, s[0], s[1], s[2]), color ?? this.look.trim, false);
  }
  /** A round piece lying against the wall (rosettes, medallions). */
  disc(x: number, y: number, z: number, rad: number, d: number, color?: string, gold = false) {
    const m = this.at(x, y, z + d / 2, rad, d, rad, Math.PI / 2);
    if (gold) this.r.add("o.gdisc", () => lowCyl(0.86, 1, 1, 10), gilt, m, undefined, false);
    else this.r.add("o.disc", () => lowCyl(0.8, 1, 1, 8), stucco, m, color ?? this.look.trim, false);
  }
  gold(x: number, y: number, w: number, h: number, d: number, z = 0) {
    this.r.add("o.gold", unit, gilt, this.at(x, y, z + d / 2, w, h, d), undefined, false);
  }
  paint(x: number, y: number, w: number, h: number, d: number, z: number, color: string) {
    this.r.add("o.paint", unit, painted, this.at(x, y, z + d / 2, w, h, d), color, false);
  }
  pane(x: number, y: number, w: number, h: number, z: number, lit: boolean) {
    this.r.add(
      lit ? "o.lit" : "o.dark",
      unit,
      lit ? litPane : darkPane,
      this.at(x, y, z, w, h, 0.05),
      undefined,
      false,
    );
  }
  /** Balusters under a rail, between posts: a parapet `w` wide, `h` tall, its foot at y. */
  balusters(x: number, y: number, w: number, h: number, z: number, step = 0.31) {
    this.box(x, y + 0.05, w, 0.1, 0.2, z - 0.1);
    this.box(x, y + h - 0.06, w, 0.12, 0.26, z - 0.13);
    const n = Math.max(2, Math.round(w / step));
    for (let i = 0; i < n; i++)
      this.piece("baluster", baluster, x - w / 2 + ((i + 0.5) * w) / n, y + 0.1, z, [1, h - 0.22, 1]);
  }
}

/** A double casement with two top lights, `h` tall, its sill at y0. */
function sash(p: Pen, x: number, y0: number, h: number, lit: boolean, w = WIN_W) {
  const f = p.look.frame;
  p.pane(x, y0 + h / 2, w, h, 0.09, lit);
  for (const s of [-1, 1]) p.paint(x + s * (w / 2 - 0.045), y0 + h / 2, 0.09, h, 0.05, 0.1, f);
  p.paint(x, y0 + h / 2, 0.12, h, 0.06, 0.1, f);
  p.paint(x, y0 + h * 0.7, w, 0.1, 0.06, 0.1, f);
  p.paint(x, y0 + 0.05, w, 0.1, 0.05, 0.1, f);
  p.paint(x, y0 + h - 0.045, w, 0.09, 0.05, 0.1, f);
}

/** Flowers and a green box under a window. */
function flowers(p: Pen, x: number, y0: number, z = 0.2) {
  p.paint(x, y0 + 0.06, 1.2, 0.22, 0.24, z, "#6b4a38");
  for (let i = 0; i < 5; i++)
    p.r.add(
      "o.bloom",
      () => blob(0.14),
      () => M.leaf("#ffffff"),
      // The pen's frame, by way of a tiny pen of its own.
      p["at"](x - 0.44 + i * 0.22, y0 + 0.24 + (i % 2) * 0.05, z + 0.14, 1.1, 0.9, 1),
      i % 2 ? "#5d8a47" : "#d8453f",
      false,
    );
}

export type Rank = "first" | "second" | "third" | "attic";

/** One window axis, dressed by the house's kind and the floor's rank. */
export function ornateWindow(
  p: Pen,
  x: number,
  floorY: number,
  rank: Rank,
  o: { lit?: boolean; flowers?: boolean; alt?: boolean } = {},
) {
  const { kind, wall } = p.look;
  const lit = o.lit ?? true;
  const attic = rank === "attic";
  const h = attic ? 1.45 : rank === "third" ? 1.95 : 2.1;
  const y0 = floorY + (attic ? 1.0 : 0.95);
  const top = y0 + h;
  p.box(x, y0 + h / 2, WIN_W + 0.34, h + 0.26, 0.08);
  // The window sits back in its frame: shade along the top of the pane, and under the sill.
  p.paint(x, top - 0.07, WIN_W, 0.14, 0.012, 0.115, "#33404b");
  p.shade(x, y0 - 0.17, WIN_W + 0.5, 0.13);
  sash(p, x, y0, h, lit);

  if (kind === "secession" || kind === "flowers") {
    // Flat and geometric: a thin sill, a gold drop between the windows, no pediments.
    p.box(x, y0 - 0.12, WIN_W + 0.44, 0.1, 0.2);
    if (attic) return;
    if (kind === "secession") {
      if (rank === "third") {
        // A wreath of gold leaves over the top windows.
        p.disc(x, top + 0.46, 0, 0.3, 0.07, undefined, true);
        p.disc(x, top + 0.46, 0.05, 0.17, 0.05);
        for (const s of [-1, 1]) p.gold(x + s * 0.52, top + 0.46, 0.36, 0.1, 0.05);
      } else p.gold(x, top + 0.26, WIN_W + 0.34, 0.09, 0.05);
    }
    if (o.flowers) flowers(p, x, y0);
    return;
  }

  if (kind === "baroque") {
    p.box(x, y0 - 0.13, WIN_W + 0.6, 0.14, 0.26);
    // Ears at the top of the frame, and a panel under the sill.
    for (const s of [-1, 1]) p.box(x + s * 0.8, top - 0.02, 0.2, 0.3, 0.12);
    if (attic) return;
    p.box(x, y0 - 0.46, WIN_W + 0.1, 0.36, 0.06);
    if (rank === "third") p.box(x, top + 0.24, WIN_W + 0.55, 0.14, 0.26);
    else {
      p.piece("brow", brow, x, top + 0.2, 0.17);
      p.piece("shell", () => blob(0.2, 0), x, top + 0.24, 0.12, [1, 0.9, 0.6]);
    }
    if (rank === "first") p.piece("garland", garland, x, y0 - 0.32, 0.1, [1.1, 0.9, 1]);
    if (o.flowers) flowers(p, x, y0, 0.26);
    return;
  }

  // Ringstraße.
  if (attic) {
    p.box(x, y0 - 0.12, WIN_W + 0.44, 0.12, 0.2);
    p.box(x, top + 0.16, 0.26, 0.34, 0.16);
    return;
  }
  p.box(x, y0 - 0.12, WIN_W + 0.56, 0.14, 0.3);
  if (rank === "first") {
    // Little columns carry an entablature and a pediment; balusters under the sill.
    for (const s of [-1, 1]) {
      const cx = x + s * 0.77;
      p.piece("column", () => lowCyl(0.085, 0.105, 1, 7), cx, y0 + h / 2, 0.19, [1, h - 0.24, 1]);
      p.box(cx, y0 + 0.07, 0.26, 0.14, 0.3);
      p.box(cx, top - 0.07, 0.28, 0.16, 0.32);
    }
    p.box(x, top + 0.13, 1.84, 0.24, 0.34);
    if (o.alt) p.piece("segPed", segPed, x, top + 0.25, 0.2);
    else p.piece("triPed", triPed, x, top + 0.25, 0.2);
    p.piece("shell", () => blob(0.2, 0), x, top + 0.4, 0.36, [0.85, 0.7, 0.4], wall);
    p.balusters(x, floorY + 0.24, WIN_W + 0.3, 0.56, 0.14, 0.3);
  } else if (rank === "second") {
    p.box(x, floorY + 0.52, WIN_W + 0.3, 0.52, 0.06);
    p.piece("garland", garland, x, floorY + 0.68, 0.1);
    for (const s of [-1, 1]) {
      p.disc(x + s * 0.4, floorY + 0.68, 0.06, 0.08, 0.1);
      p.piece("scroll", scroll, x + s * 0.76, top + 0.24, 0.03, [0.16, 0.42, 0.26]);
    }
    p.box(x, top + 0.3, 1.8, 0.14, 0.36);
    p.piece("shell", () => blob(0.2, 0), x, top + 0.1, 0.14, [0.9, 1, 0.7]);
  } else {
    for (const s of [-1, 1]) p.piece("scroll", scroll, x + s * 0.55, y0 - 0.18, 0.02, [0.14, 0.26, 0.22]);
    p.box(x, top + 0.2, 1.7, 0.12, 0.24);
    p.box(x, top + 0.04, 0.26, 0.4, 0.18);
  }
  if (o.flowers && rank !== "first") flowers(p, x, y0, 0.28);
}

/** A giant pilaster over several floors, with a base and a curled capital. */
function pilaster(p: Pen, x: number, y0: number, y1: number, w = 0.4) {
  p.box(x, (y0 + y1) / 2, w, y1 - y0, 0.13);
  p.box(x, y0 + 0.16, w + 0.12, 0.32, 0.2);
  p.box(x, y1 - 0.06, w + 0.18, 0.12, 0.27);
  p.box(x, y1 - 0.27, w + 0.02, 0.3, 0.2);
  for (const s of [-1, 1]) p.disc(x + s * (w / 2 - 0.02), y1 - 0.22, 0.12, 0.12, 0.12);
}

/** A wrought-iron balcony (green for the Secession houses), its floor at y. */
function ironBalcony(p: Pen, y: number, w: number, d: number) {
  p.box(0, y - 0.08, w, 0.16, d);
  for (const s of [-1, 1]) p.piece("scroll", scroll, s * (w / 2 - 0.35), y - 0.16, 0, [0.24, 0.62, d - 0.12]);
  const c = p.look.iron;
  p.paint(0, y + 0.98, w, 0.07, 0.07, d - 0.09, c);
  p.paint(0, y + 0.12, w, 0.05, 0.05, d - 0.08, c);
  for (const s of [-1, 1]) p.paint(s * (w / 2 - 0.03), y + 0.98, 0.06, 0.07, d - 0.05, 0, c);
  const n = Math.round(w / 0.2);
  for (let i = 0; i <= n; i++) p.paint(-w / 2 + 0.02 + (i * (w - 0.04)) / n, y + 0.55, 0.035, 0.85, 0.035, d - 0.07, c);
  for (let i = 0; i < 3; i++)
    p.r.add(
      "o.curl",
      () => new THREE.TorusGeometry(0.2, 0.03, 4, 10),
      painted,
      p["at"](((i - 1) * w) / 3, y + 0.55, d - 0.04, 1, 1, 1),
      c,
      false,
    );
}

/** The banded ground floor of one bay: an arched shop, a portal or two arched windows. */
export function ornateGround(
  g: THREE.Group,
  rep: Repeats | undefined,
  look: HouseLook,
  kind: "shop" | "door" | "windows",
  o: { lit: boolean; awning: boolean; door: (w: number, h: number) => THREE.Group },
) {
  withRepeats(g, rep, (r) => {
    const p = new Pen(r, look);
    // Rustication: deep bands with shadow gaps between them.
    p.box(0, 0.28, BAY, 0.56, 0.2, 0, look.base);
    for (let i = 0; i < 6; i++) p.box(0, 0.9 + i * 0.62, BAY, 0.54, 0.1, 0, look.base);
    if (kind === "shop") {
      const [w, spring, rise] = [3.2, 2.75, 0.75];
      p.piece("shopArch", () => frontProfile(archFrame(w, spring, rise, 0.26), 0.2), 0, 0, 0.13);
      r.add(
        "o.shopTimber",
        () => frontProfile(archPts(w, spring, rise), 0.08),
        painted,
        m4(0, 0, 0.1),
        look.timber,
        false,
      );
      p.pane(-0.52, 1.6, 1.9, 1.95, 0.15, true);
      p.pane(1.03, 1.45, 0.8, 2.2, 0.15, true);
      p.pane(-0.52, 2.98, 1.7, 0.42, 0.15, true);
      p.pane(0.95, 2.95, 0.7, 0.36, 0.15, true);
      p.paint(-0.52, 1.6, 0.07, 1.95, 0.05, 0.16, look.timber);
      p.box(0, spring + rise + 0.16, 0.36, 0.56, 0.32);
      if (o.awning) {
        for (let i = 0; i < 6; i++)
          r.add(
            "o.awning",
            () =>
              sideProfile(
                [
                  [0.15, 0.7],
                  [0.15, 0.64],
                  [1.1, 0.02],
                  [1.1, -0.2],
                  [1.14, -0.2],
                  [1.14, 0.06],
                ],
                0.55,
              ),
            () => M.cloth("#ffffff"),
            m4(-1.375 + i * 0.55, 2.62, 0),
            i % 2 ? "#f6eedb" : look.awning,
            true,
          );
      }
    } else if (kind === "door") {
      // The portal: two columns carry a heavy hood, a timber double door under a fanlight.
      const [w, spring, rise] = [1.9, 2.5, 0.95];
      p.piece("doorArch", () => frontProfile(archFrame(w, spring, rise, 0.24), 0.22), 0, 0, 0.14);
      r.add("o.doorBack", () => frontProfile(archPts(w, spring, rise), 0.06), litPane, m4(0, 0, 0.1), undefined, false);
      const d = o.door(1.7, 2.5);
      d.position.z = 0.13;
      g.add(d);
      p.box(0, 2.56, w, 0.13, 0.16, 0.1);
      for (const s of [-0.5, 0, 0.5]) p.paint(s, 2.98, 0.06, 0.7 - Math.abs(s) * 0.4, 0.05, 0.13, look.frame);
      for (const s of [-1, 1]) {
        p.box(s * 1.55, 0.35, 0.52, 0.7, 0.5);
        p.piece("bigColumn", () => lowCyl(0.17, 0.21, 1, 9), s * 1.55, 2.0, 0.28, [1, 2.6, 1]);
        p.box(s * 1.55, 3.4, 0.5, 0.22, 0.5);
        p.disc(s * 1.38, 3.36, 0.4, 0.12, 0.14);
        p.disc(s * 1.72, 3.36, 0.4, 0.12, 0.14);
      }
      p.box(0, 3.72, 3.7, 0.42, 0.56);
      p.box(0, 3.98, 3.9, 0.12, 0.7);
      p.piece("shell", () => blob(0.2, 0), 0, 3.5, 0.34, [1.3, 1.5, 1]);
    } else {
      for (const s of [-1, 1]) {
        const x = s * AXIS;
        const [w, spring, rise] = [1.2, 1.9, 0.6];
        p.piece("winArch", () => frontProfile(archFrame(w, spring, rise, 0.2), 0.18), x, 1.0, 0.12);
        r.add(
          o.lit ? "o.winLit" : "o.winDark",
          () => frontProfile(archPts(w, spring, rise), 0.05),
          o.lit ? litPane : darkPane,
          m4(x, 1.0, 0.11),
          undefined,
          false,
        );
        p.paint(x, 2.2, 0.1, 2.4, 0.05, 0.12, look.frame);
        p.paint(x, 2.88, w, 0.1, 0.05, 0.12, look.frame);
        p.box(x, 0.94, w + 0.5, 0.14, 0.3);
        p.box(x, 3.66, 0.3, 0.5, 0.3);
      }
    }
  });
}

/** Deterministic flowers for the Majolika house: they climb from the first floor and fill the top. */
function majolika(p: Pen, H: number, rnd: () => number) {
  const petals = ["#e2708f", "#d4506f", "#f0a3b0", "#e2708f", "#5f9fbd"];
  const bloom = (x: number, y: number, r: number) => {
    p.disc(x, y, 0.03, r, 0.07, petals[Math.floor(rnd() * petals.length)]);
    p.disc(x, y, 0.09, r * 0.4, 0.04, "#f8e3a0");
  };
  // Stems climb the piers between the windows; blossoms get bigger and closer toward the cornice.
  for (const x of [-1.92, 0, 1.92]) {
    let side = 1;
    for (let y = GROUND + 0.6; y < H - 1; y += 0.42) {
      const k = (y - GROUND) / (H - GROUND);
      const sway = Math.sin(y * 1.9 + x) * 0.1;
      p.paint(x + sway, y, 0.07, 0.46, 0.03, 0, "#6a9c60");
      side = -side;
      if (rnd() < 0.35 + k * 0.6) bloom(x + sway + side * 0.1, y, 0.14 + k * 0.1);
      else p.disc(x + sway + side * 0.14, y + 0.1, 0.01, 0.11, 0.04, "#86b572");
    }
  }
  // Over and between the top windows it's all flowers.
  for (let i = 0; i < 12; i++) {
    const x = -BAY / 2 + 0.18 + i * (BAY / 12);
    const y = H - 0.72 + Math.sin(i * 1.05) * 0.13;
    p.disc(x + 0.18, y - 0.22, 0.01, 0.13, 0.04, "#86b572");
    bloom(x, y, 0.2);
  }
}

/** Everything above the ground floor of one bay: windows, orders, oriel or balcony, cornice, roof. */
export function ornateUpper(
  g: THREE.Group,
  rep: Repeats | undefined,
  look: HouseLook,
  o: {
    floors: number;
    H: number;
    edgeL: boolean;
    edgeR: boolean;
    balcony: boolean;
    oriel: boolean;
    flowers: number[];
    /** Balusters and urns along the roof's edge instead of dormers. */
    crown: boolean;
    alt: boolean;
    roof: boolean;
    chimney: boolean;
    rnd: () => number;
  },
) {
  const { floors, H, rnd } = o;
  const { kind } = look;
  const modern = kind === "secession" || kind === "flowers";
  withRepeats(g, rep, (r) => {
    const wallPen = new Pen(r, look);
    // String course over the ground floor.
    wallPen.box(0, GROUND, BAY, 0.24, 0.42);
    wallPen.box(0, GROUND - 0.2, BAY, 0.16, 0.24);
    const hasAttic = floors >= 3;
    const main = hasAttic ? floors - 1 : floors;
    const mainTop = GROUND + main * FLOOR;

    wallPen.shade(0, GROUND - 0.28, BAY, 0.2, 0.1);
    // The oriel: the middle bay steps out over the street on brackets.
    const OUT = 0.75;
    let p = wallPen;
    const oriel = o.oriel && main >= 2;
    if (oriel) {
      const y0 = GROUND + 0.2;
      wallPen.box(0, (y0 + mainTop) / 2, BAY - 0.3, mainTop - y0, OUT, 0, look.wall);
      wallPen.box(0, y0, BAY - 0.2, 0.26, OUT + 0.14);
      for (const s of [-1, 1]) wallPen.piece("scroll", scroll, s * 1.5, y0 - 0.1, 0, [0.4, 1.0, OUT]);
      wallPen.box(0, mainTop + 0.02, BAY - 0.05, 0.24, OUT + 0.28);
      if (modern) wallPen.gold(0, mainTop - 0.2, BAY - 0.3, 0.1, 0.04, OUT);
      else wallPen.balusters(0, mainTop + 0.14, BAY - 0.3, 0.66, OUT);
      p = wallPen.moved(0, OUT);
    }

    for (let f = 0; f < floors; f++) {
      const y = GROUND + f * FLOOR;
      const attic = hasAttic && f === floors - 1;
      const rank: Rank = attic ? "attic" : f === 0 ? "first" : f === 1 ? "second" : "third";
      for (const s of [-1, 1])
        ornateWindow(attic ? wallPen : p, s * AXIS, y + (f === 0 ? 0.06 : 0), rank, {
          lit: rnd() < 0.6,
          flowers: o.flowers.includes(f * 2 + (s > 0 ? 1 : 0)),
          alt: o.alt,
        });
      // A band between the floors; the main floors are tied together by the pilasters instead.
      if (f > 0 && !attic && !modern) p.box(0, y + 0.08, oriel ? BAY - 0.3 : BAY, 0.12, 0.12);
    }
    if (hasAttic && !oriel) {
      wallPen.box(0, mainTop + 0.1, BAY, 0.2, modern ? 0.16 : 0.36);
      if (!modern) wallPen.box(0, mainTop - 0.06, BAY, 0.12, 0.2);
      wallPen.shade(0, mainTop - (modern ? 0 : 0.12), BAY, 0.2);
    }

    // Giant order: pilasters between the bays, from the string course to the attic.
    const inset = oriel ? 0.36 : 0.21;
    const lines: number[] = [];
    if (o.edgeL || oriel) lines.push(-BAY / 2 + inset);
    else lines.push(-BAY / 2);
    if (o.edgeR || oriel) lines.push(BAY / 2 - inset);
    const top = mainTop - 0.02;
    for (const x of lines) {
      if (kind === "flowers") continue;
      if (kind === "secession") {
        // Flat strips, each with a gold medallion and laurel drops.
        p.box(x, (GROUND + H) / 2, 0.34, H - GROUND - 0.9, 0.08);
        p.disc(x, mainTop - 0.75, 0.08, 0.36, 0.1, undefined, true);
        p.disc(x, mainTop - 0.75, 0.16, 0.2, 0.05, "#fffaf0");
        for (const k of [-1, 0, 1])
          p.gold(x + k * 0.13, mainTop - 2.1 + Math.abs(k) * 0.3, 0.08, 1.8 - Math.abs(k) * 0.6, 0.05, 0.08);
      } else if (kind === "baroque" || o.edgeL || o.edgeR || oriel)
        pilaster(p, x, GROUND + 0.16, top, kind === "baroque" ? 0.44 : 0.36);
    }
    if (kind === "baroque" && !oriel) pilaster(p, 0, GROUND + 0.16, top, 0.34);
    if (kind === "flowers") majolika(wallPen, H, rnd);

    if (o.balcony && !oriel) {
      if (kind === "ring") {
        // Stone balcony on big scrolls.
        const w = BAY - 0.7;
        p.box(0, GROUND + 0.2, w, 0.18, 0.95);
        for (const s of [-1, 1]) p.piece("scroll", scroll, s * 1.35, GROUND + 0.12, 0, [0.4, 0.95, 0.85]);
        p.balusters(0, GROUND + 0.29, w, 0.86, 0.82);
        for (const s of [-1, 1]) p.box(s * (w / 2 - 0.1), GROUND + 0.72, 0.24, 0.9, 0.24, 0.7);
      } else ironBalcony(p, GROUND + 0.32, BAY - 0.6, 0.85);
    }

    // The cornice.
    const c = wallPen;
    c.shade(0, H - (modern ? 0.16 : 0.15), BAY, modern ? 0.62 : 0.5);
    if (modern) {
      c.gold(0, H - 0.42, BAY, 0.12, 0.05);
      c.box(0, H - 0.06, BAY, 0.2, 1.15);
      for (let i = 0; i < 6; i++) c.gold(-BAY / 2 + 0.37 + i * 0.733, H - 0.22, 0.18, 0.14, 0.8);
      c.box(0, H + 0.1, BAY, 0.14, 1.0);
    } else {
      c.box(0, H - 0.72, BAY, 0.12, 0.16);
      if (kind === "ring") {
        for (let i = 0; i < 4; i++) {
          const x = -BAY / 2 + 0.55 + i * 1.1;
          c.piece("scroll", scroll, x, H - 0.14, 0, [0.28, 0.56, 0.74]);
          c.disc(i < 3 ? x + 0.55 : -BAY / 2, H - 0.42, 0.02, 0.17, 0.09);
        }
      } else for (let i = 0; i < 11; i++) c.box(-BAY / 2 + 0.2 + i * 0.4, H - 0.24, 0.22, 0.18, 0.46);
      c.box(0, H - 0.05, BAY, 0.2, 0.92);
      c.box(0, H + 0.1, BAY, 0.12, 1.06);
    }

    if (!o.roof) return;
    if (o.crown) {
      const y = H + 0.16;
      if (modern) {
        c.box(0, y + 0.35, BAY, 0.7, 0.24, 0.3);
        c.box(0, y + 0.74, BAY, 0.1, 0.36, 0.24);
        c.disc(-BAY / 2, y + 0.4, 0.54, 0.24, 0.08, undefined, true);
      } else {
        c.balusters(0, y, BAY, 0.9, 0.5, 0.36);
        const ends = [o.edgeL ? -BAY / 2 + 0.25 : -BAY / 2, ...(o.edgeR ? [BAY / 2 - 0.25] : [])];
        for (const x of ends) {
          c.box(x, y + 0.52, 0.46, 1.04, 0.46, 0.27);
          c.piece("urn", urnGeo, x, y + 1.04, 0.5, [1.15, 1.15, 1.15]);
        }
      }
    }
    const m = roofMat(look);
    for (const s of o.crown ? [] : [0]) {
      r.add("o.dormer", () => geo.box(1.1, 1.2, 1.9), stucco, m4(s * AXIS, H + 0.95, -1.3), look.trim, false);
      r.add("o.dormerPane", () => geo.box(0.66, 0.78, 0.05), litPane, m4(s * AXIS, H + 1.0, -0.33), undefined, false);
      r.add(
        `o.dormerCap${look.roof}`,
        () => frontProfile(arcPts(0.75, 0.5), 2.1),
        () => m,
        m4(s * AXIS, H + 1.54, -1.3),
        undefined,
        false,
      );
    }
    // A low-pitched roof set back behind the cornice (Vienna's, not a Paris mansard).
    part(
      g,
      sideProfile(
        [
          [0.55, 0],
          [0.4, 0.12],
          [-DEPTH / 2, 3.3],
          [-DEPTH - 0.1, 0],
        ],
        BAY,
      ),
      m,
      0,
      H + 0.15,
      0,
    );
    if (o.chimney) part(g, geo.box(1.5, 1.3, 0.6), M.wall(look.wall), (rnd() - 0.5) * 1.8, H + 3.4, -DEPTH / 2 - 0.9);
  });
}

export const roofMat = (look: HouseLook) => grime(mat(look.roof, { rough: 0.85 }), 1.2);

/** A pen for pieces that place their own window axes (the corner house). */
export const penAt = (r: Repeats, look: HouseLook, x: number, z: number, ry: number) => new Pen(r, look, x, z, ry);
