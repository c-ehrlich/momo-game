import * as THREE from "three";
import { geo, mat, part, group, glows } from "../../engine/kit";
import { THEMES } from "../../game/worlds/airport/themes";
import type { AirportId } from "../../game/worlds/types";

/**
 * The train she rides, seen from outside at the end of the ride. Both run toward -x with the rail
 * top at y = -0.62 (her floor inside is y = 0) and their middle on the track at z = 1.47; the room
 * she sits in is around x = 0, inside the lead car.
 */

/** Konan's two-car local train (railway.ts `buildCar`): cream with a blue stripe. */
export function localTrain(parent: THREE.Object3D) {
  const CAR = 10;
  const root = group(parent, 5.2, -0.62, 1.47, Math.PI);
  const body = mat("#f3f0e8", { rough: 0.45 });
  const stripe = mat("#2f74c9", { rough: 0.45 });
  const glass = mat("#2f3c4a", { rough: 0.2 });
  for (const [cx, lead] of [
    [CAR / 2 + 0.2, true],
    [-(CAR / 2 + 0.2), false],
  ] as const) {
    const g = group(root, cx, 0, 0);
    part(g, geo.rbox(CAR, 2.5, 2.8, 0.28), body, 0, 0.62 + 1.25, 0);
    part(g, geo.rbox(CAR + 0.02, 0.22, 2.82, 0.05), stripe, 0, 1.25, 0);
    part(g, geo.rbox(CAR - 0.8, 0.75, 2.84, 0.1), glass, 0, 2.2, 0);
    for (const dx of [-3, 0, 3]) {
      part(g, geo.rbox(1.1, 1.85, 2.86, 0.05), mat("#e4e0d6", { rough: 0.45 }), dx, 1.6, 0);
      part(g, geo.rbox(0.8, 0.7, 2.88, 0.05), glass, dx, 2.15, 0);
    }
    part(g, geo.rbox(CAR - 0.6, 0.25, 2.3, 0.08), mat("#9aa1a9"), 0, 3.18, 0);
    for (const dx of [-3.4, 3.4]) part(g, geo.rbox(2.2, 0.45, 2.3, 0.08), mat("#3a3d44"), dx, 0.6, 0);
    const fx = (lead ? 1 : -1) * (CAR / 2 + 0.01);
    part(g, geo.rbox(0.06, 1.0, 2.2, 0.05), glass, fx, 2.25, 0);
    part(g, geo.rbox(0.08, 0.3, 2.82, 0.05), stripe, fx, 1.25, 0);
    if (lead) {
      for (const z of [0.9, -0.9])
        part(
          g,
          geo.sphere(0.12, 10, 8),
          mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1.5 }),
          fx + 0.02,
          1.0,
          z,
          { sx: 0.4 },
        );
      part(g, geo.rbox(1.2, 0.05, 0.05, 0.01), mat("#3a3d44"), 0, 3.75, 0);
      for (const r of [0.7, -0.7])
        part(g, geo.rbox(0.05, 0.75, 0.05, 0.01), mat("#3a3d44"), r * 0.3, 3.5, 0, { rz: r });
    }
  }
  return root;
}

/** The airport train (worlds/airport/station.ts) in its theme's colours: a rounded nose and two cars. */
export function airportTrain(parent: THREE.Object3D, airport: AirportId) {
  const th = THEMES[airport];
  // Built nose toward -z, cars back along +z; turned so the nose leads toward -x.
  const g = group(parent, -5, -0.62 - 0.25, 1.47, Math.PI / 2);
  const body = mat(th.train.body, { rough: 0.35 });
  const nose = mat(th.train.nose, { rough: 0.35 });
  const stripe = mat(th.train.stripe, { rough: 0.4 });
  const win = glows(mat("#9fd2ee", { rough: 0.2, emissive: "#ffe6a8", emissiveIntensity: 0.05 }), 1.6);
  for (let c = 0; c < 2; c++) {
    const cz = 1.4 + 4.5 + c * 9.2;
    part(g, geo.rbox(2.6, 2.7, 9, 0.5), body, 0, 1.6, cz);
    part(g, geo.box(2.64, 0.6, 7.8), win, 0, 2.15, cz, { shadow: false });
    part(g, geo.box(2.64, 0.18, 9), stripe, 0, 1.05, cz, { shadow: false });
    for (const s of [-1, 1])
      for (const w of [-3, 3])
        part(g, geo.cyl(0.36, 0.36, 0.2, 14), mat("#2b2d33"), s * 1.0, 0.36, cz + w, { rz: Math.PI / 2 });
  }
  part(g, geo.sphere(1.3, 16, 12), nose, 0, 1.6, 1.4, { sz: 1.1, sy: 1.04 });
  part(g, geo.box(1.6, 0.5, 0.3), mat("#2b3440", { rough: 0.3 }), 0, 2.2, 0.35, { rx: -0.5, shadow: false });
  for (const s of [-1, 1])
    part(g, geo.sphere(0.1, 8, 6), mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1 }), s * 0.7, 1.1, 0.25);
  return g;
}
