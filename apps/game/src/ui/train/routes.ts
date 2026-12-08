import * as THREE from "three";
import { geo, mat, part, group, Instancer } from "../../engine/kit";
import { minka, niwaki, paddies } from "../../game/japan";
import { utilityPoles } from "../../game/props";
import type { GameCtx } from "../../game/context";
import { airliner } from "../../game/worlds/airport/planes";
import { THEMES } from "../../game/worlds/airport/themes";
import type { AirportId, CityId } from "../../game/worlds/types";
import type { MsgKey } from "../../i18n";
import { cityBelow } from "../cutscene/below";

/**
 * The scenery of each train line, between a city and its airport. The train stands still and the
 * world slides past it along +x, so a place `s` metres down the line is at x = -s. The line is a row
 * of zones (Konan's paddies, the city, the sea...), each building its own stretch of ground, track
 * and things to see out of the (-z side) window; the ride to the city runs the same zones the other
 * way round. At s = END the line arrives: the airport, or the city (the same little city as at the
 * end of the flight, with the track running through it).
 */

type Rnd = () => number;
export type TrackKind = "grade" | "bridge" | "viaduct";

/** Where the line arrives, ahead of the train when the ride ends. */
export const END = 465;
/** Scenery starts this far behind the train. */
const START = -60;

interface ZoneArgs {
  g: THREE.Group;
  /** The zone runs from x0 (nearer the start) to x1 (further down the line, x1 < x0). */
  x0: number;
  x1: number;
  /** Top of the ground. */
  y: number;
  rnd: Rnd;
  ctx: GameCtx;
  /** Things that turn (wind turbines) and flicker (flares), animated by the line. */
  spin: THREE.Object3D[];
  flames: THREE.Object3D[];
}

interface Zone {
  len: number;
  track: TrackKind;
  build(z: ZoneArgs): void;
}

interface EndArgs {
  y: number;
  rnd: Rnd;
  ctx: GameCtx;
}

export interface Route {
  city: CityId;
  airport: AirportId;
  /** Top of the ground: the airport line in Bangkok runs high on a viaduct. */
  groundY: number;
  /** The train she rides, seen from outside at the end. */
  train: "local" | "airport";
  /** Inside: bench, floor and wall colours, two little ads above the window, shoes off on the bench. */
  seat: string;
  floor: string;
  wall: string;
  ads: [string, string][];
  shoesOff: boolean;
  sky: [string, string, string];
  /** City to airport. */
  zones: Zone[];
  /** The diorama's clear strip for the track (see `cityBelow`). */
  corridor: number;
  airportEnd(g: THREE.Group, a: EndArgs): ((t: number) => void) | void;
  /** What she shouts when the view opens up, going each way. */
  reveal: { toAirport: MsgKey; toCity: MsgKey };
}

export interface Line {
  /** Animate turbines, flares and the departing jet; `t` is the ride's clock. */
  update(t: number): void;
}

/** Enough of a GameCtx for the Japan builders: the real instancer, physics ignored. */
function stubCtx(scene: THREE.Object3D): GameCtx {
  const noop: unknown = new Proxy(() => noop, { get: () => noop, apply: () => noop });
  const inst = new Instancer();
  // The instanced kinds the Japan world defines before building (worlds/japan/index.ts).
  inst.define("trunk", geo.cyl(0.13, 0.2, 1.5, 8), mat("#a87a55"));
  inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  inst.define("pineTrunk", geo.cyl(0.07, 0.1, 1, 7), mat("#6b4f3c"));
  inst.define("pineCloud", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));
  return { scene, inst, physics: noop, blocked: [], updaters: [] } as unknown as GameCtx;
}

export function buildLine(world: THREE.Group, route: Route, toAirport: boolean): Line {
  const rnd = rng(route.city.length * 131 + (toAirport ? 7 : 3));
  const ctx = stubCtx(world);
  const spin: THREE.Object3D[] = [];
  const flames: THREE.Object3D[] = [];
  const y = route.groundY;
  const zones = toAirport ? route.zones : [...route.zones].reverse();
  let s = START;
  let lastTrack: TrackKind = "grade";
  for (const z of zones) {
    const a = { g: world, x0: -s, x1: -(s + z.len), y, rnd, ctx, spin, flames };
    z.build(a);
    track(world, z.track, a.x0, a.x1, y);
    lastTrack = z.track;
    s += z.len;
  }
  const end = group(world, -END, 0, 0);
  let endUpdate: ((t: number) => void) | void = undefined;
  if (toAirport) endUpdate = route.airportEnd(end, { y, rnd, ctx });
  else {
    // The city: the same diorama as below the plane, the line running in along its clear strip.
    const city = cityBelow(end, route.city, { corridor: route.corridor });
    city.position.set(-80, y, 1.47 - route.corridor);
    track(end, lastTrack === "bridge" ? "grade" : lastTrack, 30, -220, y);
  }
  ctx.inst.flush(world);
  return {
    update(t) {
      for (const o of spin) o.rotation.z = -t * 1.6;
      flames.forEach((f, i) => f.scale.set(1, 0.8 + 0.3 * Math.sin(t * 13 + i * 2.1) + 0.15 * Math.sin(t * 29 + i), 1));
      endUpdate?.(t);
    },
  };
}

// --- shared pieces ---------------------------------------------------------------------------

function rng(seed: number): Rnd {
  let r = seed;
  return () => (r = (r * 9301 + 49297) % 233280) / 233280;
}

/** The track under the train (z = 1.47, rail top at y = -0.62), from x0 to x1. */
function track(g: THREE.Object3D, kind: TrackKind, x0: number, x1: number, y: number) {
  const len = x0 - x1;
  const cx = (x0 + x1) / 2;
  const Z = 1.47;
  const rail = mat("#5a5f68", { rough: 0.4 });
  for (const s of [-0.72, 0.72]) part(g, geo.box(len, 0.14, 0.1), rail, cx, -0.55, Z + s, { shadow: false });
  if (kind === "grade") {
    part(g, geo.box(len, -0.62 - y, 3.6), mat("#9c968c"), cx, (y - 0.62) / 2, Z, { shadow: false });
  } else if (kind === "bridge") {
    // Deck, piers down into the sea and a low railing that stays below the window.
    part(g, geo.box(len, 0.6, 4.4), mat("#9aa1a9"), cx, -0.92, Z - 0.2, { shadow: false });
    part(g, geo.box(len, 0.12, 0.12), mat("#d8dde3"), cx, 0.25, -0.35, { shadow: false });
    for (let x = x0; x > x1; x -= 3)
      part(g, geo.box(0.12, 0.9, 0.12), mat("#d8dde3"), x, -0.2, -0.35, { shadow: false });
    for (let x = Math.ceil(x0 / 24) * 24; x > x1; x -= 24)
      part(g, geo.box(1.6, 6, 2.2), mat("#b9c0c8"), x, -4.2, Z, { shadow: false });
  } else {
    // A concrete viaduct high over the city, with parapets below the window.
    const concrete = mat("#c7c3bb");
    part(g, geo.box(len, 1.0, 5.4), concrete, cx, -1.12, Z, { shadow: false });
    for (const s of [-1, 1]) part(g, geo.box(len, 0.7, 0.25), concrete, cx, -0.3, Z + s * 2.6, { shadow: false });
    const h = -1.62 - y;
    for (let x = Math.ceil(x0 / 30) * 30; x > x1; x -= 30)
      part(g, geo.box(2.2, h, 2.2), concrete, x, y + h / 2, Z, { shadow: false });
  }
}

/** Ground from just behind the track back to the horizon. */
function ground(a: ZoneArgs, color: string, depth = 260) {
  const len = a.x0 - a.x1;
  part(a.g, geo.box(len, 0.2, depth), mat(color, { rough: 1 }), (a.x0 + a.x1) / 2, a.y - 0.1, -2 - depth / 2, {
    shadow: false,
  });
}

/** Sea (or a bay) under and around a stretch, wide enough to fill the view on both sides. */
function sea(g: THREE.Object3D, x0: number, x1: number, color = "#3fa9f5") {
  part(g, geo.box(x0 - x1 + 40, 0.1, 700), mat(color, { rough: 0.3 }), (x0 + x1) / 2, -6, -150, { shadow: false });
}

/**
 * Forested hills in layers, the way Konan's ring of mountains is built (scenery.ts buildMountains):
 * bumpy, flattened half-domes, each layer further back paler toward the haze, sunk below the ground.
 */
function hills(a: ZoneArgs, scale = 1, cols = ["#5f9a5f", "#6b9c78", "#86aa98"]) {
  const haze = new THREE.Color("#cfe3ea");
  const layers = [
    { z: -150, h: [16, 28], fade: 0.15 },
    { z: -200, h: [26, 42], fade: 0.4 },
    { z: -255, h: [38, 58], fade: 0.62 },
  ];
  for (const [li, L] of layers.entries()) {
    const m = mat(new THREE.Color(cols[li]).lerp(haze, L.fade), { rough: 1 });
    for (let x = a.x0 - li * 25; x > a.x1; x -= 55 + a.rnd() * 30) {
      const h = (L.h[0] + a.rnd() * (L.h[1] - L.h[0])) * scale;
      const w = h * (2.4 + a.rnd() * 1.4);
      const g = new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2);
      const p = g.attributes.position;
      const seed = a.rnd() * 100;
      for (let k = 0; k < p.count; k++) {
        const px = p.getX(k);
        const py = p.getY(k);
        const pz = p.getZ(k);
        const n =
          1 + 0.18 * Math.sin(px * 5 + seed) * Math.cos(pz * 4 + seed) + 0.08 * Math.sin(px * 13 + pz * 11 + seed);
        p.setXYZ(k, px * w * n, py * h * n, pz * w * 0.55 * n);
      }
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, a.y - 6, L.z - a.rnd() * 20);
      a.g.add(mesh);
    }
  }
}

/** A building with bands of windows. */
function tower(g: THREE.Object3D, x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
  part(g, geo.box(w, h, d), mat(color), x, y + h / 2, z, { shadow: false });
  const win = mat("#fff1b8", { emissive: "#ffe28a", emissiveIntensity: 0.15 });
  for (let k = 1.6; k < h - 0.8; k += 2.4)
    part(g, geo.box(w + 0.08, 0.6, d + 0.08), win, x, y + k, z, { shadow: false });
}

function palm(g: THREE.Object3D, x: number, y: number, z: number, h: number) {
  part(g, geo.cyl(0.18, 0.28, h, 6), mat("#8a6a4a"), x, y + h / 2, z, { shadow: false });
  const leaf = mat("#4f9a4e", { rough: 1 });
  for (let i = 0; i < 6; i++)
    part(
      g,
      geo.box(0.5, 0.12, 3.2),
      leaf,
      x + Math.sin((i / 6) * Math.PI * 2) * 1.3,
      y + h - 0.3,
      z + Math.cos((i / 6) * Math.PI * 2) * 1.3,
      {
        ry: (i / 6) * Math.PI * 2,
        rx: 0.35,
        shadow: false,
      },
    );
}

/** A tree as a ball (or a tall poplar). */
function treeBall(g: THREE.Object3D, x: number, y: number, z: number, s: number, color = "#5f9e5a", tall = 1) {
  part(g, geo.sphere(1, 8, 6), mat(color, { rough: 1 }), x, y + s * tall, z, {
    sx: s,
    sy: s * tall,
    sz: s,
    shadow: false,
  });
}

/** Parked airliners at the gates, nose in toward +x. */
function parked(g: THREE.Object3D, x: number, y: number, zs: number[], airport: AirportId) {
  const liv = THEMES[airport].liveries;
  zs.forEach((z, i) => {
    const p = group(g, x, y, z, Math.PI / 2);
    airliner(p, liv[i % liv.length], false);
    p.scale.setScalar(1.3);
  });
}

/** A jet taking off along the runway at local x `rx`, climbing out across the picture. */
function departing(g: THREE.Object3D, rx: number, y: number, airport: AirportId) {
  const jet = group(g);
  airliner(jet, THEMES[airport].liveries[0], false);
  jet.scale.setScalar(1.6);
  return (t: number) => {
    const k = Math.min(1, Math.max(0, (t - 8.2) / 2.2));
    jet.visible = t > 8.2;
    jet.position.set(rx, y + k * k * 30, 150 - k * 200);
    jet.rotation.set(0, Math.PI, 0);
    jet.rotateX(-0.22 * Math.min(1, k * 3));
  };
}

function runway(g: THREE.Object3D, x: number, y: number) {
  part(g, geo.box(45, 0.06, 560), mat("#4a4f5c"), x, y + 0.03, -40, { shadow: false });
  for (let z = -300; z < 220; z += 26)
    part(g, geo.box(1.2, 0.08, 12), mat("#ffffff"), x, y + 0.07, z, { shadow: false });
}

// --- Konan ↔ Kansai ---------------------------------------------------------------------------

const konanFields: Zone = {
  len: 170,
  track: "grade",
  build(a) {
    ground(a, "#9cc77a");
    paddies(a.ctx, { x0: a.x1, x1: a.x0, z0: -40, z1: -6 }, { w: 9, d: 7 }, () => true, a.rnd);
    for (let x = a.x0 - 50; x > a.x1 + 8; x -= 13 + a.rnd() * 4) {
      minka(a.ctx, x, -9 - a.rnd() * 14, {
        w: 6 + a.rnd() * 2,
        d: 5,
        rot: (a.rnd() - 0.5) * 0.3,
        twoStory: a.rnd() > 0.4,
      });
      niwaki(a.ctx, x + 4, -7 - a.rnd() * 4, 0.9, a.rnd);
    }
    const poles: [number, number][] = [];
    for (let x = a.x0; x > a.x1; x -= 11) poles.push([x, -2.6]);
    utilityPoles(a.ctx, poles);
    hills(a);
  },
};

const osakaCity: Zone = {
  len: 95,
  track: "grade",
  build(a) {
    ground(a, "#c4bfb4", 60);
    sea(a.g, a.x0, a.x1);
    const colors = ["#ff8a9a", "#ffd166", "#8fa8ff", "#7bd389", "#f4f6f8"];
    let i = 0;
    for (let x = a.x0 - 6; x > a.x1 + 4; x -= 4.5 + a.rnd() * 2) {
      const near = i % 2 === 1;
      tower(
        a.g,
        x,
        a.y,
        near ? -8 - (i % 5) * 3 : -26 - (i % 7) * 4,
        3.5 + a.rnd() * 2,
        6 + a.rnd() * 14,
        3.5 + a.rnd() * 2,
        colors[i % colors.length],
      );
      i++;
    }
  },
};

const osakaBay: Zone = {
  len: 260,
  track: "bridge",
  build(a) {
    sea(a.g, a.x0, a.x1);
  },
};

/** Kansai airport: a long man-made island across the line; the bridge runs straight into its station. */
function kixEnd(g: THREE.Group): (t: number) => void {
  sea(g, 60, -400);
  const top = -4.8;
  part(g, geo.box(230, 1.4, 640), mat("#c9c2b8"), -115, top - 0.7, -40, { shadow: false });
  part(g, geo.box(70, 0.06, 600), mat("#b3aea6"), -95, top + 0.03, -40, { shadow: false });
  runway(g, -170, top);
  const shell = mat("#e8ecf4");
  const roof = mat("#cfd8e2", { rough: 0.4 });
  part(g, geo.box(24, 6.5, 18), mat("#bcd7e8", { rough: 0.2 }), -14, -1.6, 1.3);
  part(g, geo.box(46, 8, 74), shell, -50, -0.8, 0);
  part(g, geo.cyl(1, 1, 74, 28), roof, -50, 3.2, 0, { rx: Math.PI / 2, sx: 24, sz: 6 });
  part(g, geo.box(16, 5, 440), shell, -54, -2.3, 0);
  part(g, geo.cyl(1, 1, 440, 28), roof, -54, 0.2, 0, { rx: Math.PI / 2, sx: 10, sz: 3.5 });
  part(g, geo.cyl(1.2, 1.6, 26, 10), mat("#f4f6f8"), -110, 8, 110);
  part(g, geo.cyl(3.2, 3.2, 3, 10), mat("#7fd3f5", { rough: 0.2 }), -110, 22.5, 110);
  parked(g, -80, top, [-190, -130, -70, 70, 130, 190], "kix");
  track(g, "bridge", 0, -12, top);
  return departing(g, -170, top, "kix");
}

// --- Bangkok ↔ Suvarnabhumi -------------------------------------------------------------------

const bkkTowers: Zone = {
  len: 190,
  track: "viaduct",
  build(a) {
    ground(a, "#a3ab9c");
    const colors = ["#9fb8d0", "#c9d6e2", "#e8e2d4", "#f0c9a8", "#b8c9b0", "#f4f1ea"];
    let i = 0;
    for (let x = a.x0 - 4; x > a.x1; x -= 10 + a.rnd() * 6) {
      // The first row stands well back, so the window frames whole towers instead of one wall.
      for (const z of [-26 - a.rnd() * 6, -50 - a.rnd() * 10, -82 - a.rnd() * 20]) {
        const w = 7 + a.rnd() * 6;
        tower(
          a.g,
          x + (a.rnd() - 0.5) * 4,
          a.y,
          z,
          w,
          10 + a.rnd() * 40 + (z < -60 ? 15 : 0),
          w * (0.7 + a.rnd() * 0.5),
          colors[i++ % colors.length],
        );
      }
    }
    // An elevated expressway beside the line.
    const c = mat("#bdb8ae");
    part(a.g, geo.box(a.x0 - a.x1, 0.9, 9), c, (a.x0 + a.x1) / 2, a.y + 6, -6, { shadow: false });
    for (let x = a.x0; x > a.x1; x -= 26) part(a.g, geo.box(1.6, 6, 1.6), c, x, a.y + 3, -6, { shadow: false });
  },
};

const bkkSprawl: Zone = {
  len: 125,
  track: "viaduct",
  build(a) {
    ground(a, "#9fbf86");
    // A khlong with houses on stilts along it.
    part(a.g, geo.box(a.x0 - a.x1, 0.12, 9), mat("#6f9a8a", { rough: 0.3 }), (a.x0 + a.x1) / 2, a.y + 0.02, -34, {
      shadow: false,
    });
    const walls = ["#f1e3c6", "#e7c9a4", "#cfe0d6", "#f4d6d6", "#d9e6f2"];
    const roofs = ["#b5523b", "#7a8a9a", "#c27a3a"];
    let i = 0;
    for (let x = a.x0 - 3; x > a.x1; x -= 7 + a.rnd() * 4) {
      // Shophouses along the road, two or three floors with flat roofs.
      const h = 6 + Math.floor(a.rnd() * 3) * 3;
      part(a.g, geo.box(6, h, 8), mat(walls[i % walls.length]), x, a.y + h / 2, -14, { shadow: false });
      // Stilt houses by the canal.
      const sx = x + a.rnd() * 3;
      part(a.g, geo.box(5, 3, 5), mat(walls[(i + 2) % walls.length]), sx, a.y + 3, -27, { shadow: false });
      part(a.g, geo.cyl(0, 4.2, 1.8, 4), mat(roofs[i % roofs.length]), sx, a.y + 5.4, -27, {
        ry: Math.PI / 4,
        shadow: false,
      });
      for (const dx of [-2, 2])
        part(a.g, geo.box(0.25, 1.5, 0.25), mat("#6b5a48"), sx + dx, a.y + 0.75, -29, { shadow: false });
      if (i % 2) palm(a.g, x + 3, a.y, -21 - a.rnd() * 4, 7 + a.rnd() * 3);
      i++;
    }
    // A wat: orange and green roofs in tiers and a gold chedi.
    const wx = (a.x0 + a.x1) / 2;
    part(a.g, geo.box(14, 5, 9), mat("#f4efe6"), wx, a.y + 2.5, -52);
    part(a.g, geo.cyl(0, 9, 5, 4), mat("#e8792b"), wx, a.y + 7.5, -52, { ry: Math.PI / 4, sx: 1.3, sz: 0.8 });
    part(a.g, geo.cyl(0, 6, 4, 4), mat("#3f9a6a"), wx, a.y + 10.5, -52, { ry: Math.PI / 4, sx: 1.3, sz: 0.8 });
    part(a.g, geo.cyl(3, 4, 4, 12), mat("#e8b93a"), wx + 16, a.y + 2, -56);
    part(
      a.g,
      geo.cone(3, 12, 12),
      mat("#e8b93a", { emissive: "#a8741a", emissiveIntensity: 0.2 }),
      wx + 16,
      a.y + 10,
      -56,
    );
    for (let x = a.x0; x > a.x1; x -= 9)
      treeBall(a.g, x + a.rnd() * 5, a.y, -62 - a.rnd() * 30, 2 + a.rnd() * 1.5, "#4f9a4e");
  },
};

const bkkFields: Zone = {
  len: 210,
  track: "viaduct",
  build(a) {
    ground(a, "#a9cf86");
    // Flooded paddies and ponds in a patchwork, palms along the dykes.
    const cells = ["#8fc46a", "#a3d17a", "#9fd0d8", "#b5d88a", "#7fb85e"].map((c) => mat(c, { rough: 0.8 }));
    let n = 0;
    for (let x = a.x0 - 6; x > a.x1; x -= 13)
      for (let z = -10; z > -150; z -= 13)
        part(a.g, geo.box(12, 0.12, 12), cells[(n++ * 7) % cells.length], x, a.y + 0.04, z, { shadow: false });
    for (let x = a.x0; x > a.x1; x -= 6 + a.rnd() * 6)
      palm(a.g, x, a.y, -10 - Math.floor(a.rnd() * 4) * 13 + 6.5, 6 + a.rnd() * 4);
    for (let x = a.x0 - 20; x > a.x1; x -= 45 + a.rnd() * 20) {
      const z = -30 - a.rnd() * 40;
      part(a.g, geo.box(6, 3, 5), mat("#d9b98a"), x, a.y + 3.2, z, { shadow: false });
      part(a.g, geo.cyl(0, 4.8, 2, 4), mat("#9a5a3a"), x, a.y + 5.7, z, { ry: Math.PI / 4, shadow: false });
      for (const dx of [-2.4, 2.4])
        part(a.g, geo.box(0.25, 1.7, 0.25), mat("#6b5a48"), x + dx, a.y + 0.85, z + 2, { shadow: false });
    }
  },
};

/** Suvarnabhumi: a huge glass hall under one long roof on arched trusses, its tall tower, flat land. */
function bkkEnd(g: THREE.Group, a: EndArgs): (t: number) => void {
  const y = a.y;
  part(g, geo.box(500, 0.2, 700), mat("#a9cf86", { rough: 1 }), -150, y - 0.1, -100, { shadow: false });
  part(g, geo.box(120, 0.06, 600), mat("#b3aea6"), -130, y + 0.03, -40, { shadow: false });
  runway(g, -200, y);
  track(g, "viaduct", 0, -40, y);
  part(g, geo.box(56, 16, 300), mat("#bcd7e8", { rough: 0.2 }), -70, y + 8, 0);
  part(g, geo.box(84, 1.6, 330), mat("#eef1f5"), -70, y + 17, 0);
  const truss = mat("#dfe4ea");
  for (let z = -150; z <= 150; z += 30) part(g, geo.torus(42, 0.8, Math.PI), truss, -70, y + 17, z, { sy: 0.3 });
  part(g, geo.box(30, 6, 500), mat("#e8ecf4"), -120, y + 3, 0);
  part(g, geo.cyl(2.2, 3.4, 70, 10), mat("#eef1f5"), -150, y + 35, 120);
  part(g, geo.sphere(6, 16, 12), mat("#7fd3f5", { rough: 0.2 }), -150, y + 72, 120, { sy: 0.7 });
  part(g, geo.cone(1.2, 12, 8), mat("#eef1f5"), -150, y + 82, 120);
  parked(g, -142, y, [-200, -140, -80, 80, 140, 200], "bkk");
  for (let x = 30; x > -300; x -= 14) palm(g, x, y, -170 - a.rnd() * 20, 7);
  return departing(g, -200, y, "bkk");
}

// --- Vienna ↔ Schwechat -------------------------------------------------------------------------

const vienBlocks: Zone = {
  len: 160,
  track: "grade",
  build(a) {
    ground(a, "#cfc8b6");
    const walls = ["#efe0b8", "#e9cf9a", "#f3ead6", "#e8d2c0"].map((c) => mat(c));
    const roof = mat("#b5523b");
    let i = 0;
    for (let x = a.x0 - 8; x > a.x1 + 8; x -= 19) {
      for (const cz of [-42, -62, -82, -102]) {
        const h = 6 + a.rnd() * 3;
        const w = walls[i++ % walls.length];
        for (const [dx, dz, bw, bd] of [
          [0, -6, 16, 4],
          [0, 6, 16, 4],
          [-6, 0, 4, 8],
          [6, 0, 4, 8],
        ]) {
          part(a.g, geo.box(bw, h, bd), w, x + dx, a.y + h / 2, cz + dz, { shadow: false });
          part(a.g, geo.box(bw + 0.4, 1.2, bd + 0.4), roof, x + dx, a.y + h + 0.6, cz + dz, { shadow: false });
        }
      }
    }
    // A street of lime trees between the line and the first blocks.
    part(a.g, geo.box(a.x0 - a.x1, 0.06, 7), mat("#9a9a98"), (a.x0 + a.x1) / 2, a.y + 0.03, -26, { shadow: false });
    for (let x = a.x0 - 3; x > a.x1; x -= 7 + a.rnd() * 3) {
      part(a.g, geo.cyl(0.18, 0.22, 2.4, 6), mat("#6b5440"), x, a.y + 1.2, -21, { shadow: false });
      treeBall(a.g, x, a.y + 2, -21, 1.6 + a.rnd() * 0.6, "#6aa25e");
    }
    // A church with a green copper spire.
    const cx = (a.x0 + a.x1) / 2 + 9;
    part(a.g, geo.box(8, 10, 18), mat("#efe7d6"), cx, a.y + 5, -124);
    part(a.g, geo.box(4, 22, 4), mat("#efe7d6"), cx, a.y + 11, -112);
    part(a.g, geo.cone(2.8, 10, 8), mat("#5fa08a"), cx, a.y + 27, -112);
    // The Vienna Woods, low on the horizon.
    hills(a, 0.6, ["#7aa37a", "#86aa8a", "#9ab7a4"]);
  },
};

const simmering: Zone = {
  len: 110,
  track: "grade",
  build(a) {
    ground(a, "#bdb7a8");
    // The four gasometers in a row: round brick drums with glass domes.
    const brick = mat("#a8573d");
    const band = mat("#c98a6a");
    const glass = mat("#9fc3d6", { rough: 0.2 });
    const step = (a.x0 - a.x1) / 4.6;
    for (let i = 0; i < 4; i++) {
      const x = a.x0 - step * (0.8 + i);
      part(a.g, geo.cyl(12, 12, 22, 28), brick, x, a.y + 11, -48);
      for (const by of [6, 13, 19])
        part(a.g, geo.cyl(12.15, 12.15, 1.2, 28), band, x, a.y + by, -48, { shadow: false });
      part(a.g, geo.sphere(12, 24, 10), glass, x, a.y + 22, -48, { sy: 0.3 });
    }
    for (let x = a.x0 - 5; x > a.x1; x -= 16)
      part(a.g, geo.box(12, 5, 9), mat("#9aa1a9"), x, a.y + 2.5, -27, { shadow: false });
    part(a.g, geo.cyl(1.2, 1.8, 34, 10), mat("#a8573d"), a.x1 + 20, a.y + 17, -26);
  },
};

const refinery: Zone = {
  len: 85,
  track: "grade",
  build(a) {
    ground(a, "#b8b29e");
    const white = mat("#eef1f5");
    for (let x = a.x0 - 6; x > a.x1; x -= 15)
      for (const z of [-24, -44]) part(a.g, geo.cyl(6, 6, 7, 18), white, x + a.rnd() * 4, a.y + 3.5, z);
    // Chimneys with red and white bands and a flare burning at the top.
    const red = mat("#d8343f");
    for (const [k, z] of [
      [0.3, -55],
      [0.6, -62],
      [0.85, -50],
    ]) {
      const x = a.x0 - (a.x0 - a.x1) * k;
      part(a.g, geo.cyl(1.0, 1.5, 40, 10), white, x, a.y + 20, z);
      for (const by of [30, 36]) part(a.g, geo.cyl(1.1, 1.15, 2.4, 10), red, x, a.y + by, z, { shadow: false });
      const f = group(a.g, x, a.y + 40, z);
      part(f, geo.cone(1.1, 4, 8), mat("#ffb347", { emissive: "#ff7a1a", emissiveIntensity: 1.2 }), 0, 2, 0, {
        shadow: false,
      });
      a.flames.push(f);
    }
    const pipe = mat("#9aa1a9");
    for (const [y, z] of [
      [3, -15],
      [5, -16],
    ])
      part(a.g, geo.box(a.x0 - a.x1, 0.6, 0.6), pipe, (a.x0 + a.x1) / 2, a.y + y, z, { shadow: false });
  },
};

const marchfeld: Zone = {
  len: 170,
  track: "grade",
  build(a) {
    ground(a, "#9fc27a");
    // Strips of fields, rows of poplars, wind turbines turning in the distance.
    const fields = ["#e3cf7a", "#8fbf6a", "#b59a6a", "#a9cf7a"].map((c) => mat(c, { rough: 1 }));
    let n = 0;
    for (let z = -8; z > -200; z -= 18)
      part(a.g, geo.box(a.x0 - a.x1, 0.1, 17), fields[n++ % fields.length], (a.x0 + a.x1) / 2, a.y + 0.03, z, {
        shadow: false,
      });
    for (let x = a.x0; x > a.x1; x -= 5) treeBall(a.g, x, a.y, -44, 1.6, "#4f8a4a", 3);
    const white = mat("#f4f6f8");
    for (let x = a.x0 - 15; x > a.x1; x -= 42) {
      const z = -80 - a.rnd() * 100;
      part(a.g, geo.cyl(0.6, 1.0, 46, 10), white, x, a.y + 23, z);
      part(a.g, geo.box(1.6, 1.6, 4), white, x, a.y + 46.5, z);
      const rotor = group(a.g, x, a.y + 46.5, z + 2.2);
      for (let b = 0; b < 3; b++) {
        const blade = group(rotor);
        blade.rotation.z = (b / 3) * Math.PI * 2;
        part(blade, geo.box(0.8, 20, 0.3), white, 0, 10, 0, { shadow: false });
      }
      rotor.rotation.z = a.rnd() * 6;
      a.spin.push(rotor);
    }
  },
};

/** Vienna airport: its tall tower with the big glass top, the long terminal, the line going under it. */
function vieEnd(g: THREE.Group, a: EndArgs): (t: number) => void {
  const y = a.y;
  part(g, geo.box(500, 0.2, 700), mat("#9fc27a", { rough: 1 }), -150, y - 0.1, -100, { shadow: false });
  part(g, geo.box(120, 0.06, 600), mat("#b3aea6"), -130, y + 0.03, -40, { shadow: false });
  runway(g, -200, y);
  track(g, "grade", 0, -22, y);
  // The tunnel mouth the train will dive into, under the terminal.
  part(g, geo.box(3, 6, 8), mat("#c7c3bb"), -22, y + 3, 1.47);
  part(g, geo.box(3.2, 4.4, 5), mat("#2b2d33"), -22, y + 2.2, 1.47);
  part(g, geo.box(44, 14, 240), mat("#eef1f5"), -60, y + 7, 0);
  for (let k = 3; k < 14; k += 3.5)
    part(g, geo.box(44.2, 1.6, 240.2), mat("#9fc3d6", { rough: 0.2 }), -60, y + k, 0, { shadow: false });
  part(g, geo.cyl(2.0, 2.8, 64, 12), mat("#eef1f5"), -110, y + 32, 70);
  part(g, geo.sphere(8, 20, 14), mat("#7fd3f5", { rough: 0.2 }), -110, y + 66, 70, { sy: 0.55 });
  part(g, geo.cyl(8.4, 8.4, 0.8, 20), mat("#eef1f5"), -110, y + 70, 70);
  part(g, geo.cyl(0.3, 0.3, 10, 6), mat("#d8343f"), -110, y + 75, 70);
  parked(g, -100, y, [-190, -130, 130, 190], "vie");
  return departing(g, -200, y, "vie");
}

// --- the routes -----------------------------------------------------------------------------------

export const ROUTES: Record<CityId, Route> = {
  japan: {
    city: "japan",
    airport: "kix",
    groundY: -1.2,
    train: "local",
    seat: "#3f8a5a",
    floor: "#c9c3b4",
    wall: "#ecebe4",
    ads: [
      ["#ff8fa3", "パン"],
      ["#3fa9f5", "うみ"],
    ],
    shoesOff: true,
    sky: ["#5ea8ff", "#a9dcff", "#fff1d6"],
    zones: [konanFields, osakaCity, osakaBay],
    corridor: 10,
    airportEnd: kixEnd,
    reveal: { toAirport: "trip.sea", toCity: "flight.look" },
  },
  bangkok: {
    city: "bangkok",
    airport: "bkk",
    groundY: -9,
    train: "airport",
    seat: "#3d5a9e",
    floor: "#bfc4cc",
    wall: "#eef0f2",
    ads: [
      ["#ff7a59", "🥭"],
      ["#5a3d8a", "🐘"],
    ],
    shoesOff: false,
    sky: ["#6fb6ff", "#cfe8ff", "#ffe7c2"],
    zones: [bkkTowers, bkkSprawl, bkkFields],
    corridor: 24,
    airportEnd: bkkEnd,
    reveal: { toAirport: "flight.look", toCity: "flight.look" },
  },
  vienna: {
    city: "vienna",
    airport: "vie",
    groundY: -1.2,
    train: "airport",
    seat: "#2f5d46",
    floor: "#b9bdb8",
    wall: "#f0f0ec",
    ads: [
      ["#d8343f", "EIS 🍦"],
      ["#3fa34d", "🎡"],
    ],
    shoesOff: false,
    sky: ["#6aa6e8", "#c4defa", "#f4f1e6"],
    zones: [vienBlocks, simmering, refinery, marchfeld],
    corridor: 30,
    airportEnd: vieEnd,
    reveal: { toAirport: "flight.look", toCity: "flight.look" },
  },
};
