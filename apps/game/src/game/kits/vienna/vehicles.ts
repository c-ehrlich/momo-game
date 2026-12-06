import * as THREE from "three";
import { geo, m4, mat, part } from "../../../engine/kit";
import { C, M } from "./palette";
import { Repeats, blob, boxC, collide, lowCyl, ring, sideProfile, topProfile } from "./shapes";
import { WIRE_Y } from "./street";
import { routeMat } from "./textures";

/**
 * Vehicles of the Vienna kit. Each faces +z, origin on the ground (the tram: on the rail heads,
 * between the rails). They record colliders like every piece; in a level, a moving vehicle becomes a
 * kinematic body (`kinematicBody` in shapes.ts) and the level stops it while she stands in its way.
 */

/** Half the tram's length over its straight sides; the rounded ends add `TRAM_END` each. */
const TRAM_HALF = 4.4;
const TRAM_END = 1.2;
const TRAM_HW = 1.15;
/** Overall length of the tram. */
export const TRAM_LENGTH = 2 * (TRAM_HALF + TRAM_END);

function tramOutline(pad: number, segs = 6): [number, number][] {
  const pts: [number, number][] = [];
  for (let i = 0; i <= segs; i++) {
    const a = (Math.PI * i) / segs;
    pts.push([(TRAM_HW + pad) * Math.cos(a), TRAM_HALF + (TRAM_END + pad) * Math.sin(a)]);
  }
  for (let i = 0; i <= segs; i++) {
    const a = Math.PI + (Math.PI * i) / segs;
    pts.push([(TRAM_HW + pad) * Math.cos(a), -TRAM_HALF + (TRAM_END + pad) * Math.sin(a)]);
  }
  return pts;
}

/**
 * A red-and-cream Viennese tram (item 19), the classic single car: red skirt, a cream band round
 * the windows, a grey roof with a clerestory, rounded ends with a headlight and a line number,
 * two doors a side, bogies, and a pantograph that reaches the contact wire at `WIRE_Y`.
 * 11.2 m long, 2.3 m wide.
 *
 * To drive it in a level, move the group along a track path (`alongPath` in street.ts gives point
 * and direction; set `rotation.y = Math.atan2(dir.x, dir.y)`), and give it a `kinematicBody`.
 */
export function tram(line = "1") {
  const g = new THREE.Group();
  const red = M.paint(C.tramRed);
  const cream = M.paint(C.tramCream);
  const grey = M.paint(C.tramGrey);
  part(g, topProfile(tramOutline(0), 1.1), red, 0, 0.5, 0);
  part(g, topProfile(tramOutline(0.02), 0.18), cream, 0, 1.6, 0);
  part(g, topProfile(tramOutline(-0.04), 0.86), M.litGlass(), 0, 1.77, 0, { shadow: false });
  part(g, topProfile(tramOutline(0), 0.34), cream, 0, 2.62, 0);
  part(g, topProfile(tramOutline(0.05), 0.12), grey, 0, 2.95, 0);
  part(g, geo.box(1.4, 0.24, 7.0), grey, 0, 3.18, 0);
  part(g, geo.box(1.5, 0.06, 7.1), red, 0, 3.08, 0, { shadow: false });

  const rep = new Repeats();
  // Window pillars down both sides and round the ends.
  for (const s of [-1, 1])
    for (const z of [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5])
      rep.add(
        "pillar",
        () => geo.box(0.07, 0.86, 0.14),
        () => cream,
        m4(s * (TRAM_HW + 0.01), 2.2, z),
      );
  for (const end of [-1, 1])
    for (const a of [0.35, 1.05, Math.PI - 1.05, Math.PI - 0.35]) {
      const x = TRAM_HW * Math.cos(a);
      const z = end * (TRAM_HALF + TRAM_END * Math.sin(a));
      const ry = Math.atan2(TRAM_HW * Math.cos(a), TRAM_END * Math.sin(a)) * end;
      rep.add(
        "pillar",
        () => geo.box(0.07, 0.86, 0.14),
        () => cream,
        m4(x, 2.2, z, ry + Math.PI / 2),
      );
    }
  // Doors (red with a window), two each side.
  for (const s of [-1, 1])
    for (const z of [-3, 3]) {
      rep.add(
        "door",
        () => geo.box(0.05, 2.05, 0.88),
        () => red,
        m4(s * (TRAM_HW + 0.02), 1.6, z),
      );
      rep.add(
        "doorGlass",
        () => geo.box(0.06, 0.8, 0.6),
        M.litGlass,
        m4(s * (TRAM_HW + 0.03), 2.15, z),
        undefined,
        false,
      );
      rep.add(
        "doorSplit",
        () => geo.box(0.07, 2.0, 0.04),
        () => cream,
        m4(s * (TRAM_HW + 0.03), 1.6, z),
        undefined,
        false,
      );
      rep.add("step", () => geo.box(0.3, 0.06, 0.9), M.iron, m4(s * (TRAM_HW - 0.05), 0.42, z));
    }
  // Bogies and wheels.
  for (const z of [-2.9, 2.9]) {
    rep.add("bogie", () => geo.box(1.7, 0.32, 2.2), M.iron, m4(0, 0.46, z));
    for (const x of [-0.72, 0.72])
      for (const dz of [-0.75, 0.75])
        rep.add("wheel", () => lowCyl(0.34, 0.34, 0.1, 8), M.iron, m4(x, 0.34, z + dz, 0, 1, 1, 1, 0, Math.PI / 2));
  }
  rep.flush(g);
  // Ends: bumpers, headlights, line number.
  for (const end of [-1, 1]) {
    const tip = end * (TRAM_HALF + TRAM_END);
    part(g, geo.box(1.7, 0.2, 0.3), M.iron(), 0, 0.62, tip - end * 0.05);
    part(g, blob(0.13, 1), M.lamp(), 0, 1.25, tip + end * 0.01, { shadow: false });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.28), routeMat(line));
    plate.position.set(0, 2.79, tip + end * 0.025);
    plate.rotation.y = end > 0 ? 0 : Math.PI;
    g.add(plate);
  }
  // Pantograph: base, two arms, a collector bow at wire height.
  const iron = M.iron();
  part(g, geo.box(0.7, 0.12, 0.7), iron, 0, 3.36, 0);
  const lower = { z0: 0.45, y0: 3.42, z1: -0.45, y1: 4.55 };
  const upper = { z0: -0.45, y0: 4.55, z1: 0.15, y1: WIRE_Y - 0.06 };
  for (const a of [lower, upper]) {
    const len = Math.hypot(a.z1 - a.z0, a.y1 - a.y0);
    part(g, geo.box(0.06, len, 0.06), iron, 0, (a.y0 + a.y1) / 2, (a.z0 + a.z1) / 2, {
      rx: Math.atan2(a.z1 - a.z0, a.y1 - a.y0),
    });
  }
  part(g, geo.box(1.7, 0.05, 0.1), iron, 0, WIRE_Y - 0.03, 0.15);
  collide(g, boxC(-TRAM_HW - 0.05, 0.2, -TRAM_LENGTH / 2, TRAM_HW + 0.05, 3.3, TRAM_LENGTH / 2));
  return g;
}

/** A horse in harness: one side profile for body and neck, a narrower head, legs, mane and tail. */
function horse(g: THREE.Group, x: number, z: number, coat: string) {
  const hide = mat(coat, { rough: 0.8 });
  const mane = mat(C.horseGrey, { rough: 0.9 });
  const body = sideProfile(
    [
      [-0.78, 1.0],
      [-0.82, 1.22],
      [-0.65, 1.5],
      [-0.1, 1.45],
      [0.3, 1.52],
      [0.6, 1.78],
      [0.84, 1.98],
      [1.0, 1.92],
      [0.94, 1.68],
      [0.68, 1.36],
      [0.62, 1.12],
      [0.4, 0.95],
      [-0.5, 0.97],
    ],
    0.5,
  );
  part(g, body, hide, x, 0, z);
  const head = sideProfile(
    [
      [0.86, 1.98],
      [0.98, 2.07],
      [1.1, 1.99],
      [1.46, 1.52],
      [1.4, 1.4],
      [1.24, 1.42],
      [0.94, 1.7],
      [0.82, 1.8],
    ],
    0.26,
  );
  part(g, head, hide, x, 0, z);
  for (const s of [-1, 1]) part(g, geo.box(0.05, 0.16, 0.06), hide, x + s * 0.08, 2.12, z + 0.98, { rx: -0.3 });
  for (const [lx, lz] of [
    [0.13, 0.45],
    [-0.13, 0.42],
    [0.13, -0.55],
    [-0.13, -0.6],
  ]) {
    part(g, geo.box(0.12, 0.9, 0.15), hide, x + lx, 0.5, z + lz);
    part(g, geo.box(0.14, 0.1, 0.17), mat(C.iron), x + lx, 0.05, z + lz);
  }
  part(g, geo.box(0.08, 0.42, 0.5), mane, x, 1.84, z + 0.62, { rx: -0.75 });
  part(g, geo.box(0.12, 0.75, 0.12), mane, x, 1.0, z - 0.86, { rx: 0.25 });
  // Harness: collar, saddle pad with a red blanket edge, a breast strap.
  part(g, geo.box(0.56, 0.5, 0.13), M.paint(C.harness), x, 1.55, z + 0.62, { rx: -0.8 });
  part(g, geo.box(0.56, 0.12, 0.4), M.paint(C.harness), x, 1.52, z - 0.05);
  part(g, geo.box(0.6, 0.08, 0.36), M.cloth(C.seatRed), x, 1.44, z - 0.05);
  part(g, geo.box(0.54, 0.08, 0.05), M.paint(C.harness), x, 1.25, z + 0.66);
}

/**
 * A Fiaker (item 23): a black open carriage with oxblood seats, the hood folded back, a high
 * driver's box, two lanterns, four spoked wheels, and a pair of white horses in harness. 6.4 m long.
 */
export function fiaker() {
  const g = new THREE.Group();
  const black = M.paint(C.carriage);
  const seat = M.cloth(C.seatRed);
  part(
    g,
    sideProfile(
      [
        [-2.45, 0.72],
        [-0.55, 0.72],
        [-0.36, 0.86],
        [-0.3, 1.12],
        [-0.55, 1.16],
        [-0.72, 0.96],
        [-1.55, 0.96],
        [-1.72, 1.42],
        [-2.5, 1.5],
      ],
      1.25,
    ),
    black,
    0,
    0,
    0,
  );
  part(g, geo.box(1.12, 0.16, 0.62), seat, 0, 1.04, -2.0);
  part(g, geo.box(1.12, 0.5, 0.12), seat, 0, 1.32, -2.38, { rx: -0.2 });
  // Folded hood.
  part(
    g,
    sideProfile(
      [
        [-2.55, 1.35],
        [-2.62, 1.72],
        [-2.46, 1.96],
        [-2.16, 2.0],
        [-2.02, 1.86],
        [-2.3, 1.74],
        [-2.36, 1.48],
      ],
      1.35,
    ),
    black,
    0,
    0,
    0,
  );
  // Driver's box: a cushioned seat high up, a footboard, and the lanterns.
  part(g, geo.box(0.95, 0.5, 0.45), black, 0, 1.5, -0.32);
  part(g, geo.box(0.95, 0.12, 0.45), seat, 0, 1.81, -0.32);
  part(g, geo.box(1.0, 0.06, 0.5), black, 0, 1.22, 0.12);
  for (const s of [-1, 1]) {
    part(g, lowCyl(0.08, 0.1, 0.24, 4), M.lamp(), s * 0.62, 1.62, -0.1, { shadow: false, ry: Math.PI / 4 });
    part(g, lowCyl(0.02, 0.12, 0.1, 4), M.brass(), s * 0.62, 1.79, -0.1, { ry: Math.PI / 4 });
    part(g, geo.box(0.12, 0.05, 0.05), black, s * 0.55, 1.5, -0.1);
  }
  // Wheels: rim, two crossed spokes, hub; big at the back, small in front.
  const rep = new Repeats();
  for (const [z, r] of [
    [-1.95, 0.62],
    [-0.45, 0.46],
  ])
    for (const s of [-1, 1]) {
      rep.add(`rim${r}`, () => ring(r, 0.04, 12), M.iron, m4(s * 0.74, r, z, Math.PI / 2));
      for (const k of [0, 1, 2])
        rep.add(
          "spoke",
          () => geo.box(0.03, 1, 0.03),
          () => M.paint(C.oxblood),
          m4(s * 0.74, r, z, 0, 1, r * 2 - 0.06, 1, (k * Math.PI) / 3),
          undefined,
          false,
        );
      rep.add("hub", () => lowCyl(0.07, 0.07, 0.16, 6), M.iron, m4(s * 0.74, r, z, 0, 1, 1, 1, 0, Math.PI / 2));
    }
  rep.add("axle", () => geo.box(1.5, 0.06, 0.06), M.iron, m4(0, 0.62, -1.95));
  rep.add("axle", () => geo.box(1.5, 0.06, 0.06), M.iron, m4(0, 0.46, -0.45));
  rep.flush(g);
  // Pole between the horses, and the horses.
  part(g, geo.box(0.07, 0.07, 2.7), M.timberDark(), 0, 1.0, 1.25);
  horse(g, -0.4, 1.95, C.horseWhite);
  horse(g, 0.4, 1.9, C.horseWhite);
  collide(g, boxC(-0.85, 0, -2.7, 0.85, 2.0, 3.35));
  return g;
}
