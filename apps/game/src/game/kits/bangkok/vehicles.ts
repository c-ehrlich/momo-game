import * as THREE from "three";
import { geo, glows, mat, part } from "../../../engine/kit";
import { C, M } from "./palette";
import { lowCyl, sideProfile, topProfile } from "./shapes";
import { solid, solidBounds } from "../../../engine/solids";

/** Vehicles of the Bangkok kit. Each faces +z, wheels on y = 0 (the boat floats with its waterline at 0). */

const headlight = () => glows(mat("#fff6d8", { emissive: "#fff0c0", emissiveIntensity: 0.35 }), 2.5);
const taillight = () => glows(mat("#e0402f", { emissive: "#ff3020", emissiveIntensity: 0.25 }), 1.2);

function wheel(g: THREE.Object3D, x: number, z: number, r: number, w: number, seg = 10) {
  part(g, lowCyl(r, r, w, seg), M.tire(), x, r, z, { rz: Math.PI / 2 });
  part(g, lowCyl(r * 0.5, r * 0.5, w + 0.02, 6), M.steel(), x, r, z, { rz: Math.PI / 2, shadow: false });
}

/**
 * Tuk-tuk: royal-blue cab and passenger tub, red and yellow trim, a hot-pink bench and a navy canopy
 * with a striped edge. About 2.7 m long, 1.95 m to the canopy top.
 */
export function tukTuk() {
  const g = new THREE.Group();
  const blue = M.paint(C.tukBlue);
  const red = M.paint(C.tukRed);
  const yellow = M.paint(C.tukYellow);
  const seat = M.plastic(C.tukSeat);
  const navy = M.cloth(C.canopy);
  const chrome = M.steel();
  // Floor pan and the front fork.
  part(g, geo.box(1.2, 0.1, 2.3), M.darkSteel(), 0, 0.36, -0.2);
  // Cab nose: one side profile.
  part(
    g,
    sideProfile(
      [
        [0.5, 0.36],
        [1.25, 0.42],
        [1.38, 0.8],
        [1.18, 1.08],
        [0.55, 1.08],
      ],
      0.78,
    ),
    blue,
  );
  part(g, geo.box(0.8, 0.06, 0.74), yellow, 0, 1.1, 0.88);
  // Front fender over the single front wheel.
  part(g, geo.box(0.3, 0.08, 0.6), blue, 0, 0.62, 1.2);
  // Driver's seat and handlebar.
  part(g, geo.box(0.62, 0.12, 0.42), M.charcoal(), 0, 0.98, 0.25);
  part(g, geo.box(0.7, 0.04, 0.04), chrome, 0, 1.3, 0.62);
  // Passenger tub: blue sides with a red and a yellow stripe, pink bench and backrest.
  part(
    g,
    sideProfile(
      [
        [-1.35, 0.38],
        [0.05, 0.38],
        [0.05, 0.9],
        [-0.3, 0.98],
        [-1.35, 1.02],
      ],
      1.36,
    ),
    blue,
  );
  for (const s of [-1, 1]) {
    part(g, geo.box(0.03, 0.07, 1.42), yellow, s * 0.69, 0.92, -0.62, { shadow: false });
    part(g, geo.box(0.03, 0.05, 1.42), red, s * 0.69, 0.72, -0.62, { shadow: false });
  }
  part(g, geo.box(1.2, 0.16, 0.6), seat, 0, 1.08, -0.72);
  part(g, geo.box(1.2, 0.55, 0.14), seat, 0, 1.38, -1.08, { rx: -0.12 });
  // Rear bumper and lights.
  part(g, geo.box(1.3, 0.06, 0.06), chrome, 0, 0.5, -1.4);
  for (const s of [-1, 1]) part(g, geo.box(0.14, 0.1, 0.04), taillight(), s * 0.52, 0.68, -1.37, { shadow: false });
  part(g, geo.box(0.16, 0.12, 0.06), headlight(), 0, 0.82, 1.39, { shadow: false });
  // Windscreen and canopy posts.
  part(g, geo.box(0.86, 0.5, 0.03), M.glass(), 0, 1.42, 0.98, { rx: -0.22 });
  for (const [x, z] of [
    [0.6, 0.85],
    [-0.6, 0.85],
    [0.64, -1.25],
    [-0.64, -1.25],
  ])
    part(g, lowCyl(0.025, 0.025, 0.95, 5), chrome, x, 1.48, z);
  // Canopy: navy roof, striped edge (red front, yellow and blue sides).
  part(g, geo.box(1.48, 0.1, 2.5), navy, 0, 1.98, -0.25);
  part(g, geo.box(1.2, 0.08, 1.9), navy, 0, 2.06, -0.3);
  part(g, geo.box(1.5, 0.16, 0.04), red, 0, 1.88, 1.0, { shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.box(0.04, 0.08, 2.5), yellow, s * 0.75, 1.9, -0.25, { shadow: false });
    part(g, geo.box(0.04, 0.06, 2.5), red, s * 0.75, 1.83, -0.25, { shadow: false });
  }
  wheel(g, 0, 1.18, 0.25, 0.14);
  wheel(g, 0.62, -0.88, 0.25, 0.16);
  wheel(g, -0.62, -0.88, 0.25, 0.16);
  solidBounds(g);
  return g;
}

/**
 * Bangkok taxi: yellow roof and cabin over a green body, a lit roof sign. Generic sedan, 4.4 m.
 */
export function taxi() {
  const g = new THREE.Group();
  const green = M.paint(C.taxiGreen);
  const yellow = M.paint(C.taxiYellow);
  const glass = M.glass();
  part(
    g,
    sideProfile(
      [
        [-2.2, 0.3],
        [2.15, 0.3],
        [2.25, 0.5],
        [2.2, 0.78],
        [1.15, 0.9],
        [-1.65, 0.92],
        [-2.2, 0.86],
        [-2.27, 0.55],
      ],
      1.74,
    ),
    green,
  );
  part(
    g,
    sideProfile(
      [
        [1.17, 0.89],
        [0.28, 1.42],
        [-1.02, 1.42],
        [-1.68, 0.91],
      ],
      1.5,
    ),
    yellow,
  );
  // Side windows (split by the B pillar) and the two windscreens.
  part(
    g,
    sideProfile(
      [
        [0.98, 0.97],
        [0.28, 1.36],
        [-0.98, 1.36],
        [-1.48, 0.97],
      ],
      1.52,
    ),
    glass,
  );
  part(g, geo.box(1.54, 0.42, 0.08), yellow, 0, 1.16, -0.25, { shadow: false });
  part(g, geo.box(1.32, 0.88, 0.03), glass, 0, 1.16, 0.74, { rx: -1.03, shadow: false });
  part(g, geo.box(1.32, 0.78, 0.03), glass, 0, 1.17, -1.37, { rx: 0.93, shadow: false });
  // Roof sign, bumpers, lights, plate.
  part(
    g,
    geo.box(0.5, 0.13, 0.18),
    glows(mat("#f6e7a8", { emissive: "#ffe28a", emissiveIntensity: 0.2 }), 1.5),
    0,
    1.49,
    -0.35,
  );
  part(g, geo.box(1.78, 0.14, 0.12), M.charcoal(), 0, 0.42, 2.22);
  part(g, geo.box(1.78, 0.14, 0.12), M.charcoal(), 0, 0.42, -2.25);
  for (const s of [-1, 1]) {
    part(g, geo.box(0.36, 0.1, 0.05), headlight(), s * 0.62, 0.68, 2.21, { shadow: false });
    part(g, geo.box(0.3, 0.12, 0.05), taillight(), s * 0.65, 0.72, -2.24, { shadow: false });
  }
  part(g, geo.box(0.4, 0.14, 0.02), mat(C.mustard), 0, 0.44, 2.29, { shadow: false });
  for (const [x, z] of [
    [0.8, 1.35],
    [-0.8, 1.35],
    [0.8, -1.35],
    [-0.8, -1.35],
  ])
    wheel(g, x, z, 0.32, 0.22, 12);
  solidBounds(g);
  return g;
}

/**
 * Canal boat (a khlong commuter boat): a long brick-red hull with white and blue bands, a raised
 * bow, a tin canopy on posts and blue splash curtains, some rolled up. 12 m. Waterline at y = 0.
 */
export function canalBoat() {
  const g = new THREE.Group();
  const hull: [number, number][] = [
    [-1.0, -6],
    [1.0, -6],
    [1.05, 3.2],
    [0.7, 5.0],
    [0, 6.1],
    [-0.7, 5.0],
    [-1.05, 3.2],
  ];
  part(g, topProfile(hull, 0.75), M.wall(C.brick), 0, -0.35, 0);
  const band = (s: number, y: number, h: number, c: string) =>
    part(g, topProfile(hull, h), M.paint(c), 0, y, 0, { sx: s, sz: s * 0.995, shadow: false });
  band(1.02, 0.28, 0.1, C.white);
  band(1.025, 0.14, 0.08, C.btsBlue);
  // Raised prow.
  part(
    g,
    sideProfile(
      [
        [4.6, 0.38],
        [6.15, 0.95],
        [6.3, 1.12],
        [4.5, 0.55],
      ],
      0.28,
    ),
    M.paint(C.brick),
  );
  // Benches across the deck.
  for (let z = -4.5; z <= 3; z += 1.25) part(g, geo.box(1.8, 0.08, 0.32), M.teak(), 0, 0.68, z);
  // Canopy on posts.
  for (const z of [-5, -2.5, 0, 2.5])
    for (const s of [-1, 1]) part(g, geo.box(0.05, 1.45, 0.05), M.darkSteel(), s * 0.95, 1.12, z);
  part(g, geo.box(2.15, 0.06, 8.6), M.tin(), 0, 1.86, -1.2);
  part(g, geo.box(0.9, 0.1, 8.6), M.tin(), 0, 1.93, -1.2);
  // Splash curtains: down on the middle bays, rolled up on the others.
  const tarp = M.cloth(C.btsBlue);
  for (const s of [-1, 1]) {
    for (const [z, down] of [
      [-4.3, false],
      [-2.0, true],
      [0.4, true],
      [2.4, false],
    ] as const) {
      if (down) part(g, geo.box(0.04, 0.85, 2.35), tarp, s * 1.05, 1.4, z, { rz: s * 0.08 });
      else part(g, lowCyl(0.08, 0.08, 2.3, 6), tarp, s * 1.05, 1.74, z, { rx: Math.PI / 2 });
    }
  }
  // Engine and long-tail shaft at the stern.
  part(g, geo.box(0.6, 0.5, 0.8), M.darkSteel(), 0, 0.65, -5.5);
  part(g, lowCyl(0.04, 0.04, 2.6, 5), M.darkSteel(), 0, 0.2, -6.9, { rx: Math.PI / 2 - 0.35 });
  // The hull up to the canopy (not the long-tail shaft).
  solid(g, 0, 0.8, 0.05, 2.1, 2.3, 12.1);
  return g;
}

/**
 * One BTS Skytrain car: white body, blue lower band with a red line, a dark window band, four
 * doors a side and a sloped cab. 20 m; the body floor is 1 m above the rails (y = 0).
 */
export function btsCar() {
  const g = new THREE.Group();
  const white = M.paint(C.btsWhite);
  const blue = M.paint(C.btsBlue);
  const red = M.paint(C.btsRed);
  const L = 17.6;
  // Body: one cross-section extruded along the car.
  const body = sideProfile(
    [
      [-L / 2, 0.95],
      [L / 2, 0.95],
      [L / 2, 3.75],
      [-L / 2, 3.75],
    ],
    3.0,
  );
  part(g, body, white);
  // Roof crown: narrower, slightly higher.
  part(g, geo.box(2.5, 0.16, L), white, 0, 3.82, 0);
  // Cab: sloped nose, blue at the bottom.
  const nose: [number, number][] = [
    [L / 2, 0.95],
    [L / 2 + 1.0, 1.0],
    [L / 2 + 1.15, 1.75],
    [L / 2 + 0.55, 3.6],
    [L / 2, 3.75],
  ];
  part(g, sideProfile(nose, 2.9), white);
  part(
    g,
    sideProfile(
      [
        [L / 2 - 0.01, 0.94],
        [L / 2 + 1.02, 0.99],
        [L / 2 + 1.17, 1.72],
        [L / 2 - 0.01, 1.72],
      ],
      2.94,
    ),
    blue,
  );
  part(g, geo.box(2.4, 1.0, 0.04), M.glass(), 0, 2.75, L / 2 + 0.86, { rx: -0.31, shadow: false });
  part(g, geo.box(2.95, 0.1, 0.04), red, 0, 1.82, L / 2 + 1.12, { rx: -0.2, shadow: false });
  for (const s of [-1, 1])
    part(g, geo.box(0.3, 0.12, 0.05), headlight(), s * 0.9, 1.45, L / 2 + 1.16, { shadow: false });
  // Sides: blue band, red line, window band, doors.
  for (const s of [-1, 1]) {
    const x = s * 1.51;
    part(g, geo.box(0.04, 0.75, L), blue, x, 1.35, 0, { shadow: false });
    part(g, geo.box(0.04, 0.12, L), red, x, 1.82, 0, { shadow: false });
    part(g, geo.box(0.04, 0.72, L - 0.6), M.glass(), x, 2.72, 0, { shadow: false });
    for (const z of [-6.3, -2.1, 2.1, 6.3]) {
      part(g, geo.box(0.06, 2.1, 1.3), mat("#c9ccc9", { rough: 0.4 }), x, 2.05, z, { shadow: false });
      part(g, geo.box(0.08, 0.9, 0.9), M.glass(), x, 2.55, z, { shadow: false });
    }
  }
  // Gangway at the back, roof units, bogies.
  part(g, geo.box(2.0, 2.4, 0.3), M.charcoal(), 0, 2.2, -L / 2 - 0.15);
  for (const z of [-4, 4]) part(g, geo.box(1.6, 0.35, 2.6), mat("#d9dad6"), 0, 4.05, z);
  for (const z of [-L / 2 + 2.6, L / 2 - 2.6]) {
    part(g, geo.box(2.2, 0.55, 2.6), M.darkSteel(), 0, 0.5, z);
    for (const s of [-1, 1])
      for (const dz of [-0.8, 0.8])
        part(g, lowCyl(0.38, 0.38, 0.12, 8), M.tire(), s * 0.75, 0.38, z + dz, { rz: Math.PI / 2 });
  }
  solidBounds(g);
  return g;
}

/** A scooter: shield, step-through body, seat, two small wheels. About 1.8 m long. */
export function scooter(color: string) {
  const g = new THREE.Group();
  const body = M.paint(color);
  part(
    g,
    sideProfile(
      [
        [-0.75, 0.3],
        [-0.1, 0.3],
        [0.35, 0.32],
        [0.55, 0.95],
        [0.45, 1.0],
        [0.2, 0.42],
        [-0.2, 0.42],
        [-0.3, 0.7],
        [-0.85, 0.75],
      ],
      0.34,
    ),
    body,
  );
  part(g, geo.box(0.3, 0.1, 0.6), M.charcoal(), 0, 0.8, -0.5);
  part(g, geo.box(0.62, 0.04, 0.04), M.darkSteel(), 0, 1.08, 0.5);
  part(g, geo.box(0.14, 0.1, 0.05), headlight(), 0, 0.98, 0.55, { shadow: false });
  wheel(g, 0, 0.62, 0.22, 0.1, 8);
  wheel(g, 0, -0.62, 0.22, 0.1, 8);
  solid(g, 0, 0.55, -0.1, 0.4, 1.1, 1.75);
  return g;
}
