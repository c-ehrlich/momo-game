import * as THREE from "three";
import { geo, glows, group, mat, part } from "../../../engine/kit";
import type { GameCtx, GiftInfo } from "../../context";
import type { HeldItem } from "../../items";
import { bench } from "../../props";
import { shopkeeper, pictureBubble } from "../../people";
import { t } from "../../../i18n";
import {
  C,
  M,
  addColliders,
  bollard,
  cafeTerrace,
  pastryCase,
  posterColumn,
  streetLamp,
  streetSign,
  wuerstelstand,
} from "../../kits/vienna";
import { blob, lowCyl } from "../../kits/vienna/shapes";
import { CURB, type Prop } from "./plan";

/**
 * The level's street furniture and stands: kit pieces where the kit has them, small builders here
 * for the rest (shelters, kiosk, flower stall, Maroni cart, balloons, the Trinkbrunnen, trees, snow).
 * Each faces +z unturned. Stands return where she stands to buy something.
 */

/** A point `fwd` meters in front of and `side` meters to the right of a prop, at its ground. */
export function inFront(p: Prop, fwd: number, side = 0) {
  const ry = p.ry ?? 0;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  // Local +z is forward, local +x is right.
  return new THREE.Vector3(p.x + side * c + fwd * s, p.y ?? CURB, p.z - side * s + fwd * c);
}

/** Add a kit piece at a prop's spot, with its colliders. */
function kit(ctx: GameCtx, g: THREE.Object3D, p: Prop, y = p.y ?? CURB) {
  g.position.set(p.x, y, p.z);
  g.rotation.y = p.ry ?? 0;
  ctx.scene.add(g);
  addColliders(ctx.physics, g);
  return g;
}

/**
 * A place that hands out a treat: the first time a gift, after that a happy yum and hearts. With
 * `hold`, it also puts something in her hand every time.
 */
export function treatSpot(
  ctx: GameCtx,
  at: THREE.Vector3,
  icon: string,
  label: string,
  gift: GiftInfo,
  o: { radius?: number; hold?: HeldItem; onGive?: () => void } = {},
) {
  ctx.interactables.push({
    onUse: { bread: null, squirtGun: null, snowball: null },
    pos: () => at,
    radius: o.radius ?? 1.4,
    icon,
    label,
    enabled: () => true,
    act: () => {
      o.onGive?.();
      if (o.hold) ctx.hold(o.hold);
      if (!ctx.progress.giveGift(gift)) {
        ctx.sfx.yum();
        for (let i = 0; i < 5; i++)
          ctx.fx.hearts.spawn(
            new THREE.Vector3(
              ctx.playerPos.x + (Math.random() - 0.5) * 0.3,
              ctx.playerPos.y + 1.2,
              ctx.playerPos.z + (Math.random() - 0.5) * 0.3,
            ),
            new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.0, (Math.random() - 0.5) * 0.4),
            { life: 1.0, size: 0.1, color: "#ff8fa3" },
          );
      }
    },
  });
}

/** A low-poly tree: a tapering trunk and a few lumps of late-autumn leaves. */
function tree(ctx: GameCtx, p: Prop) {
  const s = p.s ?? 1;
  const g = group(ctx.scene, p.x, p.y ?? CURB, p.z);
  part(g, lowCyl(0.16 * s, 0.24 * s, 3.2 * s, 6), M.timberDark(), 0, 1.6 * s, 0);
  const leaves = [C.autumn, C.leaf, C.autumn, C.leafDark];
  for (const [i, [dx, dy, dz, r]] of [
    [0, 4.2, 0, 1.6],
    [0.9, 3.7, 0.4, 1.1],
    [-0.8, 3.8, -0.3, 1.2],
    [0.2, 3.6, -0.9, 1.0],
  ].entries())
    part(g, blob(r * s, 0), M.leaf(leaves[i]), dx * s, dy * s, dz * s);
  ctx.physics.cylinder(p.x, (p.y ?? CURB) + 1.5 * s, p.z, 1.5 * s, 0.25 * s);
}

/** A glass tram shelter: a back pane, two side panes and a flat roof on thin posts. */
function shelter(ctx: GameCtx, p: Prop) {
  const g = group(ctx.scene, p.x, p.y ?? CURB, p.z, p.ry ?? 0);
  const glass = mat("#cfe3ea", { rough: 0.1 });
  glass.transparent = true;
  glass.opacity = 0.35;
  glass.depthWrite = false;
  const frame = M.paint(C.ironGreen);
  part(g, geo.box(3.2, 2.1, 0.04), glass, 0, 1.25, -0.25, { shadow: false });
  for (const s of [-1, 1]) {
    part(g, geo.box(0.04, 2.1, 1.1), glass, s * 1.6, 1.25, 0.25, { shadow: false });
    part(g, geo.box(0.07, 2.5, 0.07), frame, s * 1.6, 1.25, -0.25);
  }
  part(g, geo.box(3.5, 0.1, 1.5), frame, 0, 2.5, 0.25);
  part(g, geo.box(2.6, 0.08, 0.36), mat("#c8a46a"), 0, 0.48, -0.06);
  const fwd = new THREE.Vector3(Math.sin(p.ry ?? 0), 0, Math.cos(p.ry ?? 0));
  const back = new THREE.Vector3(p.x, 0, p.z).addScaledVector(fwd, -0.25);
  ctx.physics.box(back.x, (p.y ?? CURB) + 1.25, back.z, 1.6, 1.25, 0.04, p.ry ?? 0);
}

/** The red-and-white stop sign on a pole (the round "H"). */
function stopSign(ctx: GameCtx, p: Prop) {
  const g = group(ctx.scene, p.x, p.y ?? CURB, p.z, p.ry ?? 0);
  part(g, lowCyl(0.04, 0.04, 2.9, 6), M.paint(C.ironGreen), 0, 1.45, 0);
  part(g, geo.cyl(0.32, 0.32, 0.05, 16), M.paint(C.tramRed), 0, 2.6, 0, { rx: Math.PI / 2 });
  part(g, geo.cyl(0.22, 0.22, 0.06, 16), M.paint("#ffffff"), 0, 2.6, 0, { rx: Math.PI / 2 });
  part(g, geo.box(0.04, 0.24, 0.07), M.paint(C.tramRed), -0.06, 2.6, 0);
  part(g, geo.box(0.04, 0.24, 0.07), M.paint(C.tramRed), 0.06, 2.6, 0);
  part(g, geo.box(0.12, 0.04, 0.07), M.paint(C.tramRed), 0, 2.6, 0);
  ctx.physics.cylinder(p.x, (p.y ?? CURB) + 1.45, p.z, 1.45, 0.06);
}

/** A newspaper kiosk: a dark green box with a hatch, magazines on racks and a striped awning. */
function kiosk(ctx: GameCtx, p: Prop) {
  const g = group(ctx.scene, p.x, p.y ?? CURB, p.z, p.ry ?? 0);
  part(g, geo.box(1.8, 2.4, 2.0), M.paint(C.kioskDark), 0, 1.2, 0);
  part(g, geo.box(1.2, 0.8, 0.05), M.litRoom(), 0, 1.45, 1.0, { shadow: false });
  part(g, geo.box(1.4, 0.06, 0.4), M.timber(), 0, 1.02, 1.15);
  const covers = ["#e94b4b", "#ffd166", "#4aa3df", "#9be38a", "#ff9fd8"];
  for (let i = 0; i < 10; i++)
    part(
      g,
      geo.box(0.22, 0.3, 0.02),
      mat(covers[i % covers.length]),
      -0.7 + (i % 5) * 0.35,
      0.45 + Math.floor(i / 5) * 0.35,
      1.03,
      {
        shadow: false,
      },
    );
  part(g, geo.box(2.1, 0.1, 0.9), M.paint(C.oxblood), 0, 2.3, 1.3, { rx: 0.25 });
  part(g, geo.box(2.0, 0.14, 2.2), M.paint(C.kioskGreen), 0, 2.47, 0);
  ctx.physics.box(p.x, (p.y ?? CURB) + 1.2, p.z, 0.9, 1.2, 1.0, p.ry ?? 0);
}

/** A flower stall: a low wooden stand with buckets of flowers and a little canopy. */
function flowers(ctx: GameCtx, p: Prop) {
  const g = group(ctx.scene, p.x, p.y ?? CURB, p.z, p.ry ?? 0);
  part(g, geo.box(1.8, 0.7, 0.8), M.timber(), 0, 0.35, 0);
  const petals = ["#ff5f7e", "#ffd166", "#ffffff", "#c79bff", "#ff8a3c", "#ff9fd8"];
  for (let i = 0; i < 6; i++) {
    const x = -0.68 + (i % 3) * 0.68;
    const z = i < 3 ? -0.18 : 0.2;
    part(g, lowCyl(0.16, 0.12, 0.3, 6), M.paint("#5d6470"), x, 0.85, z);
    part(g, blob(0.22, 0), mat(petals[i], { rough: 0.8 }), x, 1.12, z, { sy: 0.8, shadow: false });
  }
  for (const s of [-1, 1]) part(g, lowCyl(0.03, 0.03, 1.5, 4), M.timberDark(), s * 0.9, 1.45, -0.35);
  part(g, geo.box(2.2, 0.06, 1.3), M.cloth("#2f7a5a"), 0, 2.2, 0.1, { rx: 0.18 });
  ctx.physics.box(p.x, (p.y ?? CURB) + 0.5, p.z, 0.9, 0.5, 0.4, p.ry ?? 0);
}

/** A hot chestnut (Maroni) cart: a drum oven glowing on a little cart, with a smoking stove pipe. */
function maroni(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const g = group(ctx.scene, p.x, y, p.z, p.ry ?? 0);
  part(g, geo.box(1.6, 0.9, 0.9), M.timber(), 0, 0.65, 0);
  for (const s of [-0.6, 0.6]) part(g, geo.cyl(0.25, 0.25, 0.08, 10), M.iron(), s, 0.25, 0.46, { rx: Math.PI / 2 });
  part(g, geo.cyl(0.38, 0.38, 0.6, 10), M.iron(), -0.2, 1.4, 0, { rz: Math.PI / 2 });
  part(
    g,
    geo.cyl(0.25, 0.32, 0.12, 10),
    glows(mat("#ff8a3c", { emissive: "#ff6a20", emissiveIntensity: 0.6 }), 1.5),
    0.13,
    1.4,
    0,
    {
      rz: Math.PI / 2,
      shadow: false,
    },
  );
  part(g, lowCyl(0.07, 0.07, 1.0, 6), M.iron(), -0.3, 2.1, 0);
  for (let i = 0; i < 6; i++)
    part(g, geo.sphere(0.06, 6, 4), mat("#7a3f1e"), 0.35 + (i % 3) * 0.13, 1.14, -0.15 + Math.floor(i / 3) * 0.15, {
      shadow: false,
    });
  part(g, geo.box(1.9, 0.08, 1.3), M.paint(C.tramRed), 0, 2.6, 0, { rx: -0.15 });
  for (const s of [-0.7, 0.7]) part(g, lowCyl(0.03, 0.03, 1.5, 4), M.timberDark(), s, 1.85, -0.35);
  ctx.physics.box(p.x, y + 0.6, p.z, 0.85, 0.6, 0.5, p.ry ?? 0);
  const pipe = inFront(p, 0, -0.3);
  let t0 = 0;
  ctx.updaters.push((dt) => {
    t0 -= dt;
    if (t0 > 0) return;
    t0 = 0.35;
    ctx.fx.dust.spawn(
      new THREE.Vector3(pipe.x, y + 2.65, pipe.z),
      new THREE.Vector3((Math.random() - 0.5) * 0.2, 0.7, (Math.random() - 0.5) * 0.2),
      { life: 1.6, size: 0.12, drag: 0.6, color: "#d8d4d0" },
    );
  });
}

/** A balloon seller's bunch: balloons on strings that bob and sway (the seller is a shopkeeper). */
function balloons(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const g = group(ctx.scene, p.x + 0.45, y, p.z, p.ry ?? 0);
  g.userData.dynamic = true;
  const colors = ["#e94b4b", "#ffd166", "#4aa3df", "#9be38a", "#ff9fd8", "#c79bff", "#ff8a3c"];
  const bobs: THREE.Object3D[] = [];
  for (let i = 0; i < colors.length; i++) {
    const a = (i / colors.length) * Math.PI * 2;
    const b = group(g, 0, 1.0, 0);
    const top = new THREE.Vector3(Math.cos(a) * 0.45, 1.6 + (i % 3) * 0.25, Math.sin(a) * 0.45);
    part(b, geo.sphere(0.24, 10, 8), mat(colors[i], { rough: 0.35 }), top.x, top.y, top.z, { sy: 1.2 });
    const len = top.length();
    part(b, geo.box(0.008, len, 0.008), mat("#ffffff"), top.x / 2, top.y / 2, top.z / 2, {
      rz: -Math.atan2(top.x, top.y),
      rx: Math.atan2(top.z, top.y),
      shadow: false,
    });
    bobs.push(b);
  }
  ctx.updaters.push((_dt, t) => {
    bobs.forEach((b, i) => {
      b.rotation.z = Math.sin(t * 0.9 + i) * 0.06;
      b.rotation.x = Math.cos(t * 0.7 + i * 1.3) * 0.05;
    });
  });
  shopkeeper(ctx, p.x, y, p.z, p.ry ?? 0, { shirt: "#4aa3df", hat: "cap", hatColor: "#e94b4b" });
}

/** A street musician: a person with a violin under the chin and an open case for coins. */
function musician(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const k = shopkeeper(ctx, p.x, y, p.z, p.ry ?? 0, { shirt: "#3a3a40", hat: "cap", hatColor: "#2b2b30" });
  const violin = group(k.root, 0.12, 1.12, 0.12);
  violin.rotation.set(0.2, 0.6, 0.5);
  part(violin, geo.sphere(0.12, 8, 6), M.timber(), 0, 0, 0, { sx: 0.7, sy: 0.35, sz: 1.2, shadow: false });
  part(violin, geo.box(0.03, 0.03, 0.3), M.timberDark(), 0, 0, 0.25, { shadow: false });
  const caseAt = inFront(p, 0.9, 0.3);
  const g = group(ctx.scene, caseAt.x, y, caseAt.z, (p.ry ?? 0) + 0.3);
  part(g, geo.box(0.75, 0.1, 0.3), M.timberDark(), 0, 0.05, 0);
  part(g, geo.box(0.68, 0.02, 0.24), M.cloth(C.seatRed), 0, 0.1, 0, { shadow: false });
  for (let i = 0; i < 3; i++)
    part(g, geo.cyl(0.03, 0.03, 0.01, 8), M.gold(), -0.15 + i * 0.12, 0.115, 0.03, { shadow: false });
  ctx.physics.cylinder(p.x, y + 0.8, p.z, 0.8, 0.3);
  // A gentle tune now and then when she comes close.
  const notes = [392, 440, 494, 523, 494, 440, 392, 330];
  let next = 0;
  let i = 0;
  ctx.updaters.push((dt) => {
    next -= dt;
    if (next > 0) return;
    const d = Math.hypot(ctx.playerPos.x - p.x, ctx.playerPos.z - p.z);
    next = 0.42;
    if (d > 7) return;
    ctx.sfx.tone(notes[i % notes.length], 0.38, { type: "triangle", vol: 0.045 * (1 - d / 8) });
    i++;
  });
}

/** Vienna's green drinking fountain: a fluted column with a spout and a little basin at its foot. */
function trinkbrunnen(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const g = group(ctx.scene, p.x, y, p.z, p.ry ?? 0);
  const green = M.paint(C.ironGreen);
  part(g, lowCyl(0.2, 0.24, 0.12, 8), green, 0, 0.06, 0);
  part(g, lowCyl(0.14, 0.17, 1.0, 8), green, 0, 0.6, 0);
  part(g, lowCyl(0.19, 0.15, 0.12, 8), green, 0, 1.12, 0);
  part(g, geo.sphere(0.1, 8, 6), green, 0, 1.24, 0, { shadow: false });
  part(g, geo.box(0.05, 0.05, 0.18), M.brass(), 0, 1.0, 0.18, { shadow: false });
  part(g, lowCyl(0.26, 0.2, 0.3, 8, true), green, 0, 0.18, 0.42);
  part(g, geo.cyl(0.22, 0.22, 0.02, 8), mat("#7fc4e0", { rough: 0.1 }), 0, 0.3, 0.42, { shadow: false });
  ctx.physics.cylinder(p.x, y + 0.6, p.z, 0.6, 0.22);
}

/** A stone flower trough along a wall, with geraniums: the lane cat's favourite spot. */
function trough(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const g = group(ctx.scene, p.x, y, p.z, p.ry ?? 0);
  part(g, geo.box(0.8, 0.85, 2.2), M.stone(), 0, 0.425, 0);
  for (let i = 0; i < 4; i++) {
    part(g, blob(0.22, 0), M.leaf(), 0.18, 0.95, -0.8 + i * 0.53, { sy: 0.6, shadow: false });
    part(g, blob(0.09, 0), mat(C.geranium, { rough: 0.8 }), 0.25, 1.08, -0.8 + i * 0.53, { shadow: false });
  }
  ctx.physics.box(p.x, y + 0.425, p.z, 0.4, 0.425, 1.1, p.ry ?? 0);
}

/** The courtyard's iron gate, both leaves standing open against the walls (see-through). */
function ironGate(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const g = group(ctx.scene, p.x, y, p.z, p.ry ?? 0);
  const iron = M.iron();
  for (const s of [-1, 1]) {
    const leaf = group(g, s * 1.45, 0, 0.1, s * (Math.PI / 2 - 0.1));
    for (let i = 0; i <= 8; i++) part(leaf, geo.box(0.025, 2.4, 0.025), iron, -s * i * 0.17, 1.2, 0, { shadow: false });
    for (const yy of [0.15, 1.2, 2.35]) part(leaf, geo.box(1.4, 0.04, 0.03), iron, -s * 0.68, yy, 0, { shadow: false });
  }
}

/** A lumpy pile of old snow, and packing a snowball from it. */
function snow(ctx: GameCtx, p: Prop) {
  const y = p.y ?? CURB;
  const s = p.s ?? 1;
  const white = mat("#f6f9ff", { rough: 1 });
  for (let i = 0; i < 4; i++) {
    const a = i * 2.1 + p.x;
    const r = i === 0 ? 0 : 0.35 * s;
    part(ctx.scene, geo.sphere(0.5, 10, 6), white, p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r, {
      sx: s * (1 - i * 0.12),
      sy: s * 0.5,
      sz: s * (0.9 - i * 0.1),
      shadow: false,
    });
  }
  const at = new THREE.Vector3(p.x, y, p.z);
  ctx.interactables.push({
    pos: () => at,
    radius: 1.1 + s * 0.4,
    icon: "❄️",
    label: t("act.snowball"),
    enabled: () => ctx.held().kind !== "snowball",
    act: () => {
      ctx.sfx.noise(0.18, { vol: 0.08, freq: 900, q: 0.5 });
      ctx.hold({ kind: "snowball" });
    },
    onUse: { bread: null, squirtGun: null, snowball: null },
  });
}

export interface PropRefs {
  wurst?: THREE.Vector3;
  kiosk?: THREE.Vector3;
  maroni?: THREE.Vector3;
  cafe?: THREE.Vector3;
}

/** Build one prop. Stands with someone behind them get a shopkeeper and say where to buy. */
export function buildProp(ctx: GameCtx, p: Prop, refs: PropRefs) {
  const y = p.y ?? CURB;
  switch (p.kind) {
    case "lamp":
      return void kit(ctx, streetLamp(), p);
    case "bollard":
      return void kit(ctx, bollard(), p);
    case "posterColumn":
      return void kit(ctx, posterColumn(), p);
    case "streetSign":
      return void kit(ctx, streetSign(), p);
    case "tree":
      return tree(ctx, p);
    case "bench":
      return bench(ctx, p.x, p.z, p.ry ?? 0, y);
    case "shelter":
      return shelter(ctx, p);
    case "stopSign":
      return stopSign(ctx, p);
    case "wurst": {
      kit(ctx, wuerstelstand(), p);
      const back = inFront(p, -0.2);
      shopkeeper(ctx, back.x, y + 0.1, back.z, p.ry ?? 0, { shirt: "#ffffff", hat: "cap", hatColor: C.tramRed });
      pictureBubble(ctx, back.x, y + 2.3, back.z, ["🌭"]);
      refs.wurst = inFront(p, 1.7);
      return;
    }
    case "kiosk": {
      kiosk(ctx, p);
      refs.kiosk = inFront(p, 1.7);
      pictureBubble(ctx, p.x, y + 3.2, p.z, ["☕"]);
      return;
    }
    case "flowers": {
      flowers(ctx, p);
      const back = inFront(p, -0.8);
      shopkeeper(ctx, back.x, y, back.z, p.ry ?? 0, { shirt: "#f3d9b8", apron: "#2f7a5a", hair: "#8a5a3c" });
      return;
    }
    case "maroni": {
      maroni(ctx, p);
      const back = inFront(p, -0.9);
      shopkeeper(ctx, back.x, y, back.z, p.ry ?? 0, { shirt: "#5d4a3a", hat: "cap", hatColor: "#3a3a40" });
      pictureBubble(ctx, back.x, y + 2.4, back.z, ["🌰"]);
      refs.maroni = inFront(p, 1.3);
      return;
    }
    case "musician":
      return musician(ctx, p);
    case "balloons":
      return balloons(ctx, p);
    case "trinkbrunnen":
      return trinkbrunnen(ctx, p);
    case "trough":
      return trough(ctx, p);
    case "terrace": {
      kit(ctx, cafeTerrace(3), p);
      refs.cafe = inFront(p, 0.9, 4.6);
      return;
    }
    case "pastryCase":
      return void kit(ctx, pastryCase(), p);
    case "newspapers":
    case "timberDoor":
      // Part of the café terrace and of the kit's carriage arch.
      return;
    case "ironGate":
      return ironGate(ctx, p);
    case "snow":
      return snow(ctx, p);
  }
}
