import * as THREE from "three";
import { RAPIER } from "../../../engine/physics";
import { addSolids } from "../../../engine/solids";
import { damp } from "../../../engine/kit";
import type { CameraZone } from "../../../engine/cameraZones";
import type { Surface } from "../../../engine/audio";
import { DUCK_SEAT, Repeats, duckFloat, poolDeck, poolDeckLayout, type CondoOpts, type Rect } from "../../kits/bangkok";
import type { GameCtx } from "../../context";
import { pictureBubble, shopkeeper } from "../../people";
import { press } from "../home/bits";
import type { DevSpot } from "../types";
import { t } from "../../../i18n";

/**
 * The pool deck on the condo's podium roof (#27), reached only by the glass lift (its middle stop,
 * see `interiors/condo.ts`). The kit's `poolDeck` brings the deck, the pools, the furniture and the
 * colliders; this adds what moves and what she can do there:
 *
 * - Wading: both pools are walkable basins (the main one knee to waist deep on her, steps at both
 *   ends; the kiddie pool ankle deep). In the water she wades slowly with the paddy sound, like in
 *   the canal, and every step sends rings across the surface and a splash up out of it.
 * - A big duck float drifting slowly round the main pool. She pushes it along by wading into it,
 *   and she can climb on (🦆): it carries her round, and any push on the stick puts her back in the
 *   water.
 * - Loungers to lie on, a bench in the sala, a juice counter with a vendor (🥭), and a little
 *   fountain that sprays in the kiddie pool while she's near.
 * - The squirt gun: water on the pools makes rings and splashes; on the duck, it bobs and spins away.
 * - Safety: tall invisible walls behind the glass (on a kinematic body: she can't climb them and the
 *   camera passes through), and a net that puts her back on the deck if she ever ends up beside it.
 * - Camera zones: one for the whole deck (a little higher and further), and one along the pool's
 *   street side that, while she stands still, turns to look across the pool at the Skytrain. The
 *   glass walls (and the lift shaft's) are on kinematic bodies, so they never pull the camera in.
 */
export function poolDeckLevel(ctx: GameCtx, at: { x: number; y: number; z: number }, opts: CondoOpts) {
  const P = poolDeckLayout({ ...opts, poolDeck: true });
  const Y = at.y + P.y;
  /** Deck space → world. */
  const wx = (x: number) => at.x + x;
  const wz = (z: number) => at.z + z;
  const world = (r: Rect): Rect => ({ x0: wx(r.x0), x1: wx(r.x1), z0: wz(r.z0), z1: wz(r.z1) });
  const west = world(P.west);
  const walk = world(P.walk);
  const pool = world(P.pool);
  const kiddie = world(P.kiddie);
  const pad = world(P.pad);
  const salaR: Rect = {
    x0: wx(P.sala.x - 1.4),
    x1: wx(P.sala.x + 1.4),
    z0: wz(P.sala.z - 1.4),
    z1: wz(P.sala.z + 1.4),
  };
  const inR = (r: Rect, x: number, z: number, m = 0) => x > r.x0 - m && x < r.x1 + m && z > r.z0 - m && z < r.z1 + m;
  const onDeck = (p: THREE.Vector3, m = 0) =>
    (inR(west, p.x, p.z, m) || inR(walk, p.x, p.z, m)) && p.y > Y - 0.8 && p.y < Y + 3.5;
  const waterY = Y + P.water;
  const kiddieY = Y + P.kiddieWater;

  // Its repeated parts come in fours and sixes here, so they bake with the world instead of instancing.
  const rep = new Repeats();
  const deck = poolDeck({ ...opts, poolDeck: true }, rep);
  rep.flushMerged(deck);
  deck.position.set(at.x, Y, at.z);
  ctx.scene.add(deck);
  addSolids(ctx.physics, deck);
  // The balustrade's tall walls: on a kinematic body, like the station's blockers.
  const walls = ctx.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
  for (const w of deck.userData.walls as { x: number; z: number; w: number; d: number }[])
    ctx.physics.world.createCollider(
      RAPIER.ColliderDesc.cuboid(w.w / 2, 2.4, w.d / 2).setTranslation(wx(w.x), Y + 2.3, wz(w.z)),
      walls,
    );

  // The tower's window bands stand proud of its faces: a thin strip in front of them at deck height
  // keeps the follow camera from stopping inside one (it stops short of the first thing it hits).
  const tw = { x0: walk.x0, z1: walk.z0 };
  ctx.physics.box(tw.x0 - 0.15, Y + 1.6, (west.z0 + tw.z1) / 2, 0.15, 1.6, (tw.z1 - west.z0) / 2);
  const liftX0 = wx(P.L.lift.x - P.L.lift.w / 2) - 0.3;
  ctx.physics.box((tw.x0 + liftX0) / 2, Y + 1.6, tw.z1 + 0.15, (liftX0 - tw.x0) / 2, 1.6, 0.15);

  // The tower's first balconies above the deck (floor 4: two on the street face, one on the west
  // face) have no colliders of their own: these keep the camera from rising onto them and looking
  // down through their floors. She can't jump that high.
  const L = P.L;
  const b4 = at.y + L.floorY(4);
  const TF = L.towerFront;
  const eastX0 = L.towerX + 0.45;
  const eastX1 = L.lift.x - L.lift.w / 2 - 0.35;
  const camBox = (x0: number, x1: number, z0: number, z1: number) =>
    ctx.physics.box(wx((x0 + x1) / 2), b4 + 0.55, wz((z0 + z1) / 2), (x1 - x0) / 2, 0.6, (z1 - z0) / 2);
  camBox(L.balcony.x - L.balcony.w / 2 + 0.2, L.balcony.x + L.balcony.w / 2 - 0.2, TF, TF + 1.35);
  camBox(eastX0, eastX1, TF, TF + 1.35);
  const tz = TF - L.towerD / 2 + 0.5;
  camBox(L.towerX0 - 1.25, L.towerX0, tz - 1.85, tz + 1.85);

  // --- Ripples: flat rings that spread and fade on the water ---
  const ringGeo = new THREE.RingGeometry(0.8, 1, 24).rotateX(-Math.PI / 2);
  const ripples = Array.from({ length: 12 }, () => {
    const m = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(ringGeo, m);
    mesh.visible = false;
    mesh.renderOrder = 2;
    mesh.userData.dynamic = true;
    ctx.scene.add(mesh);
    return { mesh, m, age: 1, life: 1, size: 1 };
  });
  let nextRipple = 0;
  const ripple = (x: number, y: number, z: number, size = 1) => {
    const r = ripples[nextRipple];
    nextRipple = (nextRipple + 1) % ripples.length;
    r.mesh.position.set(x, y + 0.01, z);
    r.age = 0;
    r.life = 0.9 + size * 0.4;
    r.size = size;
    r.mesh.visible = true;
  };
  const tmp = new THREE.Vector3();
  const tmpV = new THREE.Vector3();
  const splash = (x: number, y: number, z: number, n: number, strength: number) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.4 + Math.random() * 0.8) * strength;
      ctx.fx.dust.spawn(
        tmp.set(x + Math.cos(a) * 0.15, y + 0.03, z + Math.sin(a) * 0.15),
        tmpV.set(Math.cos(a) * sp, 1.4 + Math.random() * 1.6 * strength, Math.sin(a) * sp),
        { life: 0.55, size: 0.03 + Math.random() * 0.03, grav: 11, color: i % 3 ? "#d8f6fa" : "#ffffff" },
      );
    }
  };
  /** The water surface under (x, z), or null when that's not over a pool. */
  const waterAt = (x: number, z: number) => (inR(pool, x, z) ? waterY : inR(kiddie, x, z) ? kiddieY : null);

  // Wading: rings at every step, a splash up out of the water, a big one getting in.
  let wasIn = false;
  let stepT = 0;
  ctx.updaters.push((dt) => {
    for (const r of ripples) {
      if (!r.mesh.visible) continue;
      r.age += dt;
      const k = r.age / r.life;
      if (k >= 1) {
        r.mesh.visible = false;
        continue;
      }
      const s = (0.18 + k * 0.9) * r.size;
      r.mesh.scale.set(s, 1, s);
      r.m.opacity = 0.55 * (1 - k) * (1 - k);
    }
    const p = ctx.playerPos;
    const w = waterAt(p.x, p.z);
    const isIn = w !== null && p.y < w - 0.03 && !ctx.isSeated?.();
    const speed = Math.hypot(ctx.playerVel.x, ctx.playerVel.z);
    if (isIn && !wasIn) {
      ctx.sfx.splash(0.8);
      splash(p.x, w, p.z, 14, 1.2);
      ripple(p.x, w, p.z, 1.4);
    }
    wasIn = isIn;
    if (!isIn) return;
    stepT -= dt * (0.4 + speed);
    if (speed > 0.3 && stepT <= 0) {
      stepT = 0.9;
      ripple(p.x, w, p.z, 0.7 + speed * 0.15);
      splash(p.x, w, p.z, 4, 0.7);
    } else if (speed <= 0.3 && stepT <= -2.5) {
      // Standing still: a slow ring now and then round her legs.
      stepT = 0;
      ripple(p.x, w, p.z, 0.5);
    }
  });

  // --- The duck float ---
  const duck = duckFloat();
  duck.name = "duck-float";
  duck.userData.dynamic = true;
  ctx.scene.add(duck);
  const R = 0.7; // keeps this far from the pool's walls
  const dpos = new THREE.Vector2(pool.x0 + 2.6, (pool.z0 + pool.z1) / 2);
  const dvel = new THREE.Vector2(0.12, 0.05);
  let dyaw = 0.6;
  let spin = 0.08;
  let bobV = 0;
  let bob = 0;
  let riding = false;
  const seat = new THREE.Vector3();
  const duckPos = new THREE.Vector3();
  const drench = () => {
    bobV -= 1.4;
    spin += (Math.random() < 0.5 ? -1 : 1) * 1.6;
    const p = ctx.playerPos;
    tmp.set(dpos.x - p.x, 0, dpos.y - p.z).normalize();
    dvel.x += tmp.x * 0.6;
    dvel.y += tmp.z * 0.6;
    splash(dpos.x, waterY, dpos.y, 10, 1);
    ripple(dpos.x, waterY, dpos.y, 1.3);
    ctx.sfx.splash(0.4);
  };
  ctx.updaters.push((dt, time) => {
    const p = ctx.playerPos;
    if (riding && !ctx.isSeated?.()) riding = false;
    // A slow wander round the pool, faster when pushed; she pushes it by wading into it.
    const wander = time * 0.13;
    dvel.x += Math.cos(wander) * 0.04 * dt;
    dvel.y += Math.sin(wander * 1.3) * 0.04 * dt;
    if (!riding) {
      const dx = dpos.x - p.x;
      const dz = dpos.y - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 1.05 && d > 0.01 && Math.abs(p.y - waterY) < 1) {
        const push = (1.05 - d) * 3;
        dvel.x += (dx / d) * push * dt;
        dvel.y += (dz / d) * push * dt;
      }
    }
    const top = riding ? 0.18 : 0.9;
    const sp = dvel.length();
    if (sp > top) dvel.multiplyScalar(top / sp);
    dvel.multiplyScalar(Math.max(0, 1 - 0.25 * dt));
    if (sp < 0.05) dvel.multiplyScalar(0.05 / Math.max(sp, 1e-3));
    dpos.addScaledVector(dvel, dt);
    // Bounce softly off the walls.
    if (dpos.x < pool.x0 + R) ((dpos.x = pool.x0 + R), (dvel.x = Math.abs(dvel.x) * 0.6));
    if (dpos.x > pool.x1 - R) ((dpos.x = pool.x1 - R), (dvel.x = -Math.abs(dvel.x) * 0.6));
    if (dpos.y < pool.z0 + R) ((dpos.y = pool.z0 + R), (dvel.y = Math.abs(dvel.y) * 0.6));
    if (dpos.y > pool.z1 - R) ((dpos.y = pool.z1 - R), (dvel.y = -Math.abs(dvel.y) * 0.6));
    spin = damp(spin, 0.08 * Math.sign(spin || 1), 0.6, dt);
    dyaw += spin * dt;
    bobV += (-bob * 30 - bobV * 3) * dt;
    bob += bobV * dt;
    const y = waterY + Math.sin(time * 1.7) * 0.022 + bob * 0.12 - (riding ? 0.04 : 0);
    duck.position.set(dpos.x, y, dpos.y);
    duck.rotation.set(Math.sin(time * 1.3) * 0.04 + bob * 0.2, dyaw, Math.cos(time * 1.1) * 0.04);
    if (riding) {
      // She rides along: her body follows under the duck, so getting off leaves her right there.
      seat.set(dpos.x, y + DUCK_SEAT, dpos.y);
      ctx.movePlayer?.(dpos.x, Y + P.poolFloor, dpos.y);
      ctx.player?.().sit(seat, dyaw, "sit", true);
    }
  });
  ctx.interactables.push({
    onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
    pos: () => duckPos.set(dpos.x, waterY, dpos.y),
    radius: 1.35,
    icon: "🦆",
    label: t("act.ride"),
    enabled: () => !riding,
    act: () => {
      riding = true;
      dvel.multiplyScalar(0.3);
      bobV -= 0.8;
      seat.set(dpos.x, waterY + DUCK_SEAT, dpos.y);
      ctx.sitPlayer?.(seat, dyaw);
      ctx.sfx.splash(0.35);
      ripple(dpos.x, waterY, dpos.y, 1.2);
    },
  });
  ctx.targets.push({
    pos: () => duckPos.set(dpos.x, waterY + 0.3, dpos.y),
    radius: 0.8,
    onHit: { squirtGun: drench, snowball: drench },
  });

  // Water on the water: rings and a splash where it lands.
  const hitAt = (x: number, y: number, z: number) => () => {
    const ox = x + (Math.random() - 0.5) * 1.2;
    const oz = z + (Math.random() - 0.5) * 0.8;
    ripple(ox, y, oz, 1.1);
    splash(ox, y, oz, 6, 0.8);
    ctx.sfx.splash(0.25);
  };
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 4; i++)
    spots.push([pool.x0 + 1 + i * ((pool.x1 - pool.x0 - 2) / 3), waterY, (pool.z0 + pool.z1) / 2]);
  spots.push([(kiddie.x0 + kiddie.x1) / 2 - 0.8, kiddieY, (kiddie.z0 + kiddie.z1) / 2]);
  for (const [x, y, z] of spots) {
    const pos = new THREE.Vector3(x, y + 0.3, z);
    ctx.targets.push({ pos: () => pos, radius: 1.1, onHit: { squirtGun: hitAt(x, y, z), snowball: hitAt(x, y, z) } });
  }

  // --- Loungers, the sala's bench ---
  for (const l of P.loungers)
    press(
      ctx,
      new THREE.Vector3(wx(l.x), Y, wz(l.z + 1.32)),
      "😌",
      t("act.rest"),
      () => ctx.sitPlayer?.(new THREE.Vector3(wx(l.x), Y + 0.45, wz(l.z - 0.3)), 0, "lie"),
      { radius: 0.62, enabled: () => !ctx.isSeated?.() },
    );
  // Reachable from the front step as well as from inside.
  press(
    ctx,
    new THREE.Vector3(wx(P.sala.x), Y + 0.15, wz(P.sala.z + 0.9)),
    "🛖",
    t("act.sit"),
    () => ctx.sitPlayer?.(new THREE.Vector3(wx(P.salaSeat.x), Y + P.salaSeat.y, wz(P.salaSeat.z)), 0),
    { radius: 1.35, enabled: () => !ctx.isSeated?.() },
  );

  // --- Juice counter: a vendor behind it, a mango juice for her ---
  const cx = wx(P.counter.x);
  const cz = wz(P.counter.z);
  const vendor = shopkeeper(ctx, cx + 0.72, Y, cz, -Math.PI / 2, {
    shirt: C_SHIRT,
    apron: "#fff4e0",
    hat: "cap",
    hatColor: "#e8902c",
    skin: "#c98c62",
    hair: "#1f1a17",
  });
  // The vendor's spot behind the counter is his: closed off at both ends.
  ctx.physics.box(cx + 0.58, Y + 0.7, cz, 0.3, 0.7, 0.95);
  const bubble = pictureBubble(ctx, cx + 0.3, Y + 2.0, cz, ["🥭"]);
  const cup = new THREE.Group();
  cup.userData.dynamic = true;
  {
    const juice = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.045, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: "#ffa62b", roughness: 0.4 }),
    );
    juice.position.y = 0.09;
    const straw = new THREE.Mesh(
      new THREE.BoxGeometry(0.014, 0.2, 0.014),
      new THREE.MeshStandardMaterial({ color: "#e3689a" }),
    );
    straw.position.set(0.015, 0.22, 0);
    straw.rotation.z = 0.2;
    cup.add(juice, straw);
  }
  cup.visible = false;
  ctx.scene.add(cup);
  let cupT = 0;
  press(
    ctx,
    new THREE.Vector3(cx - 0.85, Y, cz),
    "🥭",
    t("act.buy"),
    () => {
      if (cupT > 0) return;
      vendor.wave();
      ctx.sfx.pop();
      cupT = 3.2;
      cup.visible = true;
    },
    { radius: 1.0 },
  );
  ctx.updaters.push((dt, time) => {
    const p = ctx.playerPos;
    bubble.visible = Math.hypot(p.x - cx, p.z - cz) < 6 && Math.abs(p.y - Y) < 2 && cupT <= 0;
    if (cupT <= 0) return;
    cupT -= dt;
    // Slid across the counter to her, then drunk: slurp, hearts, gone.
    const k = Math.min(1, (3.2 - cupT) / 0.5);
    cup.position.set(cx + 0.15 - k * 0.35, Y + 1.0, cz + 0.05);
    if (cupT < 1.6 && cupT + dt >= 1.6) {
      ctx.sfx.yum();
      for (let i = 0; i < 5; i++)
        ctx.fx.hearts.spawn(
          tmp.set(p.x, p.y + 1.3, p.z),
          tmpV.set((Math.random() - 0.5) * 0.6, 1, (Math.random() - 0.5) * 0.6),
          { life: 1, size: 0.1, color: "#ff9a2a" },
        );
    }
    cup.scale.setScalar(cupT < 1.6 ? Math.max(0.01, cupT / 1.6) : 1);
    cup.rotation.y = time;
    if (cupT <= 0) cup.visible = false;
  });

  // --- The kiddie pool's mushroom fountain sprays while she's near ---
  const fx = (kiddie.x0 + kiddie.x1) / 2;
  const fz = (kiddie.z0 + kiddie.z1) / 2;
  const capY = Y + P.kiddieFloor + 0.56;
  let sprayT = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    if (Math.hypot(p.x - fx, p.z - fz) > 9 || Math.abs(p.y - Y) > 4) return;
    sprayT -= dt;
    while (sprayT < 0) {
      sprayT += 0.03;
      const a = Math.random() * Math.PI * 2;
      ctx.fx.sparkle.spawn(
        tmp.set(fx, capY, fz),
        tmpV.set(Math.cos(a) * 1.1, 1.2 + Math.random() * 0.5, Math.sin(a) * 1.1),
        {
          life: 0.6,
          size: 0.035,
          grav: 7,
          color: "#c9f3ff",
        },
      );
    }
    if (Math.random() < dt * 3)
      ripple(fx + (Math.random() - 0.5) * 1.6, kiddieY, fz + (Math.random() - 0.5) * 1.6, 0.6);
  });

  // --- Safety net: anywhere beside the deck (over the edge, onto a neighbor's roof), back she goes ---
  const back = new THREE.Vector3(wx(P.walk.x0 + 3), Y, wz(-1.5));
  ctx.updaters.push(() => {
    const p = ctx.playerPos;
    const pl = ctx.player?.();
    if (pl?.carried || onDeck(p, 0.05)) return;
    const near = p.x > west.x0 - 4 && p.x < walk.x1 + 4 && p.z > west.z0 - 4 && p.z < west.z1 + 0.1;
    // The tower above the walkway is the condo's (its own net puts her in the lobby).
    const tower = p.x > walk.x0 && p.x < walk.x1 && p.z < walk.z0;
    if (near && !tower && p.y > Y - 4 && p.y < Y + 6) ctx.movePlayer?.(back.x, back.y, back.z);
  });

  // --- Camera ---
  const deckY = { y0: Y - 1, y1: Y + 3.5 };
  const zones: CameraZone[] = [
    {
      name: "pool deck",
      x0: west.x0,
      x1: walk.x1,
      z0: west.z0,
      z1: west.z1,
      ...deckY,
      priority: 1,
      frame: { distance: 5.6, pitch: 0.52 },
    },
    {
      // Along the pool's street side: turn round to look across the water at the Skytrain.
      name: "pool edge",
      x0: pool.x0 - 0.6,
      x1: pool.x1 + 0.4,
      z0: pool.z1 - 1.5,
      z1: west.z1,
      ...deckY,
      priority: 2,
      frame: { distance: 5.6, pitch: 0.52, look: { yaw: Math.PI, pitch: 0.12, height: 1.5, zoom: 1.3, after: 0.8 } },
    },
    // The vendor only draws from where the deck can be seen.
    { name: "pool deck near", x0: 18, x1: 52, y0: Y - 1.5, y1: Y + 16, z0: -10, z1: 20, show: [vendor.root] },
  ];

  // Dev panel spots (`yaw` is the way she faces).
  const spotsOut: DevSpot[] = [
    {
      name: "Pool deck",
      x: back.x,
      y: Y,
      z: back.z,
      yaw: -Math.PI / 2,
      cam: [wx(5), Y + 4.5, wz(1)],
      target: [wx(-5), Y, wz(-4)],
    },
    {
      name: "Pool edge",
      x: wx(-5),
      y: Y,
      z: pool.z1 + 0.12,
      yaw: 0,
      cam: [wx(-5.5), Y + 2.2, wz(-5)],
      target: [wx(-5), Y + 1.5, wz(4)],
    },
    { name: "Float", x: dpos.x + 1.1, y: Y + P.poolFloor, z: dpos.y, yaw: -Math.PI / 2 },
    { name: "Sala", x: wx(P.sala.x), y: Y, z: wz(P.sala.z + 2.4), yaw: Math.PI },
  ];

  /** Footstep sound on the deck: wading in the pools, wood on the teak pad and in the sala. */
  const surfaceAt = (x: number, z: number, y: number): Surface | null => {
    if (!onDeck(tmp.set(x, y, z))) return null;
    const w = waterAt(x, z);
    if (w !== null && y < w + 0.1) return "paddy";
    if (inR(pad, x, z) || inR(salaR, x, z)) return "wood";
    return "stone";
  };

  return { zones, spots: spotsOut, surfaceAt, deckY: Y, onDeck };
}

const C_SHIRT = "#3e8a7c";
