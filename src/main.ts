import "./style.css";
import * as THREE from "three";
import RAPIER from "@dimforge/rapier3d-compat";
import { createRenderer } from "./engine/renderer";
import { Input } from "./engine/input";
import { FollowCamera } from "./engine/camera";
import { Sfx } from "./engine/audio";
import { Physics } from "./engine/physics";
import { Particles, heartGeometry } from "./engine/particles";
import { Instancer, bakeStatic } from "./engine/kit";
import { Hud } from "./ui/hud";
import type { GameCtx, Interactable } from "./game/context";
import { buildWorld, BOUNDS_R } from "./game/world";
import { Player } from "./game/player";
import { DEFAULT_AVATAR } from "./game/avatar";
import { Cat, PigeonFlock, Butterflies } from "./game/critters";
import { Pickup, OMIYAGE } from "./game/pickups";

async function main() {
  await RAPIER.init();
  // Signs are drawn to canvas, so wait (briefly) for the Japanese font.
  await Promise.race([document.fonts.load('900 64px "Zen Maru Gothic"'), new Promise((r) => setTimeout(r, 1500))]);

  const canvas = document.getElementById("game") as HTMLCanvasElement;
  const hudRoot = document.getElementById("hud")!;
  const { renderer, scene, camera, follow } = createRenderer(canvas);
  const physics = new Physics();
  const sfx = new Sfx();
  const input = new Input(canvas, hudRoot);
  const hud = new Hud(hudRoot, input, sfx);

  const fx = {
    dust: new Particles(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1 }), 120),
    sparkle: new Particles(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 200),
    hearts: new Particles(heartGeometry(), new THREE.MeshBasicMaterial({ color: "#ffffff" }), 40, camera),
  };
  for (const p of Object.values(fx)) scene.add(p.mesh);

  const ctx: GameCtx = {
    scene,
    physics,
    inst: new Instancer(),
    fx,
    sfx,
    hud,
    interactables: [],
    updaters: [],
    dynamics: [],
    blocked: [],
    playerPos: new THREE.Vector3(),
    playerVel: new THREE.Vector3(),
  };

  // --- Progress (in memory for now) ---
  let gifts = 0;
  let stamps = 0;
  const STAMP_TOTAL = 1;
  const onStamp = () => {
    stamps++;
    hud.stamp("スタート", "えき");
    setTimeout(() => hud.setCounts(gifts, OMIYAGE.length, stamps, STAMP_TOTAL, "stamp"), 800);
    return true;
  };

  const world = buildWorld(ctx, onStamp);
  const baked = bakeStatic(scene);
  console.info(`static batching: ${baked.before} meshes -> ${baked.after}`);
  hud.setCounts(0, OMIYAGE.length, 0, STAMP_TOTAL);

  const pickups = world.omiyageSpots.map(
    (pos, i) =>
      new Pickup(ctx, pos, OMIYAGE[i % OMIYAGE.length], (p) => {
        gifts++;
        hud.setCounts(gifts, OMIYAGE.length, stamps, STAMP_TOTAL, "gift");
        hud.toast("おみやげ ゲット！", p.info.name);
      }),
  );
  const cats = world.cats.map((home, i) => new Cat(ctx, home, i));
  const pigeons = new PigeonFlock(ctx, world.pigeons, 9);
  const butterflies = new Butterflies(ctx, world.butterflies);

  const player = new Player(physics, scene, DEFAULT_AVATAR, world.spawn, fx, sfx);
  const cam = new FollowCamera(camera);
  cam.yaw = world.spawnYaw;
  player.yaw = Math.PI / 2;
  cam.snap(world.spawn);

  // Let physics settle (balls, etc.) before the first frame.
  physics.step(1 / 60);

  const nearest = (): Interactable | null => {
    let best: Interactable | null = null;
    let bestD = Infinity;
    const p = player.pos;
    for (const it of ctx.interactables) {
      if (!it.enabled()) continue;
      const q = it.pos();
      if (Math.abs(q.y - p.y) > 1.2) continue;
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < it.radius && d < bestD) {
        best = it;
        bestD = d;
      }
    }
    return best;
  };

  const castCam = (o: THREE.Vector3, d: THREE.Vector3, max: number) => physics.castStatic(o, d, max);

  let started = false;
  void hud.waitForStart().then(() => {
    started = true;
    input.enabled = true;
  });

  const timer = new THREE.Timer();
  let fpsT = 0;
  let frames = 0;
  const tick = (now: number) => {
    timer.update(now);
    const dt = Math.min(timer.getDelta(), 1 / 30);
    const t = timer.getElapsed();
    const presses = input.consume();

    // input.move is zeroed until the title screen is dismissed, so she just stands there.
    player.update(dt, input.move, presses.jump, input.jumpHeld, cam.yaw, BOUNDS_R);
    physics.step(dt);
    player.animate(dt, t);
    ctx.playerPos.copy(player.pos);
    ctx.playerVel.copy(player.vel);

    for (const d of ctx.dynamics) {
      const tr = d.body.translation();
      const r = d.body.rotation();
      d.mesh.position.set(tr.x, tr.y, tr.z);
      d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
    }
    for (const c of cats) c.update(dt, t);
    pigeons.update(dt, t);
    butterflies.update(t);
    for (const p of pickups) p.update(dt, t);
    for (const u of ctx.updaters) u(dt, t);

    const it = started ? nearest() : null;
    hud.setAction(it);
    if (presses.action && it) it.act();

    if (!started) cam.yaw += dt * 0.08; // gentle idle orbit behind the title screen
    cam.update(dt, t, player.pos, player.vel, input.look, castCam);
    input.endFrame();
    follow(player.pos);
    fx.dust.update(dt);
    fx.sparkle.update(dt);
    fx.hearts.update(dt);

    renderer.render(scene, camera);

    frames++;
    fpsT += dt;
    if (fpsT > 0.5) {
      hud.debug(`${Math.round(frames / fpsT)} fps · ${renderer.info.render.calls} calls · ${Math.round(renderer.info.render.triangles / 1000)}k tris`);
      frames = 0;
      fpsT = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  // Handy for debugging from the console and for automated checks.
  Object.assign(window, { __game: { player, cam, input, hud, ctx, renderer, cats, pickups, progress: () => ({ gifts, stamps }) } });
}

void main();
