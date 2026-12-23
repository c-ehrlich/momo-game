import * as THREE from "three";
import { geo, mat, part, group, m4, textTexture } from "../engine/kit";
import { hazardStripes, worldUVBox } from "../engine/textures";
import type { GameCtx } from "./context";
import { bench } from "./props";
import { subjectOn } from "./snaps";
import { Boarding } from "./boarding";
import type { AirportId } from "./worlds";

const VMAX = 13;
const BRAKE = 1.5;
const ACCEL = 1.2;
const FAR = 300;
const CAR = 10;
const GAP = 0.4;
const TRAIN_HALF = CAR + GAP / 2;
/** Where the doors are along the train (both cars, both sides). */
const DOORS = [-1, 1].flatMap((s) => [-3, 0, 3].map((dx) => s * (CAR / 2 + GAP / 2) + dx));
/** When she waits on the platform, the next train starts this far out instead of beyond the horizon. */
const CALL = 90;

/** What a level can ask of its train (the family coming for the festival). */
export interface RailwayPort {
  /** Bring one in now, and keep it standing at the platform with its doors open while `on`. */
  call(on: boolean): void;
  readonly stopped: boolean;
  /** In front of each door, on the platform. */
  readonly doors: readonly THREE.Vector3[];
}

/**
 * A local line running across the island: track on an embankment, a level crossing (踏切) with
 * flashing lights, bells and barriers, a small station, and a two-car train that stops there every
 * so often. Getting on it takes her to `airport`; while she waits on the platform the next one
 * comes soon, and it keeps its doors open while she stands at one.
 */
export function railway(
  ctx: GameCtx,
  o: {
    z: number;
    crossX: number;
    landHalf: number;
    platform: { x0: number; x1: number };
    airport: AirportId;
    /** The train doesn't take her yet (`Boarding`'s `locked`), and what to show when she tries. */
    locked?: () => boolean;
    onLocked?: (door: THREE.Vector3) => void;
  },
): RailwayPort {
  const { z, crossX } = o;
  const stopX = (o.platform.x0 + o.platform.x1) / 2;

  // --- Track bed ---
  part(ctx.scene, geo.rbox(FAR * 2, 0.3, 3.0, 0.05), mat("#a29b91"), 0, 0.15, z, { shadow: false });
  // Viaduct piers out over the water.
  for (let x = -FAR; x <= FAR; x += 14) {
    if (Math.abs(x) < o.landHalf + 4) continue;
    part(ctx.scene, geo.cyl(0.45, 0.55, 3, 10), mat("#cfc9be"), x, -1.3, z);
  }
  ctx.inst.define("sleeper", geo.box(0.24, 0.1, 2.1), mat("#8b7b6a"), false);
  for (let x = -140; x <= 140; x += 0.62) ctx.inst.add("sleeper", m4(x, 0.33, z, 0));
  for (const s of [-0.54, 0.54])
    part(ctx.scene, geo.rbox(FAR * 2, 0.09, 0.08, 0.01), mat("#9a9da3", { rough: 0.35 }), 0, 0.42, z + s);
  ctx.physics.box(0, 0.15, z, o.landHalf, 0.15, 1.5);
  ctx.blocked.push({ x0: -o.landHalf - 2, x1: o.landHalf + 2, z0: z - 2.2, z1: z + 2.2 });
  // Crossing deck between the rails.
  part(ctx.scene, geo.rbox(6.2, 0.06, 3.0, 0.02), mat("#5d6068"), crossX, 0.39, z, { shadow: false });

  // --- Fences, open at the crossing and the platform ---
  const fence = (x0: number, x1: number, fz: number) => {
    if (x1 - x0 < 0.3) return;
    const L = x1 - x0;
    part(ctx.scene, geo.rbox(L, 0.05, 0.05, 0.01), mat("#7fae8e"), (x0 + x1) / 2, 1.1, fz);
    part(ctx.scene, geo.rbox(L, 0.05, 0.05, 0.01), mat("#7fae8e"), (x0 + x1) / 2, 0.6, fz);
    for (let x = x0; x <= x1 + 0.01; x += 2) ctx.inst.add("fencePost", m4(x, 0.62, fz, 0));
    ctx.physics.box((x0 + x1) / 2, 0.75, fz, L / 2, 0.75, 0.08);
  };
  ctx.inst.define("fencePost", geo.cyl(0.04, 0.04, 1.25, 6), mat("#6c9b7c"));
  const south = z + 1.75;
  const north = z - 1.75;
  fence(-o.landHalf, crossX - 3.3, south);
  fence(crossX + 3.3, o.platform.x0 - 0.3, south);
  fence(o.platform.x1, o.landHalf, south);
  fence(-o.landHalf, crossX - 3.3, north);
  fence(crossX + 3.3, o.landHalf, north);

  // --- Platform and station ---
  const px0 = o.platform.x0;
  const px1 = o.platform.x1;
  const pz = z + 1.45 + 1.2;
  const PH = 0.9;
  part(ctx.scene, geo.rbox(px1 - px0, PH, 2.4, 0.04), mat("#d3cec4"), (px0 + px1) / 2, PH / 2, pz);
  part(ctx.scene, geo.rbox(px1 - px0, 0.02, 0.3, 0.01), mat("#f2c94c"), (px0 + px1) / 2, PH + 0.01, pz - 0.65, {
    shadow: false,
  });
  part(ctx.scene, geo.rbox(px1 - px0, 0.02, 0.08, 0.01), mat("#ffffff"), (px0 + px1) / 2, PH + 0.01, pz - 1.1, {
    shadow: false,
  });
  ctx.physics.box((px0 + px1) / 2, PH / 2, pz, (px1 - px0) / 2, PH / 2, 1.2);
  ctx.blocked.push({ x0: px0 - 3, x1: px1 + 0.3, z0: pz - 1.3, z1: pz + 1.3 });
  // Steps up from the west end.
  for (let k = 0; k < 4; k++) {
    const top = (k + 1) * (PH / 5);
    const sx = px0 - (4 - k - 0.5) * 0.35;
    part(ctx.scene, geo.rbox(0.36, top, 2.0, 0.03), mat("#c9c3b8"), sx, top / 2, pz);
    ctx.physics.box(sx, top / 2, pz, 0.18, top / 2, 1.0);
  }
  // Canopy on two posts.
  const cx = px0 + (px1 - px0) * 0.62;
  for (const dx of [-2.4, 2.4])
    part(ctx.scene, geo.cyl(0.07, 0.07, 2.6, 8), mat("#7b8590"), cx + dx, PH + 1.3, pz + 0.6);
  part(ctx.scene, geo.rbox(6.5, 0.12, 2.0, 0.04), mat("#3f8f8a"), cx, PH + 2.65, pz + 0.2);
  for (const dx of [-2.4, 2.4]) ctx.physics.cylinder(cx + dx, PH + 1.3, pz + 0.6, 1.3, 0.08);
  bench(ctx, cx, pz + 0.75, Math.PI, PH);
  // Station name board (駅名標).
  const bx = px0 + 2.4;
  for (const dx of [-0.8, 0.8])
    part(ctx.scene, geo.cyl(0.04, 0.04, 1.8, 6), mat("#7b8590"), bx + dx, PH + 0.9, pz + 0.5);
  part(ctx.scene, geo.rbox(2.0, 0.75, 0.08, 0.03), mat("#ffffff"), bx, PH + 1.55, pz + 0.5);
  const nameTex = textTexture("こなん", { bg: "#ffffff", fg: "#2f3a45", w: 512, h: 192 });
  for (const [side, ry] of [
    [-0.045, Math.PI],
    [0.045, 0],
  ] as const) {
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.6),
      new THREE.MeshStandardMaterial({ map: nameTex, roughness: 0.7 }),
    );
    sign.position.set(bx, PH + 1.58, pz + 0.5 + side);
    sign.rotation.y = ry;
    ctx.scene.add(sign);
  }
  part(ctx.scene, geo.rbox(2.04, 0.08, 0.1, 0.02), mat("#3f8f8a"), bx, PH + 1.22, pz + 0.5);
  ctx.physics.box(bx, PH + 0.9, pz + 0.5, 1.0, 0.9, 0.08);

  // --- Level crossing ---
  const stripes = new THREE.MeshStandardMaterial({ map: hazardStripes(), roughness: 0.6 });
  const lightMats = [0, 1].map(
    () =>
      new THREE.MeshStandardMaterial({ color: "#5a1d1d", emissive: "#ff2a2a", emissiveIntensity: 0, roughness: 0.4 }),
  );
  const arms: { pivot: THREE.Group; collider: ReturnType<GameCtx["physics"]["box"]> }[] = [];
  const crossing = (sx: number, sz: number, facing: number) => {
    const g = group(ctx.scene, sx, 0, sz, facing);
    part(g, geo.cyl(0.08, 0.08, 3.2, 10), stripes, 0, 1.6, 0);
    // Crossbuck sign.
    for (const r of [0.6, -0.6]) part(g, geo.rbox(1.1, 0.16, 0.04, 0.02), stripes, 0, 3.05, 0.1, { rz: r });
    // Two red lights on a black plate.
    part(g, geo.rbox(1.0, 0.36, 0.06, 0.05), mat("#26232a"), 0, 2.45, 0.1);
    for (const [i, lx] of [-0.3, 0.3].entries()) {
      part(g, geo.sphere(0.13, 14, 10), lightMats[i], lx, 2.45, 0.18, { sz: 0.5, shadow: false });
      part(g, geo.rbox(0.34, 0.06, 0.16, 0.02), mat("#26232a"), lx, 2.64, 0.2);
    }
    // Barrier arm across the road.
    const box = part(g, geo.rbox(0.3, 0.6, 0.3, 0.05), mat("#e8e2d6"), 0.35, 0.9, 0);
    void box;
    const pivot = group(g, 0.5, 1.05, 0.2);
    pivot.userData.dynamic = true;
    part(pivot, worldUVBox(6.1, 0.1, 0.08, 0.5), stripes, 3.05, 0, 0);
    pivot.rotation.z = Math.PI / 2;
    const dirX = Math.cos(facing);
    const collider = ctx.physics.box(sx + dirX * 3.3, 1.0, sz, 3.0, 1.0, 0.12);
    collider.setEnabled(false);
    arms.push({ pivot, collider });
    ctx.physics.cylinder(sx, 1.6, sz, 1.6, 0.12);
  };
  crossing(crossX - 3.35, south + 0.25, 0);
  crossing(crossX + 3.35, north - 0.25, Math.PI);

  // --- Train ---
  const train = new THREE.Group();
  train.userData.dynamic = true;
  train.visible = false;
  ctx.scene.add(train);
  buildCar(train, CAR / 2 + GAP / 2, true);
  buildCar(train, -(CAR / 2 + GAP / 2), false);
  const headlight = train.getObjectByName("headlight");
  for (const s of [1, -1]) subjectOn(ctx, "train", train, 3.2, new THREE.Vector3(s * (CAR / 2 + GAP / 2), 1.8, 0));

  /** `RailwayPort.call`: someone is waiting for this one. */
  let called = false;
  // She just got off: the train is still at the platform.
  let state: "away" | "arrive" | "stopped" | "depart" = ctx.arriving ? "stopped" : "away";
  let timer = ctx.arriving ? 5 : 8;
  let dir = 1;
  let x = ctx.arriving ? stopX : -FAR;
  let v = 0;
  train.visible = ctx.arriving;
  const doorY = 0.9;
  const doorZ = z + 1.75;
  const spots = DOORS.filter((d) => stopX + d > o.platform.x0 + 0.4 && stopX + d < o.platform.x1 - 0.4).map(
    (d) => new THREE.Vector3(stopX + d, doorY, doorZ),
  );
  const ride = new Boarding(ctx, {
    trip: { to: o.airport, by: "train" },
    doors: () => spots,
    inward: Math.PI,
    open: () => state === "stopped",
    platform: { x0: o.platform.x0 - 1.6, x1: o.platform.x1, z0: z + 1.45, z1: z + 3.85, minY: 0.5 },
    onBoard: () => (timer = Math.min(timer, 1.2)),
    locked: o.locked,
    onLocked: o.onLocked,
  });
  let bellT = 0;
  let bellAlt = false;
  let thumpT = 0;
  const pp = ctx.playerPos;

  ctx.updaters.push((dt, t) => {
    switch (state) {
      case "away":
        timer -= dt;
        if ((ride.waiting() || called) && timer > 1.5) timer = 1.5;
        if (timer <= 0) {
          state = "arrive";
          x = ride.waiting() || called ? stopX - dir * CALL : -dir * FAR;
          v = VMAX;
          train.visible = true;
          train.rotation.y = dir > 0 ? 0 : Math.PI;
        }
        break;
      case "arrive": {
        const dist = (stopX - x) * dir;
        v = Math.min(VMAX, Math.sqrt(Math.max(0, 2 * BRAKE * dist)));
        x += dir * Math.min(v * dt, Math.max(0, dist));
        if (dist < 0.03) {
          x = stopX;
          v = 0;
          state = "stopped";
          timer = 9;
          if (Math.hypot(pp.x - x, pp.z - z) < 30) ctx.sfx.chime();
        }
        break;
      }
      case "stopped":
        timer -= dt;
        if (ride.holding() || called) timer = Math.max(timer, 2);
        if (timer <= 0) state = "depart";
        break;
      case "depart":
        v = Math.min(VMAX, v + ACCEL * dt);
        x += dir * v * dt;
        // Out of sight is far enough when the next one is called.
        if (x * dir > (called ? CALL : FAR)) {
          state = "away";
          timer = 22;
          dir = -dir;
          train.visible = false;
        }
        break;
    }
    train.position.set(x, 0, z);
    if (headlight) (headlight as THREE.Mesh).visible = state !== "stopped";

    // Crossing: active while any part of the train is close.
    const near = train.visible ? Math.max(0, Math.abs(crossX - x) - TRAIN_HALF) : Infinity;
    const active = near < 45;
    const dPlayer = Math.hypot(pp.x - crossX, pp.z - z);
    if (active) {
      bellT -= dt;
      if (bellT <= 0) {
        bellT = 0.42;
        bellAlt = !bellAlt;
        const vol = Math.max(0, 1 - dPlayer / 45);
        if (vol > 0) ctx.sfx.crossingBell(bellAlt, vol);
      }
    }
    const blink = Math.floor(t * 2.4) % 2;
    lightMats[0].emissiveIntensity = active && blink === 0 ? 2.2 : 0;
    lightMats[1].emissiveIntensity = active && blink === 1 ? 2.2 : 0;
    for (const a of arms) {
      const target = active ? 0 : Math.PI / 2;
      a.pivot.rotation.z += (target - a.pivot.rotation.z) * (1 - Math.exp(-dt * 2.2));
      a.collider.setEnabled(a.pivot.rotation.z < 0.5);
    }

    // Rumble of the wheels: "gatan goton".
    if (train.visible && v > 1) {
      const dTrain = Math.max(0, Math.abs(pp.x - x) - TRAIN_HALF) + Math.abs(pp.z - z);
      thumpT -= dt;
      if (thumpT <= 0 && dTrain < 70) {
        thumpT = 16 / v;
        ctx.sfx.trainThump(Math.max(0, 1 - dTrain / 70));
      }
    }

    // Never let the train run into her: nudge her off the track.
    if (train.visible && !ride.aboard && Math.abs(pp.z - z) < 1.6 && Math.abs(pp.x - x) < TRAIN_HALF + 3) {
      ctx.movePlayer?.(pp.x, pp.y + 0.05, pp.z > z ? z + 1.85 : z - 1.85);
    }
  });

  return {
    call: (on) => (called = on),
    get stopped() {
      return state === "stopped";
    },
    doors: spots,
  };
}

function buildCar(parent: THREE.Object3D, cx: number, lead: boolean) {
  const g = group(parent, cx, 0, 0);
  const body = mat("#f3f0e8", { rough: 0.45 });
  const stripe = mat("#2f74c9", { rough: 0.45 });
  const glass = mat("#2f3c4a", { rough: 0.2 });
  part(g, geo.rbox(CAR, 2.5, 2.8, 0.28), body, 0, 0.62 + 1.25, 0);
  part(g, geo.rbox(CAR + 0.02, 0.22, 2.82, 0.05), stripe, 0, 1.25, 0);
  part(g, geo.rbox(CAR - 0.8, 0.75, 2.84, 0.1), glass, 0, 2.2, 0);
  for (const dx of [-3, 0, 3]) {
    part(g, geo.rbox(1.1, 1.85, 2.86, 0.05), mat("#e4e0d6", { rough: 0.45 }), dx, 1.6, 0);
    part(g, geo.rbox(0.8, 0.7, 2.88, 0.05), glass, dx, 2.15, 0);
  }
  part(g, geo.rbox(CAR - 0.6, 0.25, 2.3, 0.08), mat("#9aa1a9"), 0, 3.18, 0);
  for (const dx of [-3.4, 3.4]) part(g, geo.rbox(2.2, 0.45, 2.3, 0.08), mat("#3a3d44"), dx, 0.6, 0);
  if (lead) {
    // Cab front: big window, lights, and a pantograph on the roof.
    const fx = CAR / 2 + 0.01;
    part(g, geo.rbox(0.06, 1.0, 2.2, 0.05), glass, fx, 2.25, 0);
    part(g, geo.rbox(0.08, 0.3, 2.82, 0.05), stripe, fx, 1.25, 0);
    const hl = part(
      g,
      geo.sphere(0.12, 10, 8),
      mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1.5 }),
      fx + 0.02,
      1.0,
      0.9,
      { sx: 0.4 },
    );
    hl.name = "headlight";
    part(
      g,
      geo.sphere(0.12, 10, 8),
      mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1.5 }),
      fx + 0.02,
      1.0,
      -0.9,
      { sx: 0.4 },
    );
    part(g, geo.rbox(1.2, 0.05, 0.05, 0.01), mat("#3a3d44"), 0, 3.75, 0);
    for (const r of [0.7, -0.7]) part(g, geo.rbox(0.05, 0.75, 0.05, 0.01), mat("#3a3d44"), r * 0.3, 3.5, 0, { rz: r });
  } else {
    part(g, geo.rbox(0.06, 1.0, 2.2, 0.05), glass, -CAR / 2 - 0.01, 2.25, 0);
  }
}
