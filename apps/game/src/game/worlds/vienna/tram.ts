import * as THREE from "three";
import { geo, glows, mat, part, group, m4, bakeStatic } from "../../../engine/kit";
import type { GameCtx } from "../../context";

const FAR = 220;
const VMAX = 9;
const BRAKE = 1.4;
const ACCEL = 1.1;
const SEC = 8.4;
const GAP = 0.5;
const HALF = SEC + GAP / 2;

/**
 * A tram line across the island: rails set into the cobbles, overhead wire on poles, a causeway
 * out over the water at both ends, and a red-and-white tram that rings *ding-ding*, stops at the
 * tram stop and rolls on.
 */
export function tramLine(ctx: GameCtx, o: { z: number; stopX: number; landHalf: number }) {
  const { z, stopX } = o;
  const steel = mat("#8d9096", { rough: 0.35 });
  // Rails and the groove plates between them.
  for (const s of [-0.72, 0.72])
    part(ctx.scene, geo.box(FAR * 2, 0.05, 0.1), steel, 0, 0.035, z + s, { shadow: false });
  part(ctx.scene, geo.box(o.landHalf * 2, 0.02, 1.2), mat("#7d766c"), 0, 0.022, z, { shadow: false });
  // Causeway over the water at both ends.
  for (const s of [-1, 1]) {
    const x0 = o.landHalf - 1;
    const len = FAR - x0;
    part(ctx.scene, geo.box(len, 0.5, 4.2), mat("#cfc6b6"), s * (x0 + len / 2), -0.24, z);
    for (let x = x0 + 6; x < FAR; x += 12) part(ctx.scene, geo.cyl(0.5, 0.6, 2.4, 10), mat("#b9b0a0"), s * x, -1.4, z);
    ctx.physics.box(s * (x0 + 5), -0.24, z, 5, 0.25, 2.1);
  }
  // Overhead wire on poles along the south side.
  const iron = mat("#2f5a47", { rough: 0.5 });
  ctx.inst.define("vTramPole", geo.cyl(0.08, 0.11, 6.0, 8), iron);
  ctx.inst.define("vTramArm", geo.box(0.06, 0.06, 2.4), iron, false);
  for (let x = -o.landHalf + 4; x < o.landHalf - 2; x += 14) {
    if (Math.abs(x - stopX) < 3) continue;
    ctx.inst.add("vTramPole", m4(x, 3.0, z + 2.7, 0));
    ctx.inst.add("vTramArm", m4(x, 5.75, z + 1.55, 0));
    ctx.physics.cylinder(x, 3, z + 2.7, 3, 0.12);
  }
  part(ctx.scene, geo.box(FAR * 2, 0.03, 0.03), mat("#3a3a40"), 0, 5.7, z, { shadow: false });

  // --- The tram ---
  const tram = new THREE.Group();
  buildSection(tram, SEC / 2 + GAP / 2, true);
  buildSection(tram, -(SEC / 2 + GAP / 2), false);
  part(tram, geo.box(GAP + 0.1, 2.2, 2.0), mat("#3a3a40"), 0, 1.8, 0);
  // It moves as one piece, so merge its parts per material (a few draw calls instead of ~40).
  bakeStatic(tram);
  tram.userData.dynamic = true;
  tram.visible = false;
  ctx.scene.add(tram);

  let state: "away" | "arrive" | "stopped" | "depart" = "away";
  let timer = 1;
  let dir = 1;
  let x = -FAR;
  let first = true;
  let v = 0;
  let thumpT = 0;
  let humT = 0;
  const pp = ctx.playerPos;
  const near = (d: number) => Math.max(0, 1 - Math.hypot(pp.x - x, pp.z - z) / d);

  ctx.updaters.push((dt) => {
    switch (state) {
      case "away":
        timer -= dt;
        if (timer <= 0) {
          state = "arrive";
          // The first tram is already nearby, so she doesn't wait long to see one.
          x = first ? stopX - dir * 70 : -dir * FAR;
          first = false;
          v = VMAX;
          tram.visible = true;
          tram.rotation.y = dir > 0 ? 0 : Math.PI;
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
          timer = 10;
          const vol = near(40);
          if (vol > 0) ctx.sfx.tramBell(Math.max(0.35, vol));
        }
        break;
      }
      case "stopped":
        timer -= dt;
        if (timer <= 0) {
          state = "depart";
          const vol = near(40);
          if (vol > 0) ctx.sfx.tramBell(Math.max(0.35, vol));
        }
        break;
      case "depart":
        v = Math.min(VMAX, v + ACCEL * dt);
        x += dir * v * dt;
        if (x * dir > FAR) {
          state = "away";
          timer = 16;
          dir = -dir;
          tram.visible = false;
        }
        break;
    }
    tram.position.set(x, 0, z);

    if (tram.visible && v > 1) {
      const dTram = Math.max(0, Math.abs(pp.x - x) - HALF) + Math.abs(pp.z - z);
      thumpT -= dt;
      if (thumpT <= 0 && dTram < 50) {
        thumpT = 11 / v;
        ctx.sfx.trainThump(0.45 * Math.max(0, 1 - dTram / 50));
      }
      // A soft electric whine.
      humT -= dt;
      if (humT <= 0 && dTram < 30) {
        humT = 0.5;
        ctx.sfx.tone(220 + v * 30, 0.55, { type: "sine", vol: 0.012 * (1 - dTram / 30), attack: 0.1 });
      }
    }
    // Never let the tram run into her: nudge her off the track.
    if (tram.visible && Math.abs(pp.z - z) < 1.55 && Math.abs(pp.x - x) < HALF + 2.5 && pp.y < 2) {
      ctx.movePlayer?.(pp.x, pp.y + 0.05, pp.z > z ? z + 1.8 : z - 1.8);
    }
  });
}

function buildSection(parent: THREE.Object3D, cx: number, lead: boolean) {
  const g = group(parent, cx, 0, 0);
  const red = mat("#d81e2a", { rough: 0.45 });
  const white = mat("#f6f2ea", { rough: 0.45 });
  const glass = glows(mat("#3c4a58", { rough: 0.2, emissive: "#ffe0a0", emissiveIntensity: 0.0 }), 1.6);
  part(g, geo.rbox(SEC, 2.7, 2.4, 0.35), red, 0, 0.35 + 1.35, 0);
  part(g, geo.box(SEC + 0.02, 0.32, 2.42), white, 0, 1.45, 0);
  part(g, geo.box(SEC - 0.7, 0.95, 2.44), glass, 0, 2.15, 0);
  for (const dx of [-2.4, 0, 2.4]) part(g, geo.box(0.16, 0.95, 2.46), red, dx, 2.15, 0, { shadow: false });
  part(g, geo.box(SEC - 0.4, 0.3, 2.0), mat("#c9c6c0"), 0, 3.15, 0);
  part(g, geo.box(SEC - 0.4, 0.3, 2.3), mat("#3a3a40"), 0, 0.3, 0);
  // Doors on the stop side.
  for (const dx of [-1.6, 1.6])
    part(g, geo.box(1.0, 2.1, 0.06), mat("#b8161f", { rough: 0.45 }), dx, 1.45, 1.22, { shadow: false });
  const fx = lead ? SEC / 2 : -SEC / 2;
  const s = lead ? 1 : -1;
  part(g, geo.box(0.06, 1.0, 1.9), glass, fx + s * 0.02, 2.15, 0);
  part(g, geo.box(0.06, 0.3, 2.0), white, fx + s * 0.03, 1.45, 0);
  for (const dz of [-0.75, 0.75])
    part(
      g,
      geo.sphere(0.11, 10, 8),
      glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1.2 }), 1.5),
      fx + s * 0.05,
      1.0,
      dz,
      { sx: 0.4 },
    );
  // Route number box.
  part(
    g,
    geo.box(0.06, 0.32, 0.7),
    glows(mat("#ffe9a0", { emissive: "#ffcf60", emissiveIntensity: 0.4 }), 1.4),
    fx + s * 0.04,
    2.85,
    0,
  );
  if (lead) {
    // Pantograph.
    const blk = mat("#2b2b30");
    part(g, geo.box(1.4, 0.05, 0.08), blk, 0, 5.66, 0);
    for (const r of [0.3, -0.3]) part(g, geo.box(0.05, 2.4, 0.05), blk, r * 1.2, 4.5, 0, { rz: r });
    part(g, geo.box(0.6, 0.08, 0.6), blk, 0, 3.32, 0);
  }
}
