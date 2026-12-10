import * as THREE from "three";
import { geo, mat, part, group, m4, textTexture, glows } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import type { AirportTheme } from "./themes";
import { CAROUSEL, ESC_W, ESC_Z, F2, FLOOR, ZB } from "./layout";
import { subject } from "../../snaps";

const PLATE = 0.45;

function stripeTexture(base: string, line: string, edge: string) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 6) {
    g.fillStyle = line;
    g.fillRect(0, y, 64, 2);
  }
  g.fillStyle = edge;
  g.fillRect(0, 0, 6, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// --- Moving walkways ---------------------------------------------------------------------------

export type Belt = { x0: number; x1: number; z: number; y: number; dir: 1 | -1 };
const BELT_HALF = 0.6;
const BELT_TOP = 0.16;
export const BELT_SPEED = 2.8;

/** Long moving walkways along x: walk along one and you zoom (the level's conveyor carries her). */
export function walkways(ctx: GameCtx, belts: Belt[]) {
  const tex = stripeTexture("#a9b2bb", "#8d969f", "#5f6871");
  const surf = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 });
  const steel = mat("#c3ccd5", { rough: 0.3 });
  const rail = mat("#2f3640", { rough: 0.5 });
  const comb = mat("#f2c230", { rough: 0.5 });
  ctx.inst.define("balustrade", geo.box(1, 0.7, 0.04), mat("#cfeaf6", { rough: 0.15 }), false);
  for (const b of belts) {
    const L = b.x1 - b.x0;
    const cx = (b.x0 + b.x1) / 2;
    part(
      ctx.scene,
      geo.box(L + 0.8, BELT_TOP - 0.01, BELT_HALF * 2 + 0.5),
      steel,
      cx,
      b.y + (BELT_TOP - 0.01) / 2,
      b.z,
      { shadow: false },
    );
    const pg = new THREE.PlaneGeometry(L, BELT_HALF * 2);
    pg.rotateX(-Math.PI / 2);
    const uv = pg.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      uv.setXY(i, ((b.dir > 0 ? u : 1 - u) * L) / PLATE, uv.getY(i));
    }
    const belt = new THREE.Mesh(pg, surf);
    belt.position.set(cx, b.y + BELT_TOP + 0.003, b.z);
    belt.receiveShadow = true;
    ctx.scene.add(belt);
    for (const end of [b.x0, b.x1])
      part(
        ctx.scene,
        geo.box(0.35, 0.02, BELT_HALF * 2),
        comb,
        end + (end === b.x0 ? 0.15 : -0.15),
        b.y + BELT_TOP + 0.01,
        b.z,
        { shadow: false },
      );
    ctx.physics.box(cx, b.y + BELT_TOP / 2, b.z, (L + 0.8) / 2, BELT_TOP / 2, BELT_HALF + 0.25);
    // Balustrades: a glass panel with a black handrail on both sides, open at both ends.
    for (const s of [-1, 1]) {
      const z = b.z + s * (BELT_HALF + 0.17);
      part(ctx.scene, geo.box(L - 0.6, 0.18, 0.16), steel, cx, b.y + BELT_TOP + 0.09, z);
      ctx.inst.add("balustrade", m4(cx, b.y + BELT_TOP + 0.55, z, 0, L - 0.8, 1, 1));
      part(ctx.scene, geo.rbox(L - 0.4, 0.09, 0.12, 0.04), rail, cx, b.y + BELT_TOP + 1.0, z);
      ctx.physics.seeThrough(ctx.physics.box(cx, b.y + 0.6, z, (L - 0.4) / 2, 0.6, 0.07));
    }
    // An arrow on the floor before the entry.
    const entry = b.dir > 0 ? b.x0 - 0.9 : b.x1 + 0.9;
    part(ctx.scene, geo.cone(0.35, 0.6, 3), comb, entry, b.y + 0.02, b.z, {
      rz: -b.dir * (Math.PI / 2),
      sy: 1,
      sz: 0.06,
      shadow: false,
    });
  }
  ctx.updaters.push((dt) => {
    tex.offset.x -= (BELT_SPEED / PLATE) * dt;
  });
  beltFeedback(ctx, belts);
}

/** Which belt (if any) she's standing on. */
export function beltAt(belts: Belt[], x: number, y: number, z: number): Belt | null {
  for (const b of belts) {
    if (y > b.y + BELT_TOP + 0.25 || y < b.y + BELT_TOP - 0.2) continue;
    if (x > b.x0 && x < b.x1 && Math.abs(z - b.z) < BELT_HALF) return b;
  }
  return null;
}

/**
 * Feedback on the belts: a whoosh and sparkles when she steps on, speed streaks while she rides
 * with the belt, and a funny treadmill (sweat drops, whirring) when she walks against it.
 */
function beltFeedback(ctx: GameCtx, belts: Belt[]) {
  let on: Belt | null = null;
  let fxT = 0;
  let whirT = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    const v = ctx.playerVel;
    const b = beltAt(belts, p.x, p.y, p.z);
    if (b && b !== on) {
      ctx.sfx.noise(0.4, { vol: 0.07, freq: 500, slideTo: 1800, q: 1, attack: 0.05 });
      ctx.sfx.tone(880, 0.12, { type: "triangle", vol: 0.05, slideTo: 1320 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x, p.y + 0.1, p.z),
          new THREE.Vector3(Math.cos(a) * 1.2, 0.8, Math.sin(a) * 1.2),
          { life: 0.5, size: 0.06, drag: 3, color: "#bfe8ff" },
        );
      }
    }
    on = b;
    if (!b) return;
    const along = v.x * b.dir;
    fxT -= dt;
    whirT -= dt;
    if (along > 1) {
      if (fxT <= 0) {
        fxT = 0.06;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x + b.dir * 0.6, p.y + 0.2 + Math.random() * 0.8, p.z + (Math.random() - 0.5) * 0.6),
          new THREE.Vector3(-b.dir * 6, 0, 0),
          { life: 0.25, size: 0.05, color: "#ffffff" },
        );
      }
    } else if (along < -1) {
      // Treadmill! Running in place: sweat drops and a whirring belt.
      if (fxT <= 0) {
        fxT = 0.18;
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(p.x + (Math.random() - 0.5) * 0.2, p.y + 1.15, p.z + (Math.random() - 0.5) * 0.2),
          new THREE.Vector3((Math.random() - 0.5) * 1.5, 1.6, (Math.random() - 0.5) * 1.5),
          { life: 0.6, size: 0.07, grav: 6, color: "#7fd4ff" },
        );
      }
      if (whirT <= 0) {
        whirT = 0.5;
        ctx.sfx.tone(180, 0.45, { type: "sawtooth", vol: 0.015, slideTo: 240 });
      }
    }
  });
}

// --- Escalators --------------------------------------------------------------------------------

/**
 * An escalator from the ground floor at z = ESC_Z up to the balcony edge at z = ZB (y = F2), with
 * a flat landing at each end where the steps level out before they slide under the comb plate.
 * `up` carries her toward the balcony (−z), `down` toward the hall (+z).
 */
export type Escalator = { x: number; dir: "up" | "down" };
const ESC_SPEED = 1.5;
const RUN = ESC_Z - ZB;
const SLOPE = Math.atan2(F2, RUN);
const LEN = Math.hypot(RUN, F2);
const GRADE = F2 / RUN;
/** A step's depth, and the rise from one step to the next on the incline. */
const STEP = 0.4;
const RISE = STEP * GRADE;
/** Thickness of a tread, and how far its top stands above the floor on the landings. */
const TREAD_T = 0.03;
const TREAD_UP = 0.012;
/** The flat run at each end, and the comb plates' depth. Steps vanish under the combs' middles. */
const LAND = 0.8;
const COMB = 0.4;
const Z_TOP = ZB - LAND - COMB / 2;
const Z_BOT = ESC_Z + LAND + COMB / 2;
/** Outer ends of the balustrades (the far edges of the comb plates). */
const END_TOP = Z_TOP - COMB / 2;
const END_BOT = Z_BOT + COMB / 2;
/** The balustrade: side panels in the theme's color, glass on top, a handrail at RAIL. */
const SIDE_W = 0.2;
const SIDE_X = ESC_W / 2 + SIDE_W / 2;
const SKIRT = 0.22;
const RAIL = 1.0;

/** Polynomial smooth max and min: within `k` of each other, rounded by up to k/4. */
const smax = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.max(a, b) + (h * h * k) / 4;
};
const smin = (a: number, b: number, k: number) => -smax(-a, -b, k);

/** The incline's straight line at z, unclamped: the ramp she rides. */
const line = (z: number) => GRADE * (ESC_Z - z);
/** The escalator's riding surface height at z (or the floor beyond the run). */
const stepY = (z: number) => THREE.MathUtils.clamp(line(z), 0, F2);

/**
 * Where a tread's top is when its middle is at z: level on both landings and rounded at the bends.
 * Both bends round upward, so the steps never sink into the floor at either end.
 */
function treadY(z: number) {
  const k = 0.2;
  const y = line(z);
  const crest = Math.max(k - Math.abs(y - F2), 0) / k;
  return Math.min(smax(y, FLOOR, k), F2) + (crest * crest * k) / 4 + TREAD_UP;
}
/** The balustrade's base line: the same profile with wide, smooth bends. */
const sideY = (z: number) => smin(smax(line(z), FLOOR, 0.9), F2, 0.9);

/** Profile points along the escalator: dense through the bends, sparse on the straight. */
function profileZs() {
  const zs = [END_TOP, END_BOT];
  for (const zc of [ZB, ESC_Z]) for (let i = -10; i <= 10; i++) zs.push(zc + i * 0.12);
  for (let i = 1; i < 4; i++) zs.push(ZB + 1.2 + ((RUN - 2.4) * i) / 4);
  return zs.filter((z) => z >= END_TOP && z <= END_BOT).sort((a, b) => a - b);
}

/** A panel `t` thick at x, between lo(z) and hi(z) from END_TOP to END_BOT. */
function sidePanel(zs: number[], x: number, t: number, lo: (z: number) => number, hi: (z: number) => number) {
  const s = new THREE.Shape();
  zs.forEach((z, i) => (i ? s.lineTo(z, lo(z)) : s.moveTo(z, lo(z))));
  for (let i = zs.length - 1; i >= 0; i--) s.lineTo(zs[i], hi(zs[i]));
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  // Shape x → world z, extrusion → world x (a rotation, so faces stay outward).
  g.rotateY(-Math.PI / 2);
  g.translate(x + t / 2, 0, 0);
  return g;
}

/** The handrail's path: along the balustrade, and round in a loop at each end. */
function railCurve(x: number, zs: number[]) {
  const r = 0.2;
  const pts: THREE.Vector3[] = [];
  const loop = (zEnd: number, out: number, rev: boolean) => {
    const yc = sideY(zEnd) + RAIL - r;
    const p: THREE.Vector3[] = [new THREE.Vector3(x, yc - r, zEnd - out * 0.2)];
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 6;
      p.push(new THREE.Vector3(x, yc + r * Math.sin(a), zEnd + out * r * Math.cos(a)));
    }
    return rev ? p.reverse() : p;
  };
  pts.push(...loop(END_TOP, -1, false));
  for (const z of zs) if (z > END_TOP + 0.05 && z < END_BOT - 0.05) pts.push(new THREE.Vector3(x, sideY(z) + RAIL, z));
  pts.push(...loop(END_BOT, 1, true));
  return new THREE.CatmullRomCurve3(pts, false, "centripetal");
}

/** Grooved steel with yellow edges at the back and sides (the back is v = 1 on a box's top). */
function treadTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = "#a9b2bc";
  g.fillRect(0, 0, 128, 64);
  g.fillStyle = "#7c8691";
  for (let x = 2; x < 128; x += 5) g.fillRect(x, 0, 2, 64);
  g.fillStyle = "#f2c230";
  g.fillRect(0, 0, 128, 8);
  g.fillRect(0, 0, 5, 64);
  g.fillRect(123, 0, 5, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function escalators(ctx: GameCtx, th: AirportTheme, list: Escalator[]) {
  const side = mat(th.colors.accent, { rough: 0.45 });
  const glassM = mat("#cfeaf6", { rough: 0.15 });
  const rail = mat("#2f3640", { rough: 0.5 });
  const comb = mat("#f2c230", { rough: 0.5 });
  const zs = profileZs();
  const zc = (ESC_Z + ZB) / 2;
  for (const e of list) {
    // The body under the incline: its top clears the lowest corner of the steps by a few cm. (It's
    // tilted, so its top is (height / 2) / cos(slope) above its middle.)
    const bodyTop = F2 / 2 + TREAD_UP - RISE / 2 - TREAD_T - 0.04;
    part(ctx.scene, geo.box(ESC_W + 2 * SIDE_W, 0.7, LEN), side, e.x, bodyTop - 0.35 / Math.cos(SLOPE), zc, {
      rx: SLOPE,
    });
    ctx.physics.tiltedBox(e.x, F2 / 2 - 0.1, zc, ESC_W / 2 + SIDE_W, 0.1, LEN / 2, -SLOPE);
    for (const s of [-1, 1]) {
      const x = e.x + s * SIDE_X;
      // Side panels, glass on top and the handrail, all following the steps' profile.
      const lo = (z: number) => sideY(z) - 0.4;
      const mid = (z: number) => sideY(z) + SKIRT;
      const top = (z: number) => sideY(z) + RAIL - 0.04;
      part(ctx.scene, sidePanel(zs, x, SIDE_W, lo, mid), side);
      part(ctx.scene, sidePanel(zs, x, 0.04, mid, top), glassM, 0, 0, 0, { shadow: false });
      part(ctx.scene, new THREE.TubeGeometry(railCurve(x, zs), 64, 0.045, 6), rail);
      // Colliders: along the incline, and over each landing.
      ctx.physics.seeThrough(ctx.physics.tiltedBox(x, F2 / 2 + 0.55, zc, SIDE_W / 2, 0.55, LEN / 2, -SLOPE));
      ctx.physics.seeThrough(ctx.physics.box(x, F2 + 0.55, (END_TOP + ZB) / 2, SIDE_W / 2, 0.55, (ZB - END_TOP) / 2));
      ctx.physics.seeThrough(
        ctx.physics.box(x, FLOOR + 0.55, (ESC_Z + END_BOT) / 2, SIDE_W / 2, 0.55, (END_BOT - ESC_Z) / 2),
      );
    }
    // Comb plates where the steps go under, and an arrow on the floor at the way in.
    for (const [z, y] of [
      [Z_BOT, FLOOR],
      [Z_TOP, F2],
    ])
      part(ctx.scene, geo.box(ESC_W + 0.02, 0.03, COMB), comb, e.x, y + TREAD_UP + 0.017, z, { shadow: false });
    const inZ = e.dir === "up" ? END_BOT + 0.6 : END_TOP - 0.6;
    const inY = e.dir === "up" ? FLOOR : F2;
    part(ctx.scene, geo.cone(0.32, 0.55, 3), comb, e.x, inY + 0.02, inZ, {
      rx: Math.PI / 2,
      rz: e.dir === "up" ? Math.PI : 0,
      sy: 1,
      sz: 0.06,
      shadow: false,
    });
  }

  // The steps: a tread and a riser each, one instanced mesh for all of them. A step is placed by
  // the middle of its tread; its riser hangs from the tread's front (+z) edge down to the next one.
  const per = Math.ceil((Z_BOT - Z_TOP) / STEP) + 1;
  const span = per * STEP;
  const treadG = new THREE.BoxGeometry(ESC_W - 0.03, TREAD_T, STEP - 0.012);
  const riserG = new THREE.BoxGeometry(ESC_W - 0.03, 1, 0.02).translate(0, -0.5, 0);
  const treads = new THREE.InstancedMesh(
    treadG,
    new THREE.MeshStandardMaterial({ map: treadTexture(), roughness: 0.4 }),
    per * list.length,
  );
  const risers = new THREE.InstancedMesh(riserG, mat("#7f8994", { rough: 0.4 }), per * list.length);
  for (const m of [treads, risers]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.dynamic = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    ctx.scene.add(m);
  }
  const mtx = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  let shift = 0;
  const place = () => {
    list.forEach((e, k) => {
      const off = e.dir === "up" ? -shift : shift;
      for (let j = 0; j < per; j++) {
        const i = k * per + j;
        const u = (((j * STEP + off) % span) + span) % span;
        const z = Z_TOP + u;
        if (z > Z_BOT) {
          treads.setMatrixAt(i, hidden);
          risers.setMatrixAt(i, hidden);
          continue;
        }
        const y = treadY(z);
        treads.setMatrixAt(i, mtx.makeTranslation(e.x, y - TREAD_T / 2, z));
        const h = Math.max(y - treadY(z + STEP), 0.001);
        risers.setMatrixAt(i, mtx.makeScale(1, h, 1).setPosition(e.x, y - TREAD_T, z + STEP / 2 - 0.016));
      }
    });
    treads.instanceMatrix.needsUpdate = true;
    risers.instanceMatrix.needsUpdate = true;
  };
  place();
  ctx.updaters.push((dt) => {
    shift = (shift + ESC_SPEED * dt) % span;
    place();
  });
}

/** The escalator she's riding (if any) and its push, written into `out`. */
export function escalatorVel(list: Escalator[], x: number, y: number, z: number, out: THREE.Vector3) {
  if (z < Z_TOP || z > Z_BOT) return false;
  for (const e of list) {
    if (Math.abs(x - e.x) > ESC_W / 2) continue;
    if (Math.abs(y - stepY(z)) > 0.35) continue;
    out.set(0, 0, e.dir === "up" ? -ESC_SPEED : ESC_SPEED);
    return true;
  }
  return false;
}

// --- Baggage carousel --------------------------------------------------------------------------

/** Point and heading on the carousel's loop at distance s (counter-clockwise from above). */
function loopPoint(s: number, rc: number) {
  const { L } = CAROUSEL;
  const per = 2 * L + 2 * Math.PI * rc;
  s = ((s % per) + per) % per;
  if (s < L) return { x: L / 2 - s, z: rc, yaw: -Math.PI / 2 };
  s -= L;
  if (s < Math.PI * rc) {
    const th = Math.PI / 2 + s / rc;
    return { x: -L / 2 + rc * Math.cos(th), z: rc * Math.sin(th), yaw: Math.atan2(-Math.sin(th), Math.cos(th)) };
  }
  s -= Math.PI * rc;
  if (s < L) return { x: -L / 2 + s, z: -rc, yaw: Math.PI / 2 };
  s -= L;
  const th = -Math.PI / 2 + s / rc;
  return { x: L / 2 + rc * Math.cos(th), z: rc * Math.sin(th), yaw: Math.atan2(-Math.sin(th), Math.cos(th)) };
}

/** Velocity of the carousel's belt at a point, or false off the belt. */
export function carouselVel(x: number, y: number, z: number, out: THREE.Vector3) {
  const C = CAROUSEL;
  if (y < C.top - 0.2 || y > C.top + 0.4) return false;
  const dx = x - C.x;
  const dz = z - C.z;
  const cx = Math.max(-C.L / 2, Math.min(C.L / 2, dx));
  const rx = dx - cx;
  const r = Math.hypot(rx, dz);
  if (r < C.ri - 0.05 || r > C.ro + 0.05 || r < 1e-4) return false;
  out.set((-dz / r) * C.speed, 0, (rx / r) * C.speed);
  return true;
}

/** True if (x, z) is over the carousel (belt or hood). */
export function onCarousel(x: number, z: number) {
  const C = CAROUSEL;
  const dx = x - C.x;
  const cx = Math.max(-C.L / 2, Math.min(C.L / 2, dx));
  return Math.hypot(dx - cx, z - C.z) < C.ro;
}

/**
 * A giant oval baggage carousel: slats and colorful suitcases going round, and now and then a
 * fresh one sliding out of the chute. She can hop on and ride.
 */
export function carousel(ctx: GameCtx, th: AirportTheme) {
  const C = CAROUSEL;
  const g = group(ctx.scene, C.x, 0, C.z);
  subject(ctx, "carousel", new THREE.Vector3(C.x, 0.6, C.z), C.L / 2 + C.ro * 0.5);
  const steel = mat("#b9c3cc", { rough: 0.3 });
  const dark = mat("#3a4048", { rough: 0.7 });
  const stadium = (r: number, h: number, y: number, m: THREE.Material) => {
    part(g, geo.box(C.L, h, r * 2), m, 0, y, 0);
    for (const s of [-1, 1]) part(g, geo.cyl(r, r, h, 28), m, (s * C.L) / 2, y, 0);
  };
  stadium(C.ro + 0.08, C.top - 0.04, (C.top - 0.04) / 2, steel);
  stadium(C.ro - 0.02, 0.03, C.top - 0.03, dark);
  stadium(C.ri, C.hood, C.hood / 2, mat("#d9e1e8", { rough: 0.3 }));
  stadium(C.ri + 0.06, 0.06, C.hood, mat(th.colors.accent, { rough: 0.4 }));
  ctx.physics.box(C.x, C.top / 2, C.z, C.L / 2, C.top / 2, C.ro);
  ctx.physics.box(C.x, C.hood / 2, C.z, C.L / 2, C.hood / 2, C.ri);
  for (const s of [-1, 1]) {
    ctx.physics.cylinder(C.x + (s * C.L) / 2, C.top / 2, C.z, C.top / 2, C.ro);
    ctx.physics.cylinder(C.x + (s * C.L) / 2, C.hood / 2, C.z, C.hood / 2, C.ri);
  }
  // A sign above: a big "1" with a suitcase, on two wires.
  const signM = glows(
    new THREE.MeshStandardMaterial({
      map: textTexture("🧳 1", { bg: th.colors.signBg, fg: th.colors.signFg, w: 384, h: 128 }),
      emissive: "#ffffff",
      emissiveIntensity: 0.15,
      roughness: 0.5,
    }),
    0.6,
  );
  signM.emissiveMap = signM.map;
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.8), signM);
    p.position.set(C.x, 4.0, C.z + s * 0.03);
    p.rotation.y = s > 0 ? 0 : Math.PI;
    ctx.scene.add(p);
  }
  part(ctx.scene, geo.box(2.5, 0.9, 0.04), mat(th.colors.signBg), C.x, 4.0, C.z);
  for (const s of [-1, 1]) part(ctx.scene, geo.cyl(0.03, 0.03, 4, 6), mat(th.colors.frame), C.x + s * 1.1, 6.4, C.z);

  // Moving parts: slats and suitcases, one instanced mesh each, updated every frame.
  const rc = (C.ri + C.ro) / 2;
  const per = 2 * C.L + 2 * Math.PI * rc;
  const nSlats = Math.round(per / 0.42);
  const slats = new THREE.InstancedMesh(
    geo.box(0.36, 0.05, C.ro - C.ri - 0.06),
    mat("#59616b", { rough: 0.4 }),
    nSlats,
  );
  const bagGeo = geo.rbox(0.62, 0.36, 0.44, 0.08);
  const bagCols = ["#ff6b6b", "#ffd166", "#4ecdc4", "#7aa6ff", "#ff9fd2", "#a0e57c", "#c79bff", "#ff9f5a"];
  const bags: { s: number; off: number; yaw: number; sc: number }[] = [];
  for (let i = 0; i < 12; i++)
    bags.push({
      s: (i / 12) * per + Math.random() * 0.8,
      off: (Math.random() - 0.5) * 0.4,
      yaw: (Math.random() - 0.5) * 0.6,
      sc: 0.8 + Math.random() * 0.5,
    });
  const bagMesh = new THREE.InstancedMesh(bagGeo, mat("#ffffff", { rough: 0.45 }), bags.length);
  bags.forEach((_, i) => bagMesh.setColorAt(i, new THREE.Color(bagCols[i % bagCols.length])));
  for (const m of [slats, bagMesh]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.dynamic = true;
    m.castShadow = true;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.position.set(C.x, 0, C.z);
    ctx.scene.add(m);
  }
  let shift = 0;
  ctx.updaters.push((dt) => {
    shift += C.speed * dt;
    for (let i = 0; i < nSlats; i++) {
      const p = loopPoint((i / nSlats) * per + shift, rc);
      slats.setMatrixAt(i, m4(p.x, C.top, p.z, p.yaw + Math.PI / 2));
    }
    slats.instanceMatrix.needsUpdate = true;
    bags.forEach((b, i) => {
      const p = loopPoint(b.s + shift, rc + b.off);
      bagMesh.setMatrixAt(i, m4(p.x, C.top + 0.18 * b.sc + 0.02, p.z, p.yaw + b.yaw, b.sc));
    });
    bagMesh.instanceMatrix.needsUpdate = true;
  });
}
