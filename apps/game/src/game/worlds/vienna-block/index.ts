import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { damp, geo, mat, part } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx } from "../../context";
import { travelBoard } from "../../travel";
import { bakery } from "../../bakery";
import { t } from "../../../i18n";
import type { BuiltWorld, DevSpot } from "../types";
import {
  BOUNDS,
  BOXES,
  CURB,
  CURVE,
  CYLS,
  ARM,
  BAKERY,
  CAT,
  EXTRAS,
  FOUNTAIN,
  FIAKER_IN,
  FIAKER_OUT,
  PIGEONS,
  POIS,
  RAMPS,
  R_IN,
  R_OUT,
  SLAB,
  SPAWN,
  STOP,
  STOP_E,
  TERRACE,
  TRACK_IN,
  TRACK_OUT,
  VIEWS,
  WALK_S,
  WHEEL,
  type Box,
  type Cat,
  type Cyl,
  type PathSpec,
  type Poi,
  type Ramp,
} from "./plan";

/**
 * Vienna block: a grey-box layout spike for a new Vienna level. One closed, diorama-like block
 * built around a few walking loops: from the tram stop up a lane that bends onto a small square under
 * the cathedral roof, on up to the cathedral itself, out past its porch to the east tram street, down
 * to the crossing into the Prater side street, through a gate into the Innenhof (where the Riesenrad
 * turns in the one gap in the roofs) and back out to the stop; the Kaffeehaus passage and carriage
 * arch link the square and the Innenhof. Plain boxes in a few flat colors by category, with a small
 * numbered label for each item of the brief and a lettered one for extras (see `plan.ts`).
 * The art kit replaces all of it later; only the layout, the views and the colliders matter here.
 *
 * URL switches for screenshots: `?labels=0` hides the item labels, `?zones=0` turns off the trial
 * camera zones (views that tilt the camera up when she stands still at a key spot).
 */

/** Flat colors by category. */
const COLORS: Record<Cat, string> = {
  edge: "#6e5d4b",
  road: "#85817c",
  ground: "#d8cfbd",
  building: "#e3c98f",
  backdrop: "#a7b3c0",
  landmark: "#4f9a6a",
  prop: "#b48fd2",
  rail: "#4a4a50",
};
const VEHICLE = "#d8423b";
const MARKER = "#ff3fb4";
const EXTRA = "#2f7fe0";

function flag(name: string) {
  return new URLSearchParams(location.search).get(name) !== "0";
}

export function build(ctx: GameCtx): BuiltWorld {
  const { scene, physics } = ctx;
  const unit = geo.box(1, 1, 1);
  const mats = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, mat(c, { rough: 0.9 })])) as Record<
    Cat,
    THREE.MeshStandardMaterial
  >;
  const flat = new Set<Cat>(["road", "ground", "edge", "rail"]);
  // Building masses get one of a few shades of their color, so neighbors and depth read apart.
  const SHADES = [1, 0.9, 1.07, 0.95];
  const shaded = (cat: Cat) =>
    SHADES.map((k) => {
      const m = mats[cat].clone();
      m.color.multiplyScalar(k);
      return m;
    });
  const tints: Partial<Record<Cat, THREE.MeshStandardMaterial[]>> = {
    building: shaded("building"),
    backdrop: shaded("backdrop"),
  };
  let nth = 0;

  const addBox = (b: Box) => {
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    const d = b.z1 - b.z0;
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    const cz = (b.z0 + b.z1) / 2;
    const tinted = tints[b.cat];
    const m = tinted ? tinted[nth++ % tinted.length] : mats[b.cat];
    part(scene, unit, m, cx, cy, cz, { ry: b.ry ?? 0, sx: w, sy: h, sz: d, shadow: !flat.has(b.cat) });
    if (b.solid === false || b.cat === "rail") return;
    physics.box(cx, cy, cz, w / 2, h / 2, d / 2, b.ry ?? 0);
  };
  const addCyl = (c: Cyl) => {
    const n = c.segments ?? 10;
    const h = c.y1 - c.y0;
    part(scene, geo.cyl(c.r, c.r, 1, n), mats[c.cat], c.x, (c.y0 + c.y1) / 2, c.z, { sy: h });
    if (c.solid !== false) physics.cylinder(c.x, (c.y0 + c.y1) / 2, c.z, h / 2, c.r);
  };
  for (const b of BOXES) addBox(b);
  for (const r of RAMPS) addRamp(ctx, r, unit, mats[r.cat]);
  for (const c of CYLS) addCyl(c);

  // The tram stop's sign doubles as the travel point, so she can leave.
  travelBoard(ctx, STOP.x1 - 1.9, CURB, WALK_S.z0 + 0.45, 0, { title: "1", accent: "#c8352e" });

  // The bakery on the bend's rise: bread for the pigeons up at the cathedral.
  bakery(ctx, BAKERY.x, BAKERY.z, { y: TERRACE, rot: BAKERY.rot });
  fountain(ctx);

  if (flag("labels")) labels(ctx);
  hazeCards(ctx);
  const traffic: Traffic = { tram: [], tramSouth: false, fiaker: [] };
  tram(ctx, traffic);
  fiaker(ctx, traffic);
  riesenrad(ctx);
  if (flag("zones")) cameraZones(ctx);

  const surfaceAt = (_x: number, _z: number, y: number): Surface => (y < 0.08 ? "asphalt" : "stone");

  const views: DevSpot[] = VIEWS.map((v) => ({ name: v.name, x: v.x, z: v.z, yaw: v.yaw }));
  const orbit: DevSpot[] = [
    { name: "Overview", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [-22, 56, 92], target: [26, 4, 10] },
    { name: "Oblique SE", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [84, 70, 80], target: [28, 2, 8] },
    { name: "Oblique NE", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [80, 60, -50], target: [26, 2, 6] },
    { name: "Top", x: SPAWN.x, z: SPAWN.z, yaw: Math.PI, cam: [32, 105, 8.1], target: [32, 0, 8] },
    { name: "Eye: stop", x: 9.5, z: 39.6, yaw: Math.PI, cam: [9.5, 1.1, 41], target: [11, 9, 20] },
    { name: "Eye: bend", x: 18.6, z: 17.4, yaw: Math.PI, cam: [17.9, 1.1, 19.2], target: [24, 10, -4] },
    { name: "Eye: gap", x: 31, z: 31.6, yaw: Math.PI / 2, cam: [30, 1.1, 31.6], target: [60, 6, 32] },
  ];

  return {
    spawn: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z),
    // Camera south of her, so she faces north up the lane.
    spawnYaw: 0,
    arrival: { pos: new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z), yaw: 0 },
    bounds: unionBounds(BOUNDS),
    surfaceAt,
    gifts: [],
    birds: [{ area: { x: PIGEONS.x, z: PIGEONS.z, r: PIGEONS.r }, count: PIGEONS.count }],
    cats: [{ x: CAT.x, z: CAT.z, y: CAT.y, r: 1, perch: true, nap: true, yaw: -Math.PI / 2 }],
    devSpots: [
      { group: "Key views (follow camera)", spots: views },
      { group: "Orbit views", spots: orbit },
    ],
  };
}

/**
 * The Trinkbrunnen at the bend: pressing it sends an arc of water from the spout into the basin for a
 * couple of seconds.
 */
function fountain(ctx: GameCtx) {
  const spout = new THREE.Vector3(FOUNTAIN.x - 0.14, TERRACE + 1.02, FOUNTAIN.z);
  const at = new THREE.Vector3(FOUNTAIN.x - 0.7, TERRACE, FOUNTAIN.z);
  let running = 0;
  const vel = new THREE.Vector3();
  ctx.updaters.push((dt) => {
    if (running <= 0) return;
    running -= dt;
    for (let i = 0; i < 3; i++) {
      vel.set(-0.55 - Math.random() * 0.15, 0.6 + Math.random() * 0.2, (Math.random() - 0.5) * 0.08);
      ctx.fx.sparkle.spawn(spout, vel, {
        life: 0.5,
        size: 0.03,
        grav: 9,
        drag: 0,
        color: i ? "#8fd8ff" : "#ffffff",
      });
    }
  });
  const drink = () => {
    if (running <= 0) ctx.sfx.noise(2.2, { vol: 0.05, freq: 1800, q: 0.6 });
    running = 2.2;
    ctx.sfx.splash(0.3);
  };
  ctx.interactables.push({
    pos: () => at,
    radius: 1.2,
    icon: "💧",
    label: t("act.drink"),
    enabled: () => true,
    act: drink,
    onUse: { bread: null, squirtGun: null, snowball: null },
  });
}

/** Keeps her inside any of the rects: outside them all, she goes to the nearest point of the nearest. */
function unionBounds(rects: { x0: number; x1: number; z0: number; z1: number }[]) {
  return (p: THREE.Vector3) => {
    let bx = p.x;
    let bz = p.z;
    let best = Infinity;
    for (const r of rects) {
      const x = Math.min(r.x1, Math.max(r.x0, p.x));
      const z = Math.min(r.z1, Math.max(r.z0, p.z));
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < best) {
        best = d;
        bx = x;
        bz = z;
      }
      if (d === 0) return;
    }
    p.x = bx;
    p.z = bz;
  };
}

/** A sloped slab (see `Ramp`), mesh and (unless `solid: false`) collider. */
function addRamp(ctx: GameCtx, r: Ramp, unit: THREE.BufferGeometry, m: THREE.Material) {
  const alongZ = r.axis === "z";
  const run = alongZ ? r.z1 - r.z0 : r.x1 - r.x0;
  const dy = r.yB - r.yA;
  const len = Math.hypot(run, dy);
  const a = Math.atan2(dy, run);
  const euler = alongZ ? new THREE.Euler(-a, 0, 0) : new THREE.Euler(0, 0, a);
  const up = new THREE.Vector3(0, 1, 0).applyEuler(euler);
  const size = alongZ ? new THREE.Vector3(r.x1 - r.x0, r.thick, len) : new THREE.Vector3(len, r.thick, r.z1 - r.z0);
  const mid = new THREE.Vector3((r.x0 + r.x1) / 2, (r.yA + r.yB) / 2, (r.z0 + r.z1) / 2);
  const center = mid.clone().addScaledVector(up, -r.thick / 2);
  part(ctx.scene, unit, m, center.x, center.y, center.z, {
    rx: euler.x,
    rz: euler.z,
    sx: size.x,
    sy: size.y,
    sz: size.z,
  });
  if (r.solid === false) return;
  const half = size.clone().multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromEuler(euler);
  const body = ctx.physics.world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed()
      .setTranslation(center.x, center.y, center.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
  );
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
}

/**
 * Canvas tag "12 Poster column" (pink for the brief's items, blue for lettered extras), small and
 * constant size on screen. Dev only, so no translation.
 */
function labelSprite(p: Poi) {
  const color = typeof p.n === "number" ? MARKER : EXTRA;
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 72;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(2, 2, 316, 68, 18);
  g.fill();
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.arc(38, 36, 26, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.font = "900 30px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(p.n), 38, 38);
  g.fillStyle = "#ffffff";
  g.font = "800 30px sans-serif";
  g.textAlign = "left";
  g.fillText(p.name, 74, 38, 236);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // About 3% of the screen's height, so labels don't fill the view up close.
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, sizeAttenuation: false }));
  s.scale.set(0.12, 0.027, 1);
  s.renderOrder = 3;
  s.userData.dynamic = true;
  return s;
}

/** One floating label per item of the brief (moving ones ride their mover). */
const moverLabels = new Map<number | string, THREE.Sprite>();
function labels(ctx: GameCtx) {
  moverLabels.clear();
  for (const p of [...POIS, ...EXTRAS]) {
    const s = labelSprite(p);
    if (p.moving) {
      moverLabels.set(p.n, s);
      continue;
    }
    s.position.set(p.x, p.y, p.z);
    ctx.scene.add(s);
  }
}

/**
 * Where the tram streets and the Prater side street leave the slab: a card in the fog color, opaque
 * at the bottom and fading out above, so the tram drives into haze instead of off a cliff.
 */
function hazeCards(ctx: GameCtx) {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.42, "rgba(255,255,255,1)");
  grad.addColorStop(0.85, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: false });
  const cards: [number, number, number, number, number][] = [
    // x, z, ry, width, height
    [SLAB.x0 + 0.5, 50, Math.PI / 2, 26, 26],
    [ARM.x1 - 0.5, 32, -Math.PI / 2, 14, 14],
    [46, SLAB.z0 + 0.5, 0, 14, 26],
  ];
  for (const [x, z, ry, w, h] of cards) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    card.position.set(x, -2.6 + h / 2, z);
    card.rotation.y = ry;
    card.renderOrder = 2;
    ctx.scene.add(card);
  }
  ctx.updaters.push(() => {
    const fog = (ctx.scene.parent as THREE.Scene | null)?.fog as THREE.Fog | null | undefined;
    if (fog) m.color.copy(fog.color);
  });
}

/** A polyline sampled every `STEP` meters, for movers: position and heading by distance. */
const STEP = 0.5;
class Path {
  readonly pts: THREE.Vector2[] = [];
  constructor({ corners, arcs }: PathSpec) {
    const raw: THREE.Vector2[] = [];
    corners.forEach(([x, z], i) => {
      raw.push(new THREE.Vector2(x, z));
      for (const a of arcs.filter((q) => q.at === i)) {
        const n = Math.ceil((Math.abs(a.a1 - a.a0) * a.r) / 0.25);
        for (let k = 0; k <= n; k++) {
          const t = a.a0 + ((a.a1 - a.a0) * k) / n;
          raw.push(new THREE.Vector2(a.cx + Math.cos(t) * a.r, a.cz + Math.sin(t) * a.r));
        }
      }
    });
    // Resample evenly.
    this.pts.push(raw[0].clone());
    let carry = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const seg = a.distanceTo(b);
      let d = STEP - carry;
      while (d <= seg) {
        this.pts.push(a.clone().lerp(b, d / seg));
        d += STEP;
      }
      carry = seg - (d - STEP);
    }
  }
  get length() {
    return (this.pts.length - 1) * STEP;
  }
  at(s: number, out: THREE.Vector2) {
    const f = THREE.MathUtils.clamp(s / STEP, 0, this.pts.length - 1.001);
    const i = Math.floor(f);
    return out.copy(this.pts[i]).lerp(this.pts[i + 1], f - i);
  }
  /** Heading (three.js rotation.y, local +z forward) from a chord `span` long centered on `s`. */
  heading(s: number, span: number) {
    const a = this.at(s - span / 2, tmpA);
    const b = this.at(s + span / 2, tmpB);
    return Math.atan2(b.x - a.x, b.y - a.y);
  }
  /** Whether `p` is within `half` of the path anywhere between `s0` and `s1`. */
  near(p: THREE.Vector3, s0: number, s1: number, half: number) {
    const i0 = Math.max(0, Math.floor(s0 / STEP));
    const i1 = Math.min(this.pts.length - 1, Math.ceil(s1 / STEP));
    for (let i = i0; i <= i1; i++) {
      const q = this.pts[i];
      if ((q.x - p.x) ** 2 + (q.y - p.z) ** 2 < half * half) return true;
    }
    return false;
  }
}
const tmpA = new THREE.Vector2();
const tmpB = new THREE.Vector2();
const tmpP = new THREE.Vector2();

function kinematic(ctx: GameCtx, hx: number, hy: number, hz: number) {
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(0, hy, 0), body);
  return body;
}

function placeBody(body: RAPIER.RigidBody, x: number, y: number, z: number, ry: number) {
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  body.setNextKinematicTranslation({ x, y, z });
  body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
}

function moverGroup(ctx: GameCtx, parts: [number, number, number, number, number, number][], color = VEHICLE) {
  const group = new THREE.Group();
  group.userData.dynamic = true;
  const m = mat(color, { rough: 0.7 });
  for (const [w, h, d, x, y, z] of parts) part(group, geo.box(w, h, d), m, x, y, z);
  ctx.scene.add(group);
  return group;
}

/** Where the movers are this frame, so they wait for each other (ground points, empty when hidden). */
interface Traffic {
  tram: THREE.Vector3[];
  tramSouth: boolean;
  fiaker: THREE.Vector3[];
}

/**
 * The tram (#19): one red-and-cream car, alternating between the two tracks every 25 s or so.
 * Southbound it stops at the Prater stop, rounds the corner on the block-side track and stops at the
 * stop; northbound it rounds it on the outer track. It stops for her (and the Fiaker) on the track
 * ahead of it.
 */
function tram(ctx: GameCtx, traffic: Traffic) {
  const LEN = 12;
  const W = 2.4;
  const group = moverGroup(ctx, [
    [W, 1.4, LEN, 0, 0.35 + 0.7, 0],
    [W, 0.06, LEN - 0.6, 0, 1.78, 0],
    [W - 0.1, 1.5, LEN - 0.4, 0, 2.56, 0],
    [1.2, 0.5, 2.4, 0, 3.55, 0],
  ]);
  // Cream window band and roof, so it reads as a Vienna tram even in grey-box.
  const cream = mat("#efe2c4", { rough: 0.8 });
  part(group, geo.box(W + 0.02, 0.9, LEN - 0.8), cream, 0, 2.5, 0);
  part(group, geo.box(W - 0.2, 0.12, LEN - 0.4), cream, 0, 3.36, 0);
  const label = moverLabels.get(19);
  if (label) {
    label.position.set(0, 5, 0);
    group.add(label);
  }
  group.name = "tram";
  const body = kinematic(ctx, W / 2, 1.7, LEN / 2);
  const south = new Path({
    corners: [
      [TRACK_IN, SLAB.z0 - 12],
      [TRACK_IN, CURVE.z],
      [CURVE.x, TRACK_IN],
      [SLAB.x0 - 14, TRACK_IN],
    ],
    arcs: [{ at: 1, cx: CURVE.x, cz: CURVE.z, r: R_IN, a0: 0, a1: Math.PI / 2 }],
  });
  const north = new Path({
    corners: [
      [SLAB.x0 - 14, TRACK_OUT],
      [CURVE.x, TRACK_OUT],
      [TRACK_OUT, CURVE.z],
      [TRACK_OUT, SLAB.z0 - 12],
    ],
    arcs: [{ at: 1, cx: CURVE.x, cz: CURVE.z, r: R_OUT, a0: Math.PI / 2, a1: 0 }],
  });
  // Where the southbound car stops, in order: its middle at the Prater stop, then at the stop's sign.
  const first = (f: (q: THREE.Vector2) => boolean) => {
    for (let s = 0; s < south.length; s += STEP) if (f(south.at(s, tmpP))) return s;
    return south.length;
  };
  const stops = [
    first((q) => q.y >= (STOP_E.z0 + STOP_E.z1) / 2),
    first((q) => q.y >= TRACK_IN - 0.01 && q.x <= (STOP.x0 + STOP.x1) / 2),
  ];
  const VMAX = 7;
  let path = south;
  let s = 30;
  let v = VMAX;
  let dwell = 0;
  let next = 0;
  let gap = 0;
  const ends = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  ctx.updaters.push((dt) => {
    if (gap > 0) {
      gap -= dt;
      group.visible = false;
      traffic.tram = [];
      if (gap <= 0) {
        path = path === south ? north : south;
        s = 0;
        v = VMAX;
        next = 0;
      }
      return;
    }
    let want = VMAX;
    // Stop for her, or the Fiaker, on the track just ahead.
    const blocked = (q: THREE.Vector3) => q.y < 1.2 && path.near(q, s + LEN / 2, s + LEN / 2 + 4.5, W / 2 + 0.7);
    if (blocked(ctx.playerPos) || traffic.fiaker.some(blocked)) want = 0;
    if (path === south && next < stops.length) {
      const toStop = stops[next] - s;
      if (toStop <= 0) {
        next++;
        dwell = 6;
      } else if (toStop < 16) want = Math.min(want, 0.6 + toStop * 0.45);
    }
    if (dwell > 0) {
      dwell -= dt;
      want = 0;
    }
    // Slower round the corner.
    const h0 = path.heading(s - 3, 2);
    const h1 = path.heading(s + 6, 2);
    if (Math.abs(Math.sin(h1 - h0)) > 0.2) want = Math.min(want, 3.5);
    v = damp(v, want, want < v ? 5 : 1.2, dt);
    s += v * dt;
    if (s > path.length) {
      gap = 4;
      return;
    }
    group.visible = true;
    const at = path.at(s, tmpP);
    const ry = path.heading(s, LEN * 0.6);
    group.position.set(at.x, 0, at.y);
    group.rotation.y = ry;
    placeBody(body, at.x, 0, at.y, ry);
    ends.forEach((e, i) => {
      const q = path.at(s + (i - 1) * (LEN / 2), tmpA);
      e.set(q.x, 0, q.y);
    });
    traffic.tram = ends;
    traffic.tramSouth = path === south;
  });
}

/**
 * The Fiaker (#23): two horses and a carriage waiting at their stand in the precinct. Now and then it
 * drives out past the porch and north up the tram street into the haze, and some time later comes
 * back the same way and turns round onto its stand. It stops for her, and for the tram, ahead of it,
 * and leaves (or comes back) while the tram is on the other track.
 */
function fiaker(ctx: GameCtx, traffic: Traffic) {
  const out = new Path(FIAKER_OUT);
  const back = new Path(FIAKER_IN);
  const horses = moverGroup(
    ctx,
    [
      [0.45, 1.0, 2.1, -0.38, 1.25, 0],
      [0.45, 1.0, 2.1, 0.38, 1.25, 0],
      [0.35, 0.8, 0.5, -0.38, 1.95, 1.0],
      [0.35, 0.8, 0.5, 0.38, 1.95, 1.0],
      [1.2, 0.75, 1.9, 0, 0.38, 0],
    ],
    "#ece6da",
  );
  const carriage = moverGroup(ctx, [
    [1.5, 0.9, 2.6, 0, 1.0, 0],
    [1.4, 0.9, 1.2, 0, 1.9, -0.6],
    [0.1, 1.1, 1.1, -0.75, 0.55, 0.9],
    [0.1, 1.1, 1.1, 0.75, 0.55, 0.9],
    [0.1, 1.3, 1.3, -0.75, 0.65, -0.8],
    [0.1, 1.3, 1.3, 0.75, 0.65, -0.8],
  ]);
  const label = moverLabels.get(23);
  if (label) {
    label.position.set(0, 3.2, 0);
    carriage.add(label);
  }
  horses.name = "fiaker";
  const bodyH = kinematic(ctx, 0.75, 1, 1.15);
  const bodyC = kinematic(ctx, 0.8, 1.2, 1.4);
  // The path's reference point is the middle: horses ahead of it, carriage behind.
  const HORSE = 1.7;
  const CARRIAGE = -1.4;
  const S0 = 1.5;
  const VMAX = 1.8;
  const pts = [new THREE.Vector3(), new THREE.Vector3()];
  let path = back;
  let s = back.length - 1.8;
  let v = 0;
  let wait = 10;
  let away = false;
  const place = () => {
    for (const [i, g, b, off] of [
      [0, horses, bodyH, HORSE],
      [1, carriage, bodyC, CARRIAGE],
    ] as const) {
      const at = path.at(s + off, tmpP);
      const ry = path.heading(s + off, 1.6);
      // On the road (the tram street) it drives a curb lower than on the paving.
      const y = at.x > 42.3 ? 0 : CURB;
      g.position.set(at.x, y, at.y);
      g.rotation.y = ry;
      placeBody(b, at.x, y, at.y, ry);
      pts[i].set(at.x, y, at.y);
    }
  };
  place();
  traffic.fiaker = pts;
  ctx.updaters.push((dt) => {
    if (wait > 0) {
      // Leave the stand, or come back out of the haze, only while the tram is on the other track.
      // (Out goes north on the outer track, back comes south on the block-side one.)
      const clear = traffic.tram.length === 0 || traffic.tramSouth === !away;
      if (wait - dt > 0 || clear) wait -= dt;
      if (wait > 0) return;
      if (away) {
        path = back;
        s = S0;
        away = false;
        horses.visible = carriage.visible = true;
        traffic.fiaker = pts;
      } else {
        path = out;
        s = S0;
      }
      v = 0;
    }
    let want = VMAX;
    const ahead = s + HORSE + 1.1;
    const blocked = (q: THREE.Vector3) => path.near(q, ahead, ahead + 2.5, 1.4);
    if (blocked(ctx.playerPos) || traffic.tram.some((q) => path.near(q, ahead, ahead + 3, 2))) want = 0;
    // Slow into the bends and onto the stand.
    if (path === back && path.length - 1.8 - s < 6) want = Math.min(want, 0.4 + (path.length - 1.8 - s) * 0.25);
    v = damp(v, want, want < v ? 6 : 0.8, dt);
    s += v * dt;
    if (path === out && s >= out.length - HORSE - 0.5) {
      // Gone into the haze up the tram street.
      away = true;
      wait = 20;
      horses.visible = carriage.visible = false;
      traffic.fiaker = [];
      for (const b of [bodyH, bodyC]) placeBody(b, 0, -20, 0, 0);
      return;
    }
    if (path === back && s >= back.length - 1.8) {
      s = back.length - 1.8;
      wait = 25;
      v = 0;
    }
    place();
  });
}

/**
 * The Riesenrad (#24) far beyond the east edge: a rim and spokes turning once every 90 s, with red
 * cabins that hang level. Framed by the courtyard's low wing and the side street toward the Prater.
 */
function riesenrad(ctx: GameCtx) {
  const m = mat("#5b6470", { rough: 0.8 });
  const red = mat("#c8352e", { rough: 0.7 });
  const root = new THREE.Group();
  root.position.set(WHEEL.x, WHEEL.y, WHEEL.z);
  root.userData.dynamic = true;
  ctx.scene.add(root);
  const wheel = new THREE.Group();
  root.add(wheel);
  const n = 30;
  const seg = ((Math.PI * 2) / n) * WHEEL.r + 0.1;
  for (const off of [-1.2, 1.2])
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      part(wheel, geo.box(0.35, 0.35, seg), m, off, Math.sin(a) * WHEEL.r, Math.cos(a) * WHEEL.r, {
        rx: -a + Math.PI / 2,
        shadow: false,
      });
    }
  for (let i = 0; i < 8; i++)
    part(wheel, geo.box(0.2, WHEEL.r * 2, 0.2), m, 0, 0, 0, { rx: (i / 8) * Math.PI, shadow: false });
  part(root, geo.box(3.4, 1.2, 1.2), m, 0, 0, 0, { shadow: false });
  const cabins: THREE.Mesh[] = [];
  for (let i = 0; i < WHEEL.cabins; i++)
    cabins.push(part(root, geo.box(2.6, 2.4, 3.6), red, 0, 0, 0, { shadow: false }));
  const label = moverLabels.get(24);
  if (label) {
    label.position.set(0, WHEEL.r + 3, 0);
    root.add(label);
  }
  ctx.updaters.push((_dt, t) => {
    const base = (t / WHEEL.period) * Math.PI * 2;
    wheel.rotation.x = -base;
    cabins.forEach((c, i) => {
      const a = base + (i / WHEEL.cabins) * Math.PI * 2;
      c.position.set(0, Math.sin(a) * WHEEL.r - 1.6, Math.cos(a) * WHEEL.r);
    });
  });
}

/**
 * Trial camera zones (data in `plan.ts`'s VIEWS): when she stands still for a moment at a key spot,
 * the camera swings round to the view and tilts up to the pitch the view needs; any step lets it go.
 * Level-local, through `ctx.stageCamera`, so nothing changes for other levels.
 */
function cameraZones(ctx: GameCtx) {
  const zones = VIEWS.filter((v) => v.pitch !== undefined);
  const last = new THREE.Vector3().copy(ctx.playerPos);
  let still = 0;
  let active: (typeof zones)[number] | null = null;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    const moved = Math.hypot(p.x - last.x, p.z - last.z);
    last.copy(p);
    still = moved / Math.max(dt, 1e-4) < 0.25 ? still + dt : 0;
    const here = zones.find((v) => (p.x - v.x) ** 2 + (p.z - v.z) ** 2 < v.r * v.r) ?? null;
    const want = still > 0.6 ? here : null;
    if (want === active) return;
    active = want;
    ctx.stageCamera?.(want ? { yaw: want.yaw + Math.PI, pitch: want.pitch, zoom: want.zoom } : null);
  });
}
