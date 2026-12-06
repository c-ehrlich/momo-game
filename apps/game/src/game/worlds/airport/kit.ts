import * as THREE from "three";
import { geo, glows, mat, part, textTexture } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import { t, translate, type MsgKey } from "../../../i18n";
import type { AirportTheme } from "./themes";

/** A sign's words: Japanese at Kansai (signs in Japan stay Japanese), the player's language elsewhere. */
export function signText(th: AirportTheme, key: MsgKey) {
  return th.signs ? translate(th.signs, key) : t(key);
}

/** A flat lit sign facing +z (before `ry`). */
export function signPlane(
  ctx: GameCtx,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  bg: string,
  fg: string,
  ry = 0,
) {
  const m = glows(
    new THREE.MeshStandardMaterial({
      map: textTexture(text, { bg, fg, w: 512, h: Math.max(64, Math.round((512 * h) / w)) }),
      emissive: "#ffffff",
      roughness: 0.5,
    }),
    0.7,
  );
  m.emissiveMap = m.map;
  m.emissiveIntensity = 0.25;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  p.position.set(x, y, z);
  p.rotation.y = ry;
  ctx.scene.add(p);
  return p;
}

/** A sign hanging on two wires, readable from both sides (along x, before `ry`). `top` is the ceiling above it. */
export function hangingSign(
  ctx: GameCtx,
  th: AirportTheme,
  text: string,
  x: number,
  y: number,
  z: number,
  top: number,
  w = 3.0,
  ry = 0,
) {
  const { signBg, signFg, frame } = th.colors;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  part(ctx.scene, geo.box(w, 0.7, 0.08), mat(signBg), x, y, z, { ry });
  signPlane(ctx, text, x - s * 0.05, y, z - c * 0.05, w - 0.2, 0.6, signBg, signFg, ry + Math.PI);
  signPlane(ctx, text, x + s * 0.05, y, z + c * 0.05, w - 0.2, 0.6, signBg, signFg, ry);
  for (const k of [-1, 1]) {
    const dx = c * k * (w / 2 - 0.3);
    const dz = -s * k * (w / 2 - 0.3);
    part(ctx.scene, geo.box(0.03, top - y, 0.03), mat(frame), x + dx, (top + y) / 2, z + dz, { shadow: false });
  }
}

/** Static box collider given in a rotated frame (origin `o`, turned `ry` about y): `lx, ly, lz` are local. */
export function localBox(
  ctx: GameCtx,
  o: THREE.Vector3,
  ry: number,
  lx: number,
  ly: number,
  lz: number,
  hx: number,
  hy: number,
  hz: number,
) {
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  return ctx.physics.box(o.x + c * lx + s * lz, o.y + ly, o.z - s * lx + c * lz, hx, hy, hz, ry);
}

/** Wall collider from (x0, z0) to (x1, z1) along one axis, from `y0` up `h`. */
export function wallCollider(
  ctx: GameCtx,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y0: number,
  h: number,
  seeThrough = false,
) {
  const c = ctx.physics.box(
    (x0 + x1) / 2,
    y0 + h / 2,
    (z0 + z1) / 2,
    Math.max(0.1, Math.abs(x1 - x0) / 2),
    h / 2,
    Math.max(0.1, Math.abs(z1 - z0) / 2),
  );
  if (seeThrough) ctx.physics.seeThrough(c);
  return c;
}

/**
 * A counter to buy something at: the first time it hands her `gift` (if any), after that just a
 * happy thank-you, with sparkles in the gift's (or `color`'s) color either way.
 */
export function counter(
  ctx: GameCtx,
  at: THREE.Vector3,
  icon: string,
  gift: GiftInfo | undefined,
  fxAt: THREE.Vector3,
  color = "#ffd166",
  onBuy?: () => void,
) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: 1.3,
    icon,
    label: t("act.buy"),
    enabled: () => true,
    act: () => {
      if (!gift || !ctx.progress.giveGift(gift)) {
        ctx.sfx.yum();
        ctx.hud.toast(t("ui.thanks"));
      }
      onBuy?.();
      for (let i = 0; i < 10; i++) {
        ctx.fx.sparkle.spawn(
          fxAt,
          new THREE.Vector3((Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2),
          {
            life: 0.8,
            size: 0.08,
            drag: 2,
            color: gift?.box ?? color,
          },
        );
      }
    },
  });
}

/** A chair or seat she can sit on. */
export function seatSpot(ctx: GameCtx, seat: THREE.Vector3, yaw: number) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => seat,
    radius: 0.9,
    icon: "🪑",
    label: t("act.sit"),
    enabled: () => !ctx.isSeated?.(),
    act: () => ctx.sitPlayer?.(seat, yaw),
  });
}

let glassMat: THREE.MeshStandardMaterial | null = null;
/** Sky-blue glass. Transparent and without depth, so outlines of what's behind still draw. */
export function glass() {
  if (!glassMat) {
    glassMat = new THREE.MeshStandardMaterial({
      color: "#a9dcf5",
      roughness: 0.1,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      emissive: "#ffe2a8",
      emissiveIntensity: 0.03,
    });
    // At night the whole hall shines warm through its glass.
    glows(glassMat, 0.75);
  }
  return glassMat;
}

let frostMat: THREE.MeshStandardMaterial | null = null;
/** Frosted glass for partitions inside: you can see there's something behind, not what. */
export function frosted() {
  if (!frostMat) {
    frostMat = new THREE.MeshStandardMaterial({
      color: "#e8f4fa",
      roughness: 0.4,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
  }
  return frostMat;
}

/** Glass panes from (x0, z0) to (x1, z1) between `bottom` and `top(x, z)`, with mullions; pushed into `out` to merge. */
export function glassStrip(
  out: THREE.BufferGeometry[],
  ctx: GameCtx,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  bottom: number,
  top: (x: number, z: number) => number,
  bay = 2.4,
) {
  const L = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(L / bay));
  const pos: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = i / n;
    const b = (i + 1) / n;
    const ax = x0 + (x1 - x0) * a;
    const az = z0 + (z1 - z0) * a;
    const bx = x0 + (x1 - x0) * b;
    const bz = z0 + (z1 - z0) * b;
    const ta = top(ax, az);
    const tb = top(bx, bz);
    pos.push(ax, bottom, az, bx, bottom, bz, bx, tb, bz, ax, bottom, az, bx, tb, bz, ax, ta, az);
  }
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    const h = top(x, z) - bottom;
    ctx.inst.add(
      "mullion",
      new THREE.Matrix4().compose(
        new THREE.Vector3(x, bottom + h / 2, z),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(x1 - x0, z1 - z0)),
        new THREE.Vector3(1, h, 1),
      ),
    );
  }
  // A transom band at door height.
  const ry = Math.atan2(z1 - z0, x1 - x0);
  part(ctx.scene, geo.box(L, 0.12, 0.14), mat("#9fb0c0", { rough: 0.4 }), (x0 + x1) / 2, bottom + 3.1, (z0 + z1) / 2, {
    ry: -ry,
    shadow: false,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  out.push(g);
}

/** Sliding glass doors at (x, y, z) across x (or across z with `alongZ`) that open as she comes near. */
export function slidingDoor(
  ctx: GameCtx,
  x: number,
  y: number,
  z: number,
  w = 3,
  alongZ = false,
  frameColor = "#8e9cab",
) {
  const frame = mat(frameColor, { rough: 0.4 });
  const ax = alongZ ? 0 : 1;
  const az = alongZ ? 1 : 0;
  for (const s of [-1, 1])
    part(
      ctx.scene,
      geo.box(alongZ ? 0.22 : 0.16, 2.7, alongZ ? 0.16 : 0.22),
      frame,
      x + ax * ((s * w) / 2),
      y + 1.35,
      z + az * ((s * w) / 2),
    );
  part(ctx.scene, geo.box(alongZ ? 0.26 : w + 0.16, 0.24, alongZ ? w + 0.16 : 0.26), frame, x, y + 2.75, z);
  const panels = [-1, 1].map((s) => {
    const p = new THREE.Mesh(geo.box(alongZ ? 0.05 : w / 2, 2.55, alongZ ? w / 2 : 0.05), glass());
    p.position.set(x, y + 1.3, z);
    p.userData.dynamic = true;
    ctx.scene.add(p);
    return { p, s };
  });
  let open = 0;
  ctx.updaters.push((dt) => {
    const pp = ctx.playerPos;
    const near = Math.hypot(pp.x - x, pp.z - z) < 3.2 && Math.abs(pp.y - y) < 2;
    open += ((near ? 1 : 0) - open) * (1 - Math.exp(-dt * 7));
    for (const { p, s } of panels) {
      const d = s * (w / 4 + open * (w / 2 - 0.1));
      p.position.set(x + ax * d, y + 1.3, z + az * d);
    }
  });
}
