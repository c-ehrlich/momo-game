import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { geo, glows, mat, part, group, damp } from "../../../engine/kit";
import { wrapAngle } from "../../../engine/camera";
import type { GameCtx } from "../../context";
import { BOAT_Z, DECK_TOP, PIER, PLAT, TRACK_Z, WATER_Y, bakeModel } from "./layout";
import { t } from "../../../i18n";

const BLUE = "#2f6fd6";
const YELLOW = "#ffd23f";

/** Tuk-tuk model facing +z. Wheels are returned separately so they can spin. */
function tukTukModel(parent: THREE.Object3D) {
  const g = group(parent);
  const blue = mat(BLUE, { rough: 0.4 });
  const yellow = mat(YELLOW, { rough: 0.45 });
  const dark = mat("#2b2a30", { rough: 0.6 });
  const chrome = mat("#d8dde3");
  part(g, geo.box(1.3, 0.14, 2.5), dark, 0, 0.38, -0.1);
  part(g, geo.rbox(1.0, 0.85, 0.95, 0.2), blue, 0, 0.85, 0.75);
  part(g, geo.rbox(0.7, 0.5, 0.5, 0.15), blue, 0, 0.62, 1.2);
  part(
    g,
    geo.box(0.9, 0.55, 0.05),
    glows(mat("#a9c9df", { rough: 0.15, emissive: "#ffe6b0", emissiveIntensity: 0.02 }), 0.5),
    0,
    1.45,
    1.05,
    { rx: -0.25 },
  );
  part(g, geo.rbox(1.38, 0.55, 1.45, 0.12), blue, 0, 0.7, -0.55);
  part(g, geo.box(1.4, 0.08, 1.47), yellow, 0, 1.0, -0.55);
  part(g, geo.rbox(1.15, 0.16, 0.6, 0.06), mat("#c9302c"), 0, 1.02, -0.55);
  part(g, geo.rbox(1.15, 0.6, 0.12, 0.05), mat("#c9302c"), 0, 1.3, -0.9);
  for (const [x, z] of [
    [0.62, 0.35],
    [-0.62, 0.35],
    [0.65, -1.2],
    [-0.65, -1.2],
  ])
    part(g, geo.cyl(0.03, 0.03, 1.15, 6), chrome, x, 1.55, z);
  part(g, geo.rbox(1.5, 0.12, 2.35, 0.05), yellow, 0, 2.15, -0.35);
  part(g, geo.box(1.52, 0.18, 0.06), mat("#ff8a3c"), 0, 2.03, 0.82);
  part(g, geo.box(0.7, 0.04, 0.04), chrome, 0, 1.3, 0.6);
  for (const s of [-1, 1]) {
    part(
      g,
      geo.sphere(0.08, 10, 8),
      glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 0.4 }), 2.5),
      s * 0.25,
      0.75,
      1.45,
      { sz: 0.5, shadow: false },
    );
    part(
      g,
      geo.box(0.12, 0.1, 0.04),
      glows(mat("#e8423c", { emissive: "#ff3020", emissiveIntensity: 0.3 }), 1.5),
      s * 0.55,
      0.7,
      -1.3,
      { shadow: false },
    );
  }
  const wheels: THREE.Group[] = [];
  for (const [x, z] of [
    [0, 1.15],
    [0.66, -0.85],
    [-0.66, -0.85],
  ]) {
    // Wheels stay part of the baked body: a plain tire spinning looks the same as one standing still.
    const w = group(g, x, 0.27, z);
    part(w, geo.cyl(0.27, 0.27, 0.16, 14), dark, 0, 0, 0, { rz: Math.PI / 2 });
    part(w, geo.cyl(0.12, 0.12, 0.17, 10), chrome, 0, 0, 0, { rz: Math.PI / 2 });
    wheels.push(w);
  }
  return { g, wheels };
}

/** A parked tuk-tuk she can climb into and sit on the back seat. */
export function parkedTukTuk(ctx: GameCtx, x: number, z: number, rot: number) {
  const { g } = tukTukModel(ctx.scene);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  ctx.physics.box(
    x,
    0.6,
    z,
    0.72 * Math.abs(Math.cos(rot)) + 1.3 * Math.abs(Math.sin(rot)),
    0.6,
    1.3 * Math.abs(Math.cos(rot)) + 0.72 * Math.abs(Math.sin(rot)),
  );
  ctx.physics.box(
    x,
    2.15,
    z,
    0.75 * Math.abs(Math.cos(rot)) + 1.2 * Math.abs(Math.sin(rot)),
    0.08,
    1.2 * Math.abs(Math.cos(rot)) + 0.75 * Math.abs(Math.sin(rot)),
  );
  ctx.blocked.push({ x0: x - 1.6, x1: x + 1.6, z0: z - 1.6, z1: z + 1.6 });
  const back = new THREE.Vector3(-Math.sin(rot), 0, -Math.cos(rot));
  const seat = new THREE.Vector3(x, 1.08, z).addScaledVector(back, 0.45);
  const side = new THREE.Vector3(Math.cos(rot), 0, -Math.sin(rot));
  const at = new THREE.Vector3(x, 0, z).addScaledVector(back, 0.5).addScaledVector(side, 1.25);
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.3,
    icon: "🛺",
    label: t("act.ride"),
    enabled: () => !ctx.isSeated?.(),
    act: () => {
      ctx.sitPlayer?.(seat, rot);
      ctx.sfx.horn();
    },
  });
}

/** Loop the tuk-tuks drive: east in the north lane, west in the south lane (Thailand drives on the left). */
const LANE_N = -2.3;
const LANE_S = 3.2;
const TURN_X = 27;
const TR = (LANE_S - LANE_N) / 2;
const TC = (LANE_S + LANE_N) / 2;
const STRAIGHT = TURN_X * 2;
const LOOP = STRAIGHT * 2 + Math.PI * TR * 2;

function pathAt(s: number, out: THREE.Vector3) {
  s = ((s % LOOP) + LOOP) % LOOP;
  if (s < STRAIGHT) {
    out.set(-TURN_X + s, 0, LANE_N);
    return Math.PI / 2;
  }
  s -= STRAIGHT;
  if (s < Math.PI * TR) {
    const a = s / TR;
    out.set(TURN_X + TR * Math.sin(a), 0, TC - TR * Math.cos(a));
    return Math.atan2(Math.cos(a), Math.sin(a));
  }
  s -= Math.PI * TR;
  if (s < STRAIGHT) {
    out.set(TURN_X - s, 0, LANE_S);
    return -Math.PI / 2;
  }
  s -= STRAIGHT;
  const a = s / TR;
  out.set(-TURN_X - TR * Math.sin(a), 0, TC + TR * Math.cos(a));
  return Math.atan2(-Math.cos(a), -Math.sin(a));
}

/** Blue-and-yellow tuk-tuks putting around the road. They wait (and honk) if she's in the way. */
export function tukTuks(ctx: GameCtx, n: number) {
  const VMAX = 5.2;
  const cars = Array.from({ length: n }, (_, i) => {
    const { g, wheels } = tukTukModel(ctx.scene);
    bakeModel(g);
    const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.7, 0.75, 1.35).setTranslation(0, 0.85, -0.1), body);
    return { g, wheels, body, s: (i / n) * LOOP, v: VMAX, hornCd: 0, yaw: 0, pos: new THREE.Vector3() };
  });
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  let pulse = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    let nearest: (typeof cars)[number] | null = null;
    let nd = Infinity;
    for (const c of cars) {
      const yaw = pathAt(c.s, c.pos);
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      const dx = p.x - c.pos.x;
      const dz = p.z - c.pos.z;
      const along = dx * fx + dz * fz;
      const lat = Math.abs(dx * fz - dz * fx);
      const blocked = along > 0 && along < 4.2 && lat < 1.4 && p.y < 2;
      // Keep a gap to the tuk-tuk in front.
      let gap = Infinity;
      for (const o of cars) if (o !== c) gap = Math.min(gap, (((o.s - c.s) % LOOP) + LOOP) % LOOP);
      const want = blocked || gap < 6 ? 0 : VMAX;
      c.v = damp(c.v, want, want < c.v ? 6 : 1.5, dt);
      c.s += c.v * dt;
      c.hornCd -= dt;
      if (blocked && c.hornCd <= 0) {
        ctx.sfx.horn();
        c.hornCd = 3.5;
      }
      c.yaw = pathAt(c.s, c.pos);
      c.g.position.copy(c.pos);
      c.g.position.y = Math.abs(Math.sin(c.s * 3)) * 0.015 * (c.v / VMAX);
      c.g.rotation.y = c.yaw;
      c.g.rotation.z = Math.sin(c.s * 1.7) * 0.01;
      for (const w of c.wheels) w.rotation.x += (c.v * dt) / 0.27;
      q.setFromAxisAngle(Y, c.yaw);
      c.body.setNextKinematicTranslation({ x: c.pos.x, y: 0, z: c.pos.z });
      c.body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
      const d = Math.hypot(dx, dz);
      if (d < nd) {
        nd = d;
        nearest = c;
      }
    }
    pulse -= dt;
    if (nearest && pulse <= 0) {
      const moving = nearest.v > 0.5;
      pulse = moving ? 0.095 : 0.15;
      ctx.sfx.engine(Math.max(0, 1 - nd / 26) * (moving ? 1 : 0.55), moving ? 1.1 : 0.9);
    }
  });
}

/** The Skytrain: three light cars that glide in overhead, stop at the station and leave. */
export function skytrain(ctx: GameCtx) {
  const CAR = 9;
  const GAP = 0.4;
  const HALF = (CAR * 3 + GAP * 2) / 2;
  const FAR = 260;
  const stopX = (PLAT.x0 + PLAT.x1) / 2;
  const train = group(ctx.scene);
  const body = mat("#f2f4f5", { rough: 0.4 });
  const blue = mat("#1f5fbf");
  const green = mat("#2bb673", { rough: 0.4 });
  const win = glows(mat("#2f3c4a", { rough: 0.2, emissive: "#ffe9b8", emissiveIntensity: 0.05 }), 1.8);
  const dark = mat("#3a3d44");
  for (let i = 0; i < 3; i++) {
    const cx = (i - 1) * (CAR + GAP);
    const c = group(train, cx, 0, 0);
    part(c, geo.rbox(CAR, 2.6, 2.8, 0.3), body, 0, 1.5 + 0.6, 0);
    part(c, geo.box(CAR + 0.02, 0.22, 2.82), blue, 0, 1.15, 0);
    part(c, geo.box(CAR + 0.02, 0.12, 2.82), green, 0, 1.38, 0);
    part(c, geo.box(CAR - 1.0, 0.8, 2.84), win, 0, 2.5, 0);
    for (const dx of [-2.6, 2.6]) part(c, geo.box(1.3, 2.0, 2.86), mat("#dfe3e6", { rough: 0.4 }), dx, 1.95, 0);
    for (const dx of [-3, 3]) part(c, geo.box(2.2, 0.5, 2.2), dark, dx, 0.55, 0);
    part(c, geo.box(CAR - 0.8, 0.2, 2.2), mat("#8e98a3"), 0, 3.45, 0);
    if (i !== 1) {
      const s = i === 2 ? 1 : -1;
      const fx = s * (CAR / 2 + 0.05);
      part(c, geo.box(0.1, 1.1, 2.3), win, fx, 2.45, 0);
      part(c, geo.box(0.12, 0.34, 2.84), blue, fx, 1.15, 0);
      for (const z of [0.85, -0.85])
        part(
          c,
          geo.sphere(0.12, 10, 8),
          glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1.2 }), 2),
          fx + s * 0.03,
          1.5,
          z,
          { sx: 0.4, shadow: false },
        );
    }
  }
  bakeModel(train);
  train.visible = false;
  const Z = TRACK_Z;
  const Y = DECK_TOP + 0.05;
  let state: "away" | "arrive" | "stopped" | "depart" = "away";
  let timer = 6;
  let dir = 1;
  let x = -FAR;
  let v = 0;
  let thumpT = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    switch (state) {
      case "away":
        timer -= dt;
        if (timer <= 0) {
          state = "arrive";
          x = -dir * FAR;
          v = 14;
          train.visible = true;
        }
        break;
      case "arrive": {
        const dist = (stopX - x) * dir;
        v = Math.min(14, Math.sqrt(Math.max(0, 2 * 1.6 * dist)));
        x += dir * Math.min(v * dt, Math.max(0, dist));
        if (dist < 0.03) {
          x = stopX;
          v = 0;
          state = "stopped";
          timer = 9;
          if (Math.hypot(p.x - x, p.z - Z) < 35) ctx.sfx.chime();
        }
        break;
      }
      case "stopped":
        timer -= dt;
        if (timer <= 0) state = "depart";
        break;
      case "depart":
        v = Math.min(14, v + 1.3 * dt);
        x += dir * v * dt;
        if (x * dir > FAR) {
          state = "away";
          timer = 20;
          dir = -dir;
          train.visible = false;
        }
        break;
    }
    train.position.set(x, Y, Z);
    if (train.visible && v > 1) {
      const d = Math.max(0, Math.abs(p.x - x) - HALF) + Math.abs(p.z - Z) + Math.abs(p.y - Y) * 0.5;
      thumpT -= dt;
      if (thumpT <= 0 && d < 60) {
        thumpT = 18 / v;
        ctx.sfx.noise(0.5, { vol: 0.08 * (1 - d / 60), freq: 300, filter: "lowpass", attack: 0.15 });
      }
    }
  });
}

/**
 * A long-tail canal boat that putters up and down the canal, stops at the pier, and waits if she's
 * standing in its way in the water. Returns its position (the monitor lizard ducks when it passes).
 */
export function canalBoat(ctx: GameCtx) {
  const g = group(ctx.scene);
  const shape = new THREE.Shape();
  shape.moveTo(-0.75, -3.4);
  shape.lineTo(0.75, -3.4);
  shape.quadraticCurveTo(0.9, 1.2, 0, 3.6);
  shape.quadraticCurveTo(-0.9, 1.2, -0.75, -3.4);
  const hullGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.55, bevelEnabled: false });
  hullGeo.rotateX(Math.PI / 2);
  hullGeo.translate(0, 0.55, 0);
  part(g, hullGeo, mat("#8a5a36", { rough: 0.7 }), 0, -0.2, 0);
  part(g, geo.box(1.52, 0.12, 6.4), mat("#2fa86a"), 0, 0.3, -0.2);
  part(g, geo.box(1.3, 0.06, 5.6), mat("#b98552"), 0, 0.12, -0.3);
  for (let i = 0; i < 4; i++) part(g, geo.box(1.25, 0.08, 0.3), mat("#c98a55"), 0, 0.4, -2.2 + i * 1.3);
  for (const [x, z] of [
    [0.62, 1.3],
    [-0.62, 1.3],
    [0.62, -2.4],
    [-0.62, -2.4],
  ])
    part(g, geo.cyl(0.03, 0.03, 1.4, 6), mat("#d8dde3"), x, 1.0, z);
  part(g, geo.rbox(1.6, 0.1, 4.2, 0.04), mat(BLUE), 0, 1.72, -0.55);
  part(g, geo.box(1.62, 0.16, 4.22), mat("#ffffff"), 0, 1.62, -0.55);
  // Engine on a long shaft at the stern, garlands on the bow.
  part(g, geo.rbox(0.5, 0.4, 0.6, 0.08), mat("#c9302c"), 0, 0.75, -3.6);
  part(g, geo.cyl(0.04, 0.04, 3.2, 6), mat("#8e98a3"), 0, 0.15, -5.0, { rx: 1.35 });
  for (let i = 0; i < 5; i++)
    part(
      g,
      geo.sphere(0.07, 8, 6),
      mat(["#ff3d9a", "#ffd23f", "#ffffff", "#ff8a3c", "#3fbf6a"][i]),
      (i - 2) * 0.06,
      0.62 - Math.abs(i - 2) * 0.04,
      3.35 - Math.abs(i - 2) * 0.05,
    );
  bakeModel(g);
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  ctx.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(0.8, 0.5, 3.4).setTranslation(0, 0.2, 0), body);

  const pos = new THREE.Vector3(-40, WATER_Y, BOAT_Z);
  let dir = 1;
  let yaw = Math.PI / 2;
  let v = 0;
  let wait = 0;
  let stopped = false;
  let pulse = 0;
  const q = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0);
  const pierX = (PIER.x0 + PIER.x1) / 2;
  ctx.updaters.push((dt, t) => {
    const p = ctx.playerPos;
    const turning = Math.abs(wrapAngle(dir * (Math.PI / 2) - yaw)) > 0.05;
    let want = 3.2;
    if (wait > 0) {
      wait -= dt;
      want = 0;
    } else if (!stopped && Math.abs(pos.x - pierX) < 0.4 && !turning) {
      stopped = true;
      wait = 4;
    }
    if (Math.abs(pos.x - pierX) > 3) stopped = false;
    if (Math.abs(pos.x - pierX) < 6 && !stopped) want = Math.min(want, 1 + Math.abs(pos.x - pierX) * 0.4);
    // Wait for her if she's wading in front of the boat.
    const ahead = (p.x - pos.x) * dir;
    if (p.y < -0.15 && Math.abs(p.z - pos.z) < 1.6 && ahead > 0 && ahead < 5.5) want = 0;
    if (Math.abs(pos.x) > 46 && pos.x * dir > 0) dir = -dir;
    if (turning) want = 0.6;
    v = damp(v, want, 1.5, dt);
    yaw += wrapAngle(dir * (Math.PI / 2) - yaw) * (1 - Math.exp(-dt * 0.8));
    pos.x += Math.sin(yaw) * v * dt;
    g.position.set(pos.x, WATER_Y + Math.sin(t * 1.6) * 0.03, pos.z);
    g.rotation.set(Math.sin(t * 1.1) * 0.015, yaw, Math.sin(t * 1.3) * 0.02);
    q.setFromAxisAngle(Y, yaw);
    body.setNextKinematicTranslation({ x: pos.x, y: WATER_Y, z: pos.z });
    body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    pulse -= dt;
    const d = Math.hypot(p.x - pos.x, p.z - pos.z);
    if (pulse <= 0 && d < 32) {
      pulse = v > 0.3 ? 0.11 : 0.18;
      ctx.sfx.engine((1 - d / 32) * (v > 0.3 ? 0.9 : 0.5), 0.7);
    }
    // A little wake.
    if (v > 1 && Math.random() < dt * 8 && d < 40) {
      const bx = pos.x - Math.sin(yaw) * 3.5;
      ctx.fx.dust.spawn(
        new THREE.Vector3(bx, WATER_Y + 0.05, pos.z + (Math.random() - 0.5)),
        new THREE.Vector3(0, 0.6, (Math.random() - 0.5) * 0.8),
        {
          life: 0.6,
          size: 0.06,
          grav: 3,
          color: "#eaf6f2",
        },
      );
    }
  });
  return pos;
}
