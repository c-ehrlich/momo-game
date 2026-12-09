import * as THREE from "three";
import { geo, glows, group, mat, part } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { lattice, roof } from "../../japan";

const WARM = "#ffe2b4";
const WARM_GLOW = "#ffbf73";
const warmMat = (k = 0.85) =>
  glows(new THREE.MeshStandardMaterial({ color: WARM, emissive: WARM_GLOW, emissiveIntensity: k, roughness: 1 }), 1.8);

const near = (ctx: GameCtx, x: number, z: number, r: number) =>
  Math.hypot(ctx.playerPos.x - x, ctx.playerPos.z - z) < r;
const ease = (cur: number, want: number, dt: number, rate: number) => cur + (want - cur) * (1 - Math.exp(-dt * rate));

/** Warm light falling out of the doorway onto the ground. `set` sizes it to the gap. */
function spill(parent: THREE.Object3D, pools: { y: number; z: number; depth: number; widen: number }[]) {
  const m = new THREE.MeshBasicMaterial({
    color: "#ffc982",
    map: radial(),
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const meshes = pools.map((p) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, p.y, p.z);
    parent.add(mesh);
    return mesh;
  });
  return (gap: [number, number], open: number) => {
    const w = Math.max(0.01, gap[1] - gap[0]);
    meshes.forEach((mesh, i) => {
      mesh.position.x = (gap[0] + gap[1]) / 2;
      mesh.scale.set(w * pools[i].widen, pools[i].depth, 1);
    });
    m.opacity = 0.3 + 0.4 * open;
  };
}

/**
 * Her front door, made easy to find: a small entrance porch (玄関) built out from the house, with
 * plaster sides and a little hip roof of its own. Two sliding doors stand half open and disappear
 * into the walls (引き込み戸) when she comes near, and inside is a lit genkan with real depth: stone
 * floor, the raised step with slippers, shoes, a shoe cupboard with flowers, a paper lamp and a
 * drawing of hers. Warm light spills out onto the path. She can walk right in.
 *
 * `door` = middle of the house's doorway on the ground, at the wall. Build the house with
 * `entrance: false`. Returns where the doorway trigger goes (inside the porch).
 */
export function homePorch(ctx: GameCtx, door: THREE.Vector3): THREE.Vector3 {
  const PW = 2.6; // width
  const PD = 1.3; // how far it sticks out of the wall
  const FL = 0.22; // floor height
  const PH = 2.1; // walls, floor to ceiling
  const g = group(ctx.scene, door.x, 0, door.z);
  const wood = mat("#4a3a31");
  const plaster = mat("#f1ece2");
  const warm = warmMat(0.95);

  // Floor: stone doma, a raised wooden floor at the back.
  part(g, geo.rbox(PW, FL, PD + 0.12, 0.03), mat("#cfc8bb"), 0, FL / 2, PD / 2 + 0.02);
  part(
    g,
    geo.box(PW - 0.3, 0.01, PD - 0.55),
    glows(mat("#b8ab98", { emissive: "#6b5238", emissiveIntensity: 0.25 }), 1.5),
    0,
    FL + 0.005,
    (PD + 0.45) / 2,
    { shadow: false },
  );
  part(
    g,
    geo.box(PW - 0.28, 0.24, 0.45),
    glows(mat("#d39a5c", { emissive: "#a8692e", emissiveIntensity: 0.45 }), 1.5),
    0,
    FL + 0.12,
    0.22,
  );
  part(g, geo.box(PW - 0.26, 0.08, 0.06), wood, 0, FL + 0.205, 0.45, { shadow: false });
  ctx.physics.box(door.x, FL / 2, door.z + PD / 2, PW / 2, FL / 2, PD / 2 + 0.06);
  ctx.blocked.push({ x0: door.x - PW / 2 - 0.5, x1: door.x + PW / 2 + 0.5, z0: door.z, z1: door.z + PD + 0.3 });

  // Sides: plaster outside with a dark wooden skirt, lit plaster inside.
  for (const s of [-1, 1]) {
    const x = s * (PW / 2 - 0.07);
    part(g, geo.box(0.14, PH, PD), plaster, x, FL + PH / 2, PD / 2);
    part(g, geo.box(0.16, 0.75, PD + 0.02), wood, x, FL + 0.375, PD / 2);
    part(g, geo.box(0.01, PH - 0.05, PD - 0.1), warm, x - s * 0.076, FL + PH / 2, PD / 2 - 0.05, { shadow: false });
    part(g, geo.box(0.16, PH + 0.02, 0.15), wood, x, FL + PH / 2, PD);
    ctx.physics.box(door.x + x, FL + PH / 2, door.z + PD / 2, 0.07, PH / 2, PD / 2);
  }
  // Ceiling (lit underneath), lintel, and the back wall: the house's lit hallway behind a half-open shoji.
  part(g, geo.box(PW, 0.08, PD), plaster, 0, FL + PH + 0.04, PD / 2);
  part(g, geo.box(PW - 0.3, 0.01, PD - 0.1), warm, 0, FL + PH - 0.005, PD / 2 - 0.05, { shadow: false });
  part(g, geo.box(PW + 0.04, 0.26, 0.16), wood, 0, FL + PH - 0.13, PD);
  part(g, geo.box(PW - 0.3, PH, 0.01), warm, 0, FL + PH / 2, -0.045, { shadow: false });
  part(
    g,
    geo.box(0.9, 1.7, 0.012),
    glows(mat("#e8b679", { emissive: "#b8712c", emissiveIntensity: 0.7 }), 1.6),
    -0.35,
    FL + 0.24 + 0.85,
    -0.035,
    { shadow: false },
  );
  lattice(g, 0.45, FL + 0.24 + 0.85, -0.02, 0.8, 1.7, 2, 5);
  roof(g, PW + 0.7, PD + 0.75, 0.42, FL + PH + 0.1, PD / 2 + 0.12);

  // Inside: shoe cupboard with flowers, a paper lamp, shoes on the stone, slippers on the step.
  const cx = -(PW / 2 - 0.34);
  part(g, geo.rbox(0.36, 0.85, 0.7, 0.03), mat("#8a5a34"), cx, FL + 0.425, PD / 2 + 0.1);
  ctx.physics.box(door.x + cx, FL + 0.425, door.z + PD / 2 + 0.1, 0.18, 0.425, 0.35);
  part(g, geo.cyl(0.05, 0.07, 0.18, 10), mat("#4f86c6"), cx, FL + 0.94, PD / 2 + 0.1);
  part(g, geo.sphere(0.07, 10, 8), mat("#ff6b8b"), cx, FL + 1.08, PD / 2 + 0.08);
  part(g, geo.sphere(0.055, 10, 8), mat("#ffd166"), cx + 0.03, FL + 1.06, PD / 2 + 0.2);
  part(g, geo.cyl(0.006, 0.006, 0.3, 4), mat("#333"), 0.1, FL + PH - 0.15, PD / 2, { shadow: false });
  part(
    g,
    geo.sphere(0.17, 16, 12),
    glows(mat("#fff4dc", { emissive: "#ffd28a", emissiveIntensity: 1.2 }), 3),
    0.1,
    FL + PH - 0.42,
    PD / 2,
    { sy: 0.85, shadow: false },
  );
  for (const s of [-1, 1]) {
    part(g, geo.rbox(0.08, 0.06, 0.17, 0.02), mat("#e8577a"), 0.35 + s * 0.06, FL + 0.03, 0.75, { ry: s * 0.15 });
    part(g, geo.rbox(0.11, 0.07, 0.27, 0.03), mat("#3b3430"), -0.2 + s * 0.08, FL + 0.035, 0.68);
    part(g, geo.rbox(0.1, 0.03, 0.22, 0.012), mat("#ffb3c6"), 0.4 + s * 0.07, FL + 0.255, 0.22);
  }
  // Outside: an umbrella stand and a potted plant either side of the door.
  const ux = PW / 2 + 0.25;
  part(g, geo.cyl(0.12, 0.11, 0.4, 12), mat("#6f7c86"), ux, 0.2, PD - 0.1);
  for (const [i, c] of ["#ffd166", "#ff8fb0", "#3f6fb0"].entries()) {
    part(g, geo.cyl(0.035, 0.05, 0.75, 8), mat(c), ux - 0.04 + i * 0.04, 0.55, PD - 0.1 + (i - 1) * 0.03, {
      rz: (i - 1) * 0.12,
      shadow: false,
    });
  }
  part(g, geo.cyl(0.16, 0.12, 0.3, 12), mat("#b5653a"), -ux, 0.15, PD - 0.05);
  part(g, geo.sphere(0.26, 12, 10), mat("#4f8a50"), -ux, 0.5, PD - 0.05, { sy: 0.9 });

  // A drawing of hers on the back wall: the family in front of the house, under a big sun.
  part(
    g,
    new THREE.PlaneGeometry(0.5, 0.38),
    new THREE.MeshStandardMaterial({ map: kidDrawing(), roughness: 1 }),
    -0.42,
    FL + 1.45,
    -0.025,
    { rz: 0.04, shadow: false },
  );

  // Front: plaster on both sides of a wide opening, with two sliding doors that disappear into those
  // walls (引き込み戸) when she comes near.
  const OW = 1.3;
  const SW = (PW - OW) / 2;
  const WH = PH - 0.26;
  for (const s of [-1, 1]) {
    const x = s * (OW / 2 + SW / 2);
    part(g, geo.box(SW, WH, 0.17), plaster, x, FL + WH / 2, PD - 0.015);
    part(g, geo.box(SW + 0.02, 0.75, 0.19), wood, x, FL + 0.375, PD - 0.015);
    part(g, geo.box(0.07, WH, 0.02), wood, s * (OW / 2 + 0.035), FL + WH / 2, PD + 0.08, { shadow: false });
    ctx.physics.box(door.x + x, FL + WH / 2, door.z + PD, SW / 2, WH / 2, 0.09);
  }
  const W = 0.66;
  const H = WH - 0.04;
  const doors = group(g, 0, 0, PD - 0.02);
  doors.userData.dynamic = true;
  const panels = [-1, 1].map((s) => {
    const p = group(doors, 0, 0, 0);
    lattice(p, 0, FL + 0.02 + H / 2, 0, W - 0.12, H - 0.12, 2, 6);
    return { p, s };
  });
  const light = spill(doors, [
    { y: FL + 0.015, z: -0.45, depth: 1.0, widen: 1.0 },
    { y: 0.02, z: 1.1, depth: 2.0, widen: 1.6 },
  ]);
  const AJAR = 0.55;
  let open = AJAR;
  ctx.updaters.push((dt) => {
    open = ease(open, near(ctx, door.x, door.z + PD + 0.8, 4) ? 1 : AJAR, dt, 3);
    const cx = W / 2 + (OW / 2 - 0.01) * open;
    for (const { p, s } of panels) p.position.x = s * cx;
    light([-(cx - W / 2), cx - W / 2], open);
  });
  return new THREE.Vector3(door.x + 0.3, FL, door.z + PD * 0.45);
}

function radial() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const x = c.getContext("2d")!;
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(0.5, "rgba(255,255,255,0.5)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  x.fillStyle = gr;
  x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/** A crayon drawing a 7-year-old would hang by the door: sun, house, the family holding hands. */
function kidDrawing() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 196;
  const x = c.getContext("2d")!;
  x.fillStyle = "#fffdf6";
  x.fillRect(0, 0, 256, 196);
  x.lineCap = "round";
  x.lineWidth = 6;
  x.strokeStyle = "#ffb000";
  x.fillStyle = "#ffd23f";
  x.beginPath();
  x.arc(212, 40, 22, 0, Math.PI * 2);
  x.fill();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    x.beginPath();
    x.moveTo(212 + Math.cos(a) * 30, 40 + Math.sin(a) * 30);
    x.lineTo(212 + Math.cos(a) * 42, 40 + Math.sin(a) * 42);
    x.stroke();
  }
  x.fillStyle = "#7cc66b";
  x.fillRect(0, 168, 256, 28);
  x.fillStyle = "#e86b5a";
  x.beginPath();
  x.moveTo(20, 92);
  x.lineTo(70, 50);
  x.lineTo(120, 92);
  x.fill();
  x.fillStyle = "#f6e3c0";
  x.fillRect(30, 92, 80, 76);
  x.fillStyle = "#8a5a34";
  x.fillRect(60, 128, 22, 40);
  const people = [
    { x: 140, h: 62, c: "#3f6fb0" },
    { x: 170, h: 56, c: "#e8577a" },
    { x: 196, h: 38, c: "#ff8fb0" },
    { x: 226, h: 54, c: "#7a5ac8" },
  ];
  x.lineWidth = 4;
  for (const p of people) {
    const top = 168 - p.h;
    x.strokeStyle = p.c;
    x.beginPath();
    x.arc(p.x, top + 8, 8, 0, Math.PI * 2);
    x.moveTo(p.x, top + 16);
    x.lineTo(p.x, top + p.h * 0.7);
    x.lineTo(p.x - 8, 168);
    x.moveTo(p.x, top + p.h * 0.7);
    x.lineTo(p.x + 8, 168);
    x.moveTo(p.x - 14, top + 26);
    x.lineTo(p.x + 14, top + 26);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
