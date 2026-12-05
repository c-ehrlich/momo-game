import * as THREE from "three";
import { geo, glows, mat, part, group, m4, bakeStatic } from "../../../engine/kit";
import type { GameCtx } from "../../context";

export type Livery = { fin: string; stripe: string; engine: string };

/** Planes at the gates and on the runway: generic liveries, no real airlines. */
export const LIVERIES: Livery[] = [
  { fin: "#ff6f91", stripe: "#ff6f91", engine: "#ffffff" },
  { fin: "#2f7de1", stripe: "#2f7de1", engine: "#c3ccd5" },
  { fin: "#ffb020", stripe: "#ff8a3c", engine: "#ffffff" },
  { fin: "#29b38a", stripe: "#29b38a", engine: "#c3ccd5" },
];

/**
 * Merge a moving model's parts per material, in its own space, so it costs a few draw calls
 * instead of dozens. Use after it is fully built and before it starts moving.
 */
export function bakeLocal<T extends THREE.Object3D>(obj: T): T {
  const parent = obj.parent;
  const p = obj.position.clone();
  const q = obj.quaternion.clone();
  const sc = obj.scale.clone();
  obj.removeFromParent();
  obj.position.set(0, 0, 0);
  obj.quaternion.identity();
  obj.scale.set(1, 1, 1);
  bakeStatic(obj);
  obj.position.copy(p);
  obj.quaternion.copy(q);
  obj.scale.copy(sc);
  parent?.add(obj);
  return obj;
}

const geoms = new Map<string, THREE.BufferGeometry>();
/** Trapezoid surface (wing, stabilizer, fin) extruded `t` thick. Root chord along z at u = 0. */
function surface(
  key: string,
  root: number,
  tip: number,
  span: number,
  sweep: number,
  t: number,
  vertical: boolean,
  side = 1,
) {
  const k = `${key}|${side}`;
  let g = geoms.get(k);
  if (g) return g;
  const s = new THREE.Shape();
  s.moveTo(0, root / 2);
  s.lineTo(side * span, tip / 2 - sweep);
  s.lineTo(side * span, -tip / 2 - sweep);
  s.lineTo(0, -root / 2);
  s.closePath();
  g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false });
  if (vertical) {
    // (u, v, d) → (d, u, v): span goes up, chord along z, thickness across x.
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getZ(i) - t / 2, p.getX(i), p.getY(i));
  } else {
    // (u, v, d) → (u, -d, v): span along x, chord along z, thickness down.
    g.rotateX(Math.PI / 2);
    g.translate(0, t / 2, 0);
  }
  g.computeVertexNormals();
  geoms.set(k, g);
  return g;
}

/**
 * A chubby airliner about 15 m long (diorama scale), nose toward +z, wheels at y = 0.
 * `glowWindows` lights the cabin windows at night.
 */
export function airliner(parent: THREE.Object3D, liv: Livery, glowWindows = true) {
  const root = new THREE.Group();
  parent.add(root);
  const g = group(root, 0, 0, 0);
  g.scale.setScalar(0.85);
  const white = mat("#f7f9fb", { rough: 0.35 });
  const fin = mat(liv.fin, { rough: 0.4 });
  const stripe = mat(liv.stripe, { rough: 0.4 });
  const dark = mat("#2b3440", { rough: 0.3 });
  const Y = 2.4;
  part(g, geo.cyl(1.25, 1.25, 10, 20), white, 0, Y, 0.5, { rx: Math.PI / 2 });
  part(g, geo.sphere(1.25, 20, 14), white, 0, Y, 5.5, { sz: 1.9 });
  part(g, geo.cyl(0.32, 1.25, 5.5, 20), white, 0, Y + 0.35, -7.25, { rx: -Math.PI / 2 - 0.06 });
  // Cockpit windows and a stripe along the body.
  part(g, geo.box(1.5, 0.28, 0.9), dark, 0, Y + 0.55, 6.6, { rx: -0.45, shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.box(0.05, 0.16, 11), stripe, s * 1.235, Y - 0.25, -0.2, { shadow: false });
    part(
      g,
      geo.box(0.05, 0.2, 9.5),
      glowWindows ? glows(mat("#3b5577", { rough: 0.2, emissive: "#ffe6a8", emissiveIntensity: 0.08 }), 1.6) : dark,
      s * 1.23,
      Y + 0.35,
      -0.3,
      {
        shadow: false,
      },
    );
    part(g, geo.box(0.05, 1.0, 0.55), mat("#d8dde3", { rough: 0.35 }), s * 1.235, Y, 4.2, { shadow: false });
  }
  // Wings with a little dihedral, engines below.
  for (const s of [-1, 1]) {
    part(g, surface("wing", 4.2, 1.2, 7.6, 2.8, 0.32, false, s), white, s * 0.6, Y - 0.75, 1.0, { rz: s * 0.07 });
    part(g, geo.cyl(0.62, 0.55, 2.3, 16), mat(liv.engine, { rough: 0.35 }), s * 3.3, Y - 1.35, 1.9, {
      rx: Math.PI / 2,
    });
    part(g, geo.cyl(0.5, 0.5, 0.05, 16), dark, s * 3.3, Y - 1.35, 3.06, { rx: Math.PI / 2, shadow: false });
    part(g, geo.box(0.18, 0.6, 1.4), white, s * 3.3, Y - 0.85, 1.8);
    part(g, surface("stab", 2.2, 0.9, 3.4, 1.4, 0.2, false, s), white, s * 0.25, Y + 0.6, -8.4);
    // Wingtip navigation lights: red on the left, green on the right.
    part(
      g,
      geo.sphere(0.12, 8, 6),
      glows(
        mat(s < 0 ? "#ff5a5a" : "#5aff8a", { emissive: s < 0 ? "#ff3a3a" : "#3aff7a", emissiveIntensity: 0.6 }),
        2.5,
      ),
      s * 8.2,
      Y - 0.2,
      -1.6,
      { shadow: false },
    );
  }
  // Tail fin with a white circle on each side.
  part(g, surface("fin", 3.6, 1.5, 5.0, 2.4, 0.24, true), fin, 0, Y + 0.9, -8.0);
  for (const s of [-1, 1])
    part(g, geo.cyl(0.75, 0.75, 0.04, 20), white, s * 0.14, Y + 3.4, -9.5, { rz: Math.PI / 2, shadow: false });
  // Landing gear.
  const gearM = mat("#4a5260", { rough: 0.5 });
  const tire = mat("#2b2d33", { rough: 0.8 });
  part(g, geo.cyl(0.08, 0.08, 1.2, 8), gearM, 0, 0.75, 5.0);
  part(g, geo.cyl(0.3, 0.3, 0.25, 14), tire, 0, 0.3, 5.0, { rz: Math.PI / 2 });
  for (const s of [-1, 1]) {
    part(g, geo.cyl(0.1, 0.1, 1.3, 8), gearM, s * 1.7, 0.8, 0.2);
    for (const dz of [-0.35, 0.35])
      part(g, geo.cyl(0.34, 0.34, 0.4, 14), tire, s * 1.7, 0.34, 0.2 + dz, { rz: Math.PI / 2 });
  }
  return root;
}

/** Static colliders for a parked plane at (x, z) facing +z: body and engines (she walks under the wings). */
function planeColliders(ctx: GameCtx, x: number, z: number) {
  const S = 0.85;
  ctx.physics.box(x, 2.4 * S, z + 0.5 * S, 1.25 * S, 1.25 * S, 7.5 * S);
  for (const s of [-1, 1]) ctx.physics.cylinder(x + s * 3.3 * S, 1.05 * S, z + 1.9 * S, 0.62 * S, 0.62 * S);
  for (const dx of [0, -1.7 * S, 1.7 * S])
    ctx.physics.cylinder(x + dx, 0.4, z + (dx === 0 ? 5 * S : 0.2 * S), 0.4, 0.35);
}

/** Jet bridge from the terminal wall (z = wallZ) out to a plane's front door. */
function jetBridge(ctx: GameCtx, x: number, wallZ: number, doorZ: number) {
  const L = wallZ - doorZ;
  const shell = mat("#b7c2cd", { rough: 0.45 });
  const zc = (wallZ + doorZ) / 2;
  part(ctx.scene, geo.rbox(1.7, 2.2, L, 0.1), shell, x, 3.1, zc);
  part(
    ctx.scene,
    geo.box(0.04, 0.5, L - 0.6),
    glows(mat("#9fd2ee", { rough: 0.2, emissive: "#fff2d0", emissiveIntensity: 0.05 }), 1.2),
    x + 0.86,
    3.4,
    zc,
    { shadow: false },
  );
  part(ctx.scene, geo.rbox(2.2, 2.6, 1.4, 0.12), shell, x + 0.3, 3.1, doorZ + 0.5);
  part(ctx.scene, geo.cyl(1.2, 1.2, 2.6, 16), shell, x, 3.1, wallZ - 0.9);
  // The leg on wheels.
  part(ctx.scene, geo.box(0.25, 2.0, 0.25), mat("#5d6470"), x, 1.0, doorZ + 1.6);
  part(ctx.scene, geo.box(1.4, 0.3, 0.6), mat("#5d6470"), x, 0.3, doorZ + 1.6);
  for (const s of [-1, 1])
    part(ctx.scene, geo.cyl(0.25, 0.25, 0.2, 12), mat("#2b2d33"), x + s * 0.55, 0.25, doorZ + 1.6, { rz: Math.PI / 2 });
  ctx.physics.box(x, 0.6, doorZ + 1.6, 0.7, 0.6, 0.3);
  ctx.physics.cylinder(x, 1.3, wallZ - 0.9, 1.3, 1.2);
}

/** Baggage tug pulling two carts of suitcases. */
function baggageTrain(ctx: GameCtx, x: number, z: number, ry: number) {
  const g = group(ctx.scene, x, 0, z, ry);
  part(g, geo.rbox(1.2, 0.8, 1.8, 0.12), mat("#ffd166"), 0, 0.6, 0);
  part(g, geo.rbox(1.0, 0.7, 0.8, 0.08), mat("#cdeaf2", { rough: 0.2 }), 0, 1.3, -0.2);
  const tire = mat("#2b2d33", { rough: 0.8 });
  for (const sx of [-0.55, 0.55])
    for (const sz of [-0.6, 0.6]) part(g, geo.cyl(0.25, 0.25, 0.2, 12), tire, sx, 0.25, sz, { rz: Math.PI / 2 });
  const cols = ["#ff6b6b", "#7aa6ff", "#a0e57c", "#ff9fd2", "#c79bff", "#ffd166"];
  for (let c = 0; c < 2; c++) {
    const cz = -2.2 - c * 2.1;
    part(g, geo.box(1.3, 0.12, 1.8), mat("#8e9cab"), 0, 0.45, cz);
    for (const sx of [-0.55, 0.55])
      for (const sz of [-0.7, 0.7])
        part(g, geo.cyl(0.18, 0.18, 0.15, 10), tire, sx, 0.18, cz + sz, { rz: Math.PI / 2 });
    for (let i = 0; i < 4; i++)
      part(
        g,
        geo.rbox(0.55, 0.4, 0.75, 0.06),
        mat(cols[(i + c * 2) % cols.length], { rough: 0.45 }),
        i % 2 ? 0.3 : -0.3,
        0.72 + (i > 1 ? 0.42 : 0),
        cz + (i % 2 ? 0.35 : -0.35),
      );
  }
  const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
  ctx.physics.box(
    x - fwd.x * 2,
    0.7,
    z - fwd.z * 2,
    Math.abs(fwd.z) * 0.7 + Math.abs(fwd.x) * 3.5,
    0.7,
    Math.abs(fwd.x) * 0.7 + Math.abs(fwd.z) * 3.5,
  );
}

/** The control tower: a tall shaft and a glowing glass cab with a blinking light on top. */
function controlTower(ctx: GameCtx, x: number, z: number) {
  const H = 21;
  const white = mat("#eef2f5", { rough: 0.4 });
  part(ctx.scene, geo.cyl(2.2, 2.6, 2.4, 20), white, x, 1.2, z);
  part(ctx.scene, geo.cyl(1.0, 1.3, H, 16), white, x, H / 2, z);
  for (let y = 4; y < H - 2; y += 3)
    part(ctx.scene, geo.cyl(1.05 + (1 - y / H) * 0.25, 1.05 + (1 - y / H) * 0.25, 0.12, 16), mat("#9fb0c0"), x, y, z, {
      shadow: false,
    });
  part(ctx.scene, geo.cyl(2.6, 1.6, 1.2, 8), white, x, H + 0.6, z);
  part(
    ctx.scene,
    geo.cyl(2.9, 2.6, 2.4, 8),
    glows(mat("#4fb3c9", { rough: 0.15, emissive: "#9ff0ff", emissiveIntensity: 0.15 }), 2.2),
    x,
    H + 2.4,
    z,
  );
  part(ctx.scene, geo.cyl(3.2, 3.0, 0.5, 8), mat("#3a4350"), x, H + 3.85, z);
  part(ctx.scene, geo.cyl(0.06, 0.06, 3, 6), mat("#5d6470"), x, H + 5.6, z);
  const beacon = new THREE.MeshStandardMaterial({
    color: "#ff4040",
    emissive: "#ff2020",
    emissiveIntensity: 1,
    roughness: 0.4,
  });
  part(ctx.scene, geo.sphere(0.2, 10, 8), beacon, x, H + 7.2, z, { shadow: false }).userData.dynamic = true;
  ctx.updaters.push((_dt, t) => (beacon.emissiveIntensity = Math.sin(t * 3) > 0.6 ? 3 : 0.2));
  ctx.physics.cylinder(x, 1.2, z, 1.2, 2.6);
  ctx.physics.cylinder(x, H / 2, z, H / 2, 1.3);
}

/** Runway along x at `rz` with markings and edge lights, and a low fence on the apron side. */
function runway(ctx: GameCtx, rz: number, halfW: number, x0: number, x1: number, fenceZ: number) {
  const L = x1 - x0;
  const cx = (x0 + x1) / 2;
  part(ctx.scene, geo.box(L, 0.02, halfW * 2), mat("#5d626b", { rough: 0.95 }), cx, 0.01, rz, { shadow: false });
  ctx.inst.define("rwDash", geo.box(2.4, 0.01, 0.22), mat("#f2efe6"), false);
  ctx.inst.define(
    "rwLight",
    geo.sphere(0.12, 8, 6),
    glows(mat("#fff4d0", { emissive: "#fff0c0", emissiveIntensity: 0.5 }), 3),
    false,
  );
  for (let x = x0 + 6; x < x1 - 6; x += 5) ctx.inst.add("rwDash", m4(x, 0.025, rz));
  for (const end of [x0 + 2, x1 - 2])
    for (let k = -3; k <= 3; k++)
      if (k !== 0) ctx.inst.add("rwDash", m4(end, 0.025, rz + k * (halfW / 4), Math.PI / 2, 0.8, 1, 1));
  for (let x = x0 + 1; x <= x1 - 1; x += 4)
    for (const s of [-1, 1]) ctx.inst.add("rwLight", m4(x, 0.1, rz + s * (halfW + 0.3)));
  // Low fence: posts and rails you can see over; the collider is taller so she stays on the apron.
  ctx.inst.define("fencePost", geo.box(0.08, 1.3, 0.08), mat("#9aa3ad"));
  for (let x = x0; x <= x1; x += 2.5) ctx.inst.add("fencePost", m4(x, 0.65, fenceZ));
  for (const y of [0.5, 1.2]) part(ctx.scene, geo.box(L, 0.05, 0.05), mat("#9aa3ad"), cx, y, fenceZ, { shadow: false });
  ctx.physics.box(cx, 1.5, fenceZ, L / 2, 1.5, 0.1);
}

/**
 * The plane that lands and takes off: it comes in from the east over the sea, touches down, rolls
 * to the west end, turns around, and roars off to the east again, climbing away.
 */
function runwayTraffic(ctx: GameCtx, rz: number) {
  const plane = bakeLocal(airliner(ctx.scene, { fin: "#7a5cff", stripe: "#7a5cff", engine: "#ffffff" }));
  plane.userData.dynamic = true;
  plane.rotation.order = "YXZ";
  type State = "away" | "land" | "roll" | "turn" | "hold" | "takeoff";
  let state: State = "hold";
  let timer = 6;
  let x = -30;
  let y = 0;
  let v = 0;
  let yaw = Math.PI / 2; // facing east, ready to go
  let pitch = 0;
  const TOUCH = 30;
  const vol = () => {
    const p = ctx.playerPos;
    return Math.max(0, 1 - Math.hypot(p.x - x, p.z - rz, y) / 140);
  };
  ctx.updaters.push((dt) => {
    switch (state) {
      case "away":
        timer -= dt;
        if (timer <= 0) {
          state = "land";
          x = 330;
          v = 36;
          yaw = -Math.PI / 2;
          plane.visible = true;
        }
        break;
      case "land": {
        x -= v * dt;
        y = Math.max(0, (x - TOUCH) * 0.095);
        pitch = -0.06;
        if (x < 160 && x + v * dt >= 160) ctx.sfx.jet(vol() * 0.7, 5);
        if (x <= TOUCH) {
          y = 0;
          state = "roll";
        }
        break;
      }
      case "roll":
        pitch *= 1 - dt * 3;
        v = Math.max(0, v - 11 * dt);
        x -= v * dt;
        if (v <= 0.05) {
          state = "turn";
          timer = 5;
        }
        break;
      case "turn":
        timer -= dt;
        yaw = -Math.PI / 2 + Math.PI * THREE.MathUtils.smoothstep(1 - timer / 5, 0, 1);
        if (timer <= 0) {
          yaw = Math.PI / 2;
          state = "hold";
          timer = 3;
        }
        break;
      case "hold":
        timer -= dt;
        if (timer <= 0) {
          state = "takeoff";
          v = 0;
          ctx.sfx.jet(vol(), 7);
        }
        break;
      case "takeoff":
        v = Math.min(48, v + 6.5 * dt);
        x += v * dt;
        if (v > 24) pitch = Math.max(-0.2, pitch - dt * 0.15);
        y += -Math.sin(pitch) * v * dt;
        if (x > 420) {
          state = "away";
          timer = 6;
          plane.visible = false;
          y = 0;
          pitch = 0;
        }
        break;
    }
    plane.position.set(x, y, rz);
    plane.rotation.set(pitch, yaw, 0);
  });
}

/** Everything airside: runway, fence, planes at the gates with jet bridges, apron clutter, tower. */
export function airside(ctx: GameCtx, o: { wallZ: number; runwayZ: number; fenceZ: number; x0: number; x1: number }) {
  runway(ctx, o.runwayZ, 3.6, o.x0, o.x1, o.fenceZ);
  runwayTraffic(ctx, o.runwayZ);
  ctx.inst.define("lead", geo.box(0.16, 0.01, 1), mat("#f2c230"), false);
  ctx.inst.define("cone", geo.cone(0.18, 0.5, 10), mat("#ff8a3c", { rough: 0.5 }));
  const noseZ = o.wallZ - 1.5;
  const S = 0.85;
  const originZ = noseZ - 7.9 * S;
  [-24, -8, 8, 24].forEach((px, i) => {
    const p = airliner(ctx.scene, LIVERIES[i]);
    p.position.set(px, 0, originZ);
    planeColliders(ctx, px, originZ);
    jetBridge(ctx, px - 2.1, o.wallZ, originZ + 4.0 * S);
    // Yellow lead-in line and a stop bar.
    const len = o.wallZ - 0.5 - (o.fenceZ + 0.5);
    ctx.inst.add("lead", m4(px, 0.015, (o.wallZ - 0.5 + o.fenceZ + 0.5) / 2, 0, 1, 1, len));
    ctx.inst.add("lead", m4(px, 0.015, noseZ + 0.3, Math.PI / 2, 1, 1, 3));
    for (const s of [-1, 1]) ctx.inst.add("cone", m4(px + s * 8.2, 0.25, originZ - 1.5 * S));
  });
  baggageTrain(ctx, -2.2, -13, 0.25);
  // Fuel truck.
  const ft = group(ctx.scene, 16, 0, -15, -0.2);
  part(ft, geo.rbox(1.8, 1.5, 1.6, 0.15), mat("#e94b4b"), 0, 1.05, 2.0);
  part(ft, geo.rbox(1.6, 0.6, 1.3, 0.1), mat("#cdeaf2", { rough: 0.2 }), 0, 1.6, 2.2);
  part(ft, geo.cyl(0.85, 0.85, 3.4, 16), mat("#eef2f5", { rough: 0.3 }), 0, 1.25, -0.4, { rx: Math.PI / 2 });
  for (const sz of [2.0, -0.2, -1.4])
    for (const sx of [-0.8, 0.8])
      part(ft, geo.cyl(0.35, 0.35, 0.25, 12), mat("#2b2d33"), sx, 0.35, sz, { rz: Math.PI / 2 });
  ctx.physics.box(16, 1.1, -15, 1.0, 1.1, 2.6, -0.2);
  // Apron light masts.
  for (const mx of [-16, 16]) {
    part(ctx.scene, geo.cyl(0.18, 0.25, 12, 10), mat("#9aa3ad"), mx, 6, -19);
    part(ctx.scene, geo.box(1.6, 0.5, 0.5), mat("#5d6470"), mx, 12.1, -19);
    for (const dx of [-0.5, 0, 0.5])
      part(
        ctx.scene,
        geo.box(0.4, 0.3, 0.1),
        glows(mat("#fff6dc", { emissive: "#fff0c0", emissiveIntensity: 0.4 }), 3),
        mx + dx,
        12.0,
        -18.72,
        { shadow: false },
      );
    ctx.physics.cylinder(mx, 6, -19, 6, 0.25);
  }
  controlTower(ctx, 36, -15);
}
