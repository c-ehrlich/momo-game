import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { damp, geo, mat, part } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { BLOCKERS, GATE, GATE_LANES, LAND_Y, SCREENS } from "./plan";

/**
 * The station's extras over the grey-box: see-through blockers on the track side, glass in the
 * platform screen doors and skywalk sides, and ticket-gate flaps that swing open as she comes.
 */
export function station(ctx: GameCtx) {
  // Blockers live on one kinematic body that never moves: the character controller still collides
  // with it, but the camera's ray and her ground and ledge probes only see static (fixed) bodies,
  // so the camera never bumps into these and she can't climb or stand on them.
  const body = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  for (const b of BLOCKERS)
    ctx.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid((b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2, (b.z1 - b.z0) / 2).setTranslation(
        (b.x0 + b.x1) / 2,
        (b.y0 + b.y1) / 2,
        (b.z0 + b.z1) / 2,
      ),
      body,
    );

  // Glass panes in the screens (their frames are the plan's rails).
  const glass = new THREE.MeshStandardMaterial({
    color: "#bfe3ea",
    roughness: 0.1,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  // One mesh for all of them: transparent meshes aren't merged by the static baking.
  const panes = SCREENS.map((b) => {
    const h = b.y1 - b.y0 - 0.12;
    return new THREE.BoxGeometry(Math.max(0.02, b.x1 - b.x0 - 0.06), h, Math.max(0.02, b.z1 - b.z0 - 0.06)).translate(
      (b.x0 + b.x1) / 2,
      b.y0 + 0.05 + h / 2,
      (b.z0 + b.z1) / 2,
    );
  });
  const mesh = part(ctx.scene, mergeGeometries(panes)!, glass, 0, 0, 0, { shadow: false });
  mesh.renderOrder = 1;

  // Ticket-gate flaps: two per lane, hinged on the housings, open while she's near the lane.
  const flapMat = mat("#d8452f", { rough: 0.5 });
  const x = (GATE.x0 + GATE.x1) / 2;
  const lanes = GATE_LANES.map((l) => {
    const w = (l.z1 - l.z0) / 2 - 0.02;
    const flaps = [
      { z: l.z0, s: 1 },
      { z: l.z1, s: -1 },
    ].map(({ z, s }) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, LAND_Y + 0.62, z);
      pivot.userData.dynamic = true;
      part(pivot, geo.box(0.04, 0.32, w), flapMat, 0, 0, (s * w) / 2, { shadow: false });
      ctx.scene.add(pivot);
      return { pivot, s };
    });
    return { flaps, z: (l.z0 + l.z1) / 2, open: 0, was: false };
  });
  ctx.updaters.push((dt) => {
    for (const l of lanes) {
      const near = ctx.company.some(
        (p) => Math.abs(p.x - x) < 1.3 && Math.abs(p.z - l.z) < 0.45 && Math.abs(p.y - LAND_Y) < 1,
      );
      if (near && !l.was) {
        ctx.sfx.tone(1320, 0.09, { vol: 0.08, type: "square" });
        ctx.sfx.tone(1760, 0.12, { vol: 0.06, type: "square", delay: 0.1 });
      }
      l.was = near;
      l.open = damp(l.open, near ? 1 : 0, near ? 14 : 4, dt);
      // Flaps fold back toward the up-stairs side as they open.
      for (const f of l.flaps) f.pivot.rotation.y = f.s * l.open * (Math.PI / 2) * 0.95;
    }
  });
}
