import * as THREE from "three";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx, Rect } from "../../context";
import { shopkeeper } from "../../people";
import { cityById } from "../index";
import { heldModel, type CarriedKind, type HeldItem, type ItemKind } from "../../items";
import type { AirportTheme } from "./themes";
import { localBox, signPlane } from "./kit";

/**
 * A walk-through metal detector arch with an X-ray monitor beside it, at (x, y, z) turned `ry`
 * (unturned, she walks through along z). When she walks through it goes beep-boop and the monitor
 * shows her as a chunky cartoon skeleton that walks along with her, holding whatever she carries.
 */
export function xrayArch(ctx: GameCtx, x: number, y: number, z: number, ry: number) {
  const o = new THREE.Vector3(x, y, z);
  const g = group(ctx.scene, x, y, z, ry);
  const archM = mat("#d9e1e8", { rough: 0.35 });
  const lightM = new THREE.MeshStandardMaterial({
    color: "#2a5a3a",
    emissive: "#5dff8a",
    emissiveIntensity: 0.2,
    roughness: 0.4,
  });
  glows(lightM, 0.6);
  for (const s of [-1, 1]) {
    part(g, geo.rbox(0.26, 2.3, 0.6, 0.06), archM, s * 0.68, 1.15, 0);
    localBox(ctx, o, ry, s * 0.68, 1.15, 0, 0.13, 1.15, 0.3);
  }
  part(g, geo.rbox(1.62, 0.3, 0.62, 0.08), archM, 0, 2.4, 0);
  part(g, geo.sphere(0.1, 12, 8), lightM, 0, 2.58, -0.1).userData.dynamic = true;
  part(g, geo.box(1.2, 0.02, 0.02), mat("#8e9cab"), 0, 2.24, -0.31, { shadow: false });

  // The monitor: a dark blue screen on a stand beside the arch, facing her as she comes.
  const mx = -2.0;
  const SW = 1.5;
  const SH = 1.25;
  const sy = 1.75;
  part(g, geo.cyl(0.06, 0.08, sy, 10), mat("#5d6470"), mx, sy / 2, 0);
  part(g, geo.rbox(SW + 0.2, SH + 0.2, 0.18, 0.06), mat("#3a4350"), mx, sy + 0.2, 0);
  part(g, geo.cyl(0.35, 0.4, 0.06, 16), mat("#5d6470"), mx, 0.03, 0);
  localBox(ctx, o, ry, mx, sy / 2, 0, 0.15, sy / 2, 0.15);
  const scr = group(g, mx, sy + 0.2, -0.095, Math.PI);
  scr.userData.dynamic = true;
  const screenM = new THREE.MeshStandardMaterial({
    color: "#0b2350",
    emissive: "#103a7a",
    emissiveIntensity: 0.35,
    roughness: 0.6,
  });
  glows(screenM, 0.6);
  scr.add(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), screenM));
  const scan = new THREE.Mesh(
    new THREE.PlaneGeometry(SW, 0.03),
    new THREE.MeshBasicMaterial({ color: "#5fe6ff", transparent: true, opacity: 0.5 }),
  );
  scan.position.z = 0.005;
  scr.add(scan);

  // The skeleton: glowing bones, about 1 m tall on the screen.
  const bone = new THREE.MeshBasicMaterial({ color: "#d8fbff" });
  const hole = new THREE.MeshBasicMaterial({ color: "#0b2350" });
  const sk = group(scr, 0, -SH / 2 + 0.08, 0.02);
  sk.visible = false;
  const S = 0.92;
  const body = group(sk, 0, 0.5 * S, 0);
  const B = (
    gr: THREE.Object3D,
    gm: THREE.BufferGeometry,
    px: number,
    py: number,
    op: Parameters<typeof part>[6] = {},
    m: THREE.Material = bone,
  ) => {
    const mesh = part(gr, gm, m, px * S, py * S, 0, { ...op, shadow: false });
    mesh.receiveShadow = false;
    return mesh;
  };
  for (let i = 0; i < 5; i++) B(body, geo.box(0.05, 0.035, 0.03), 0, 0.03 + i * 0.055);
  for (let i = 0; i < 4; i++) B(body, geo.torus(0.1 - i * 0.012, 0.012, Math.PI), 0, 0.11 + i * 0.045, { sy: 0.55 });
  B(body, geo.box(0.22, 0.02, 0.02), 0, 0.27);
  B(body, geo.sphere(0.075, 12, 8), 0, -0.02, { sx: 1.5, sy: 0.6, sz: 0.3 });
  // Skull with big eye holes, a nose hole and a toothy grin; two little pigtail buns.
  const head = group(body, 0, 0.42 * S, 0);
  B(head, geo.sphere(0.13, 16, 12), 0, 0, { sz: 0.25 });
  for (const s of [-1, 1]) {
    B(head, geo.sphere(0.035, 10, 8), s * 0.048, 0.015, { sz: 0.2 }, hole);
    B(head, geo.torus(0.035, 0.01), s * 0.135, 0.08, {});
  }
  B(head, geo.cone(0.016, 0.03, 3), 0, -0.035, { rz: Math.PI, sz: 0.2 }, hole);
  const jaw = group(head, 0, -0.085 * S, 0);
  B(jaw, geo.box(0.12, 0.05, 0.02), 0, 0);
  for (let i = 0; i < 4; i++) B(jaw, geo.box(0.012, 0.03, 0.022), -0.036 + i * 0.024, 0.008, {}, hole);
  const limb = (px: number, py: number, len: number) => {
    const pivot = group(body, px * S, py * S, 0);
    B(pivot, geo.box(0.03, len, 0.02), 0, -len / 2);
    for (const e of [0, -len]) B(pivot, geo.sphere(0.022, 8, 6), 0, e, { sz: 0.4 });
    return pivot;
  };
  const armL = limb(-0.13, 0.27, 0.26);
  const armR = limb(0.13, 0.27, 0.26);
  const legL = limb(-0.05, -0.04, 0.3);
  const legR = limb(0.05, -0.04, 0.3);
  for (const leg of [legL, legR]) B(leg, geo.box(0.06, 0.02, 0.02), 0.012, -0.31);
  // Whatever she carries shows up in the skeleton's hand, drawn as a bright X-ray silhouette.
  const heldSlot = group(armR, 0, -0.3 * S, 0.03);
  const ghost = new THREE.MeshBasicMaterial({ color: "#ffe27a" });
  const ghosts = new Map<CarriedKind, THREE.Object3D>();
  let heldKind: ItemKind = "none";
  const showHeld = (item: HeldItem) => {
    heldKind = item.kind;
    for (const m of ghosts.values()) m.visible = false;
    if (item.kind === "none") return;
    let m = ghosts.get(item.kind);
    if (!m) {
      m = heldModel(item)!;
      m.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.material = ghost;
          c.castShadow = c.receiveShadow = false;
        }
      });
      ghosts.set(item.kind, m);
      heldSlot.add(m);
    }
    m.visible = true;
  };

  const cr = Math.cos(ry);
  const sr = Math.sin(ry);
  let inside = false;
  let show = 0;
  let phase = 0;
  let pop = 0;
  const fxAt = new THREE.Vector3(x - cr * 2.0, y + sy + 0.2, z + sr * 2.0);
  ctx.updaters.push((dt, t) => {
    const p = ctx.playerPos;
    const v = ctx.playerVel;
    const dx = p.x - x;
    const dz = p.z - z;
    const lx = cr * dx - sr * dz;
    const lz = sr * dx + cr * dz;
    const now = Math.abs(lx) < 0.7 && Math.abs(lz) < 1.1 && p.y - y < 0.6 && p.y - y > -0.4;
    if (now && !inside) {
      // Beep-boop!
      ctx.sfx.tone(988, 0.12, { type: "square", vol: 0.06 });
      ctx.sfx.tone(659, 0.16, { type: "square", vol: 0.06, delay: 0.14 });
      ctx.sfx.tone(1318, 0.2, { type: "triangle", vol: 0.05, delay: 0.32 });
      // Carrying something: an extra "ooh, what's that?" double beep.
      if (ctx.held().kind !== "none") {
        ctx.sfx.tone(1568, 0.08, { type: "square", vol: 0.05, delay: 0.55 });
        ctx.sfx.tone(1568, 0.08, { type: "square", vol: 0.05, delay: 0.68 });
      }
      pop = 1;
      for (let i = 0; i < 12; i++) {
        ctx.fx.sparkle.spawn(
          fxAt,
          new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3),
          { life: 0.7, size: 0.06, drag: 2, color: "#5fe6ff" },
        );
      }
    }
    inside = now;
    show += ((now ? 1 : 0) - show) * (1 - Math.exp(-dt * 10));
    pop = Math.max(0, pop - dt * 3);
    sk.visible = show > 0.05;
    lightM.emissive.set(now ? "#ff6a5d" : "#5dff8a");
    lightM.emissiveIntensity = now ? 1.2 + Math.sin(t * 20) * 0.6 : 0.4;
    screenM.emissiveIntensity = 0.35 + show * 0.5 + pop * 0.6;
    scan.position.y = Math.sin(t * 1.7) * (SH / 2 - 0.05);
    if (!sk.visible) return;
    if (ctx.held().kind !== heldKind) showHeld(ctx.held());
    const speed = Math.hypot(v.x, v.z);
    phase += speed * dt * 3.6;
    const sw = Math.sin(phase) * Math.min(1, speed / 1.5) * 0.6;
    sk.position.x = -THREE.MathUtils.clamp(lx, -0.6, 0.6) * (SW / 1.4);
    sk.scale.setScalar(show * (1 + pop * 0.15));
    legL.rotation.x = sw;
    legR.rotation.x = -sw;
    armL.rotation.z = -0.15 - Math.abs(sw) * 0.2;
    armR.rotation.z = 0.15 + Math.abs(sw) * 0.2;
    armL.rotation.x = -sw * 0.8;
    armR.rotation.x = sw * 0.8;
    body.position.y = 0.5 * S + Math.abs(Math.cos(phase)) * 0.02 * Math.min(1, speed);
    // Standing still in the arch: the skeleton does a happy wiggle and its teeth chatter.
    const still = speed < 0.3 ? 1 : 0;
    body.rotation.z = still * Math.sin(t * 6) * 0.12;
    head.rotation.z = still * Math.sin(t * 6 + 1) * 0.15;
    jaw.position.y = -0.085 * S - Math.abs(Math.sin(t * 14)) * 0.02 * (still + 0.3);
  });
}

/**
 * The bag X-ray beside the arch: a belt along x through a tunnel with flaps, and trays with bags
 * and toys gliding through it.
 */
export function bagTunnel(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number) {
  const L = 6;
  const H = 0.75;
  part(ctx.scene, geo.box(L, H, 0.9), mat("#c3ccd5", { rough: 0.35 }), x, y + H / 2, z);
  part(ctx.scene, geo.box(L, 0.04, 0.7), mat("#3a4048", { rough: 0.7 }), x, y + H + 0.02, z, { shadow: false });
  part(ctx.scene, geo.rbox(1.8, 1.25, 1.3, 0.1), mat(th.colors.accent2, { rough: 0.4 }), x, y + H + 0.55, z);
  for (const s of [-1, 1]) {
    part(ctx.scene, geo.box(0.04, 0.5, 0.66), mat("#2b2d33", { rough: 0.9 }), x + s * 0.92, y + H + 0.3, z, {
      shadow: false,
    });
    // A little light on each end.
    part(
      ctx.scene,
      geo.sphere(0.06, 8, 6),
      glows(mat("#ffd166", { emissive: "#ffb020", emissiveIntensity: 0.8 }), 2),
      x + s * 0.7,
      y + H + 1.22,
      z,
      { shadow: false },
    );
  }
  ctx.physics.box(x, y + 0.6, z, L / 2, 0.6, 0.5);
  // Trays riding the belt: grey tubs with a bag, a toy or a teddy in them.
  const N = 4;
  const tray = new THREE.InstancedMesh(geo.rbox(0.6, 0.12, 0.45, 0.04), mat("#7b8794", { rough: 0.6 }), N);
  const load = new THREE.InstancedMesh(geo.rbox(0.36, 0.22, 0.28, 0.06), mat("#ffffff", { rough: 0.5 }), N);
  ["#ff6b6b", "#4ecdc4", "#ffd166", "#c79bff"].forEach((c, i) => load.setColorAt(i, new THREE.Color(c)));
  for (const m of [tray, load]) {
    m.userData.dynamic = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ctx.scene.add(m);
  }
  let s0 = 0;
  ctx.updaters.push((dt) => {
    s0 += dt * 0.6;
    for (let i = 0; i < N; i++) {
      const u = (s0 + i * (L / N)) % L;
      const tx = x - L / 2 + 0.3 + u * ((L - 0.6) / L);
      tray.setMatrixAt(i, m4(tx, y + H + 0.1, z));
      load.setMatrixAt(i, m4(tx, y + H + 0.26, z, i * 0.7));
    }
    tray.instanceMatrix.needsUpdate = true;
    load.instanceMatrix.needsUpdate = true;
  });
}

/** A passport booth with an officer inside who waves, facing +z before `ry`. */
export function passportBooth(ctx: GameCtx, th: AirportTheme, x: number, y: number, z: number, ry: number) {
  const g = group(ctx.scene, x, y, z, ry);
  const o = new THREE.Vector3(x, y, z);
  const body = mat("#5f7590", { rough: 0.5 });
  part(g, geo.rbox(1.6, 1.15, 1.3, 0.08), body, 0, 0.58, 0.3);
  // Side panes leave the service window open in front of the officer.
  for (const side of [-1, 1])
    part(g, geo.box(0.35, 0.7, 0.05), mat("#cdeaf2", { rough: 0.15 }), side * 0.625, 1.5, 0.92, { shadow: false });
  part(g, geo.rbox(1.75, 0.12, 1.9, 0.04), mat("#3a4350"), 0, 2.4, 0.1);
  for (const s of [-1, 1]) part(g, geo.box(0.08, 2.4, 0.08), mat("#3a4350"), s * 0.8, 1.2, -0.75);
  part(
    g,
    geo.rbox(0.9, 0.3, 0.08, 0.03),
    glows(mat("#9be3b4", { emissive: "#9be3b4", emissiveIntensity: 0.6 }), 1.5),
    0,
    2.7,
    0.9,
  );
  signPlane(ctx, "🛂", x + Math.sin(ry) * 0.95, y + 2.7, z + Math.cos(ry) * 0.95, 0.5, 0.25, "#9be3b4", "#2f3a4a", ry);
  localBox(ctx, o, ry, 0, 0.6, 0.3, 0.8, 0.6, 0.65);
  localBox(ctx, o, ry, 0, 1.2, -0.5, 0.8, 1.2, 0.3);
  return shopkeeper(ctx, x - Math.sin(ry) * 0.66, y, z - Math.cos(ry) * 0.66, ry, {
    skin: th.staff.skin[0],
    hair: th.staff.hair[0],
    shirt: th.staff.uniform,
    hat: "cap",
    hatColor: th.staff.cap,
  });
}

/**
 * Passport control in the arrivals corridor: when she has flown in, the officer stamps her passport
 * with the city's stamp as she walks through `zone`. Coming up the escalator from the baggage hall
 * doesn't count.
 */
export function passportControl(
  ctx: GameCtx,
  th: AirportTheme,
  booth: { x: number; z: number; ry: number },
  zone: Rect,
  y: number,
) {
  const officer = passportBooth(ctx, th, booth.x, y, booth.z, booth.ry);
  if (!ctx.landed) return;
  const { id } = cityById(th.city).stamp;
  ctx.updaters.push(() => {
    if (ctx.progress.hasStamp(id)) return;
    const p = ctx.playerPos;
    if (Math.abs(p.y - y) > 1.2) return;
    if (p.x < zone.x0 || p.x > zone.x1 || p.z < zone.z0 || p.z > zone.z1) return;
    if (ctx.progress.stamp(id)) officer.wave();
  });
}
