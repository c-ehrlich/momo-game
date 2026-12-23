import * as THREE from "three";
import { t } from "../../../i18n";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { PLAIN_USE } from "../../items";
import { QuestGiver } from "../../quests/giver";
import {
  catPhoto,
  foldedClothes,
  onigiri,
  passportBook,
  rollingSuitcase,
  suitcase,
  teddy,
  toothbrush,
  toyBall,
} from "../../quests/models";
import { questPickup } from "../../quests/pickup";
import { subjectOn } from "../../snaps";
import { Flow, Npc } from "./field/flow";
import { ENGAWA, FLOOR, HOUSE, inRect, type Shell } from "./shell";

/** Her suitcase, open on her bedroom floor, and where Mama waits beside it. */
const SUITCASE = new THREE.Vector3(5.15, FLOOR, -2.05);
const MAMA_SPOT = { pos: new THREE.Vector3(5.95, FLOOR, -2.6), yaw: -Math.PI * 0.62 };
/** Where Mama is once she has waved her off (back home after the trip): by the kotatsu. */
const MAMA_HOME = { pos: new THREE.Vector3(2.6, FLOOR, 2.7), yaw: Math.PI * 0.85 };

/** What she can choose to take along (`packing.fun`), and how each looks in the suitcase. */
const FUN = { teddy, onigiri, catPhoto, ball: toyBall } as const;
type Fun = keyof typeof FUN;

/**
 * Ways through the house and garden for Mama, who walks straight from one to the next: the field,
 * the gap in the garden fence, the front path, the genkan, along the living room (with the
 * kitchen, the bathroom and the veranda off it) to her bedroom.
 */
const WAY = {
  field: new THREE.Vector3(-10.5, 0, 4.8),
  gap: new THREE.Vector3(-7.0, 0, 4.8),
  path: new THREE.Vector3(-5.25, 0, 5.4),
  doma: new THREE.Vector3(-5.25, 0, 2.6),
  genkan: new THREE.Vector3(-5.25, FLOOR, 0.6),
  livW: new THREE.Vector3(-2.6, FLOOR, 0.5),
  kitchen: new THREE.Vector3(-2.75, FLOOR, -1.5),
  livM: new THREE.Vector3(-0.2, FLOOR, 0.5),
  bath: new THREE.Vector3(-0.2, FLOOR, -1.6),
  livS: new THREE.Vector3(-0.4, FLOOR, 2.9),
  engawa: new THREE.Vector3(-0.4, FLOOR, 4.05),
  garden: new THREE.Vector3(-0.4, 0, 6.2),
  livE: new THREE.Vector3(4.9, FLOOR, 0.5),
  bedroom: new THREE.Vector3(4.9, FLOOR, -1.3),
  suitcase: MAMA_SPOT.pos,
} as const;
type Way = keyof typeof WAY;
const LINKS: [Way, Way][] = [
  ["field", "gap"],
  ["gap", "path"],
  ["path", "doma"],
  ["doma", "genkan"],
  ["genkan", "livW"],
  ["livW", "kitchen"],
  ["livW", "livM"],
  ["livM", "bath"],
  ["livM", "livS"],
  ["livS", "engawa"],
  ["engawa", "garden"],
  ["garden", "path"],
  ["livM", "livE"],
  ["livE", "bedroom"],
  ["bedroom", "suitcase"],
];

/** The ways from the one nearest `from` to `to`. */
function route(from: THREE.Vector3, to: Way): THREE.Vector3[] {
  const names = Object.keys(WAY) as Way[];
  const start = names.reduce((a, b) => (WAY[a].distanceTo(from) <= WAY[b].distanceTo(from) ? a : b));
  const back = new Map<Way, Way | null>([[start, null]]);
  const queue: Way[] = [start];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === to) break;
    for (const [a, b] of LINKS) {
      const n = a === at ? b : b === at ? a : null;
      if (n && !back.has(n)) {
        back.set(n, at);
        queue.push(n);
      }
    }
  }
  const out: THREE.Vector3[] = [];
  for (let w: Way | null | undefined = to; w; w = back.get(w)) out.unshift(WAY[w]);
  return out;
}

const indoors = (p: THREE.Vector3) => p.y > FLOOR - 0.12 && (inRect(HOUSE, p.x, p.z) || inRect(ENGAWA, p.x, p.z));

/**
 * Mama's Packing for a Trip, the house's part (the quest is `game/quests/packing.ts`, the lines
 * `game/talk/packing.ts`; Konan has the station, `worlds/japan/trip.ts`):
 *
 * 1. Once Baba's dinner and Jiji's scarecrow are both done (right then, or the next time she's
 *    home), Mama walks over to her and offers a trip, then leads the way to her bedroom, where her
 *    suitcase is open on the floor.
 * 2. She brings her toothbrush (the bathroom sink), clothes (in front of her closet) and passport
 *    (on the kotatsu), and picks one thing she likes at the suitcase; each shows up in it.
 * 3. All packed: the lid shuts, Mama takes the suitcase and walks with her (`followLeader`) out
 *    through the garden gate to Konan station.
 *
 * Afterwards Mama is in the living room, by the kotatsu; then this returns her (null before).
 */
export function packing(ctx: GameCtx, shell: Shell, bounds: (p: THREE.Vector3) => void): Npc | null {
  void shell;
  const { quests, story, sfx } = ctx;
  const flow = new Flow(ctx);
  const state = () => quests.state("packing");
  const st0 = state();
  if (!st0.open) {
    // Not yet: watch for the moment it opens (the last of dinner and the scarecrow, done here).
    let armed = true;
    ctx.updaters.push(() => {
      if (armed && state().open) {
        armed = false;
        packing(ctx, shell, bounds);
      }
    });
    return null;
  }
  // On the way to the station or waving her off: Konan has Mama now.
  if (st0.step === 2 && !st0.done) return null;

  // --- Mama ---
  const def = personById("mama")!;
  const start = !st0.asked ? offstage(ctx.playerPos) : st0.done ? MAMA_HOME : st0.step === 0 ? MAMA_SPOT : null;
  const mama = new Npc(
    ctx,
    buildPerson(def.look, def.outfits[0]),
    start?.pos ?? ctx.playerPos.clone().add(new THREE.Vector3(-0.9, 0, 0.6)),
    start?.yaw ?? 0,
    bounds,
  );
  subjectOn(ctx, "mama", mama.player.avatar.root, 0.55, new THREE.Vector3(0, 1.5, 0));
  ctx.updaters.push(() => mama.player.setFeet(indoors(mama.pos) ? "socks" : "shoes"));
  /** She's on her way to her (the offer), or leading her to her room. */
  let walking = !st0.asked;
  let packed = false;

  // --- The suitcase, open on her bedroom floor, filling up ---
  const box = suitcase();
  box.scale.setScalar(1.2);
  box.position.copy(SUITCASE);
  box.rotation.y = 0.35;
  box.userData.dynamic = true;
  ctx.scene.add(box);
  ctx.physics.box(SUITCASE.x, FLOOR + 0.1, SUITCASE.z, 0.36, 0.1, 0.26);
  const lid = box.getObjectByName("lid")!;
  const inside = {
    toothbrush: tuck(box, toothbrush(), -0.17, 0.1, 0.08, 0.5),
    clothes: tuck(box, foldedClothes(), 0.12, 0.1, -0.06, 0),
    passport: tuck(box, passportBook(), -0.16, 0.1, -0.1, 0.3, -Math.PI / 2 + 0.3),
  };
  const funModels = Object.fromEntries(
    (Object.keys(FUN) as Fun[]).map((k) => [k, tuck(box, FUN[k](), 0.05, 0.12, 0.08, -0.4)]),
  ) as Record<Fun, THREE.Object3D>;
  const syncCase = () => {
    const s = state();
    for (const k of ["toothbrush", "clothes", "passport"] as const) inside[k].visible = s.has(k);
    const fun = quests.remembered("packing", "fun") as Fun | undefined;
    for (const k of Object.keys(funModels) as Fun[]) funModels[k].visible = s.has("fun") && k === fun;
    box.visible = s.step === 0;
  };
  syncCase();

  // --- Where her things are ---
  const brush = toothbrush();
  brush.position.set(-1.72, FLOOR + 0.73, -1.62);
  brush.rotation.set(0, -Math.PI / 2, 0);
  ctx.scene.add(brush);
  questPickup(ctx, "packing", "toothbrush", {
    pos: new THREE.Vector3(-1.05, FLOOR, -1.6),
    model: brush,
    radius: 0.8,
    priority: 1,
  });
  const clothes = foldedClothes();
  clothes.scale.setScalar(1.3);
  clothes.position.set(3.25, FLOOR + 0.04, -2.6);
  clothes.rotation.y = Math.PI / 2;
  ctx.scene.add(clothes);
  questPickup(ctx, "packing", "clothes", {
    pos: new THREE.Vector3(3.6, FLOOR, -2.5),
    model: clothes,
    radius: 0.85,
    priority: 1,
  });
  const passport = passportBook();
  passport.position.set(0.62, FLOOR + 0.36, 1.32);
  passport.rotation.set(Math.PI / 2 - 0.3, 0, 0.4);
  ctx.scene.add(passport);
  questPickup(ctx, "packing", "passport", {
    pos: new THREE.Vector3(0.2, FLOOR, 0.65),
    model: passport,
    radius: 0.95,
    priority: 1,
  });

  // --- Mama gives the quest; the suitcase takes what she brings ---
  const giver = new QuestGiver(ctx, "packing", mama, {
    busy: () => walking,
    drops: [{ spot: "suitcase", pos: () => SUITCASE, lift: 1.0, radius: 1.15 }],
    onDone: (thing) => {
      syncCase();
      if (thing !== "ticket" && thing !== "photo") {
        sfx.pop();
        for (let i = 0; i < 12; i++)
          ctx.fx.sparkle.spawn(
            SUITCASE.clone().setY(FLOOR + 0.35),
            new THREE.Vector3((Math.random() - 0.5) * 1.4, 1 + Math.random(), (Math.random() - 0.5) * 1.4),
            { life: 0.8, size: 0.05, grav: 3, color: i % 2 ? "#ff9fb8" : "#ffd166" },
          );
      }
      if (state().step === 1) void flow.until(() => !giver.busy, 60).then(() => void leave());
    },
  });

  // Choosing her own thing: at the suitcase, pictures only.
  ctx.interactables.push({
    pos: () => SUITCASE,
    radius: 1.15,
    icon: "🎁",
    label: t("act.take"),
    priority: 2,
    enabled: () => {
      const s = state();
      return s.asked && s.missing.some((x) => x.id === "fun") && ctx.held().kind === "none" && !giver.busy;
    },
    act: () =>
      void (async () => {
        giver.busy = true;
        const fun = await quests.pickPicture((Object.keys(FUN) as Fun[]).map((k) => ({ id: k, pic: k })));
        quests.remember("packing", "fun", fun);
        giver.busy = false;
        await giver.complete("fun");
      })(),
    onUse: PLAIN_USE,
  });

  // --- Mama comes over by herself, then leads the way to the suitcase ---
  const lead = async () => {
    walking = true;
    mama.say(["🧳", "👉"], Infinity);
    for (const p of route(mama.pos, "suitcase")) {
      const there = await Promise.race([mama.walkTo(p, 0).then(() => true), flow.sleep(5).then(() => false)]);
      if (!there) mama.player.teleport(p.x, p.y, p.z);
      // She waits for her to keep up.
      await flow.until(() => mama.pos.distanceTo(ctx.playerPos) < 6, 20);
    }
    await mama.face(MAMA_SPOT.yaw);
    walking = false;
    giver.refresh(true);
    // When she comes in, Mama shows her the suitcase.
    await flow.until(() => SUITCASE.distanceTo(ctx.playerPos) < 2.4 && story.free, Infinity);
    giver.busy = true;
    mama.player.play(CLIPS.wave, { loops: 1 });
    await ctx.talk("packing.room", { cast: { mama: mama.player } });
    giver.busy = false;
  };
  if (!st0.asked) {
    void (async () => {
      // A quiet moment first (not in the middle of a conversation or a scene).
      await flow.until(() => story.free, Infinity);
      await flow.sleep(1.2);
      await flow.until(() => story.free, Infinity);
      const from = offstage(ctx.playerPos);
      mama.player.teleport(from.pos.x, from.pos.y, from.pos.z);
      for (let i = 0; i < 3 && mama.pos.distanceTo(ctx.playerPos) > 1.6; i++) {
        const me = ctx.playerPos.clone();
        const to = me.clone().add(mama.pos.clone().sub(me).setY(0).normalize().multiplyScalar(1.3));
        const there = await Promise.race([
          mama.walkTo(to, Math.atan2(me.x - to.x, me.z - to.z)).then(() => true),
          flow.sleep(4).then(() => false),
        ]);
        if (!there) mama.player.teleport(to.x, me.y, to.z);
      }
      await mama.faceTo(ctx.playerPos);
      await flow.until(() => story.free, Infinity);
      walking = false;
      await giver.hello();
      void lead();
    })();
  }

  /** All packed: the lid shuts, Mama takes the suitcase and comes along. */
  const leave = async () => {
    if (packed) return;
    packed = true;
    const k = { v: 0 };
    ctx.updaters.push((dt) => {
      k.v = Math.min(1, k.v + dt * 2.5);
      lid.rotation.x = -0.25 + k.v * (Math.PI / 2 + 0.25);
    });
    sfx.tone(300, 0.12, { vol: 0.08, type: "triangle", delay: 0.35 });
    await flow.sleep(0.6);
    box.visible = false;
    follow();
  };
  /** Mama with the suitcase rolling beside her, following her. */
  const follow = () => {
    const roll = rollingSuitcase();
    roll.scale.setScalar(0.85);
    roll.position.set(0.42, 0, -0.12);
    mama.player.avatar.root.add(roll);
    mama.quiet();
    // (Her player is made after the level builds.)
    void flow
      .until(() => !!ctx.player?.(), 30)
      .then(() => {
        const me = ctx.player?.();
        if (me) mama.followLeader(me, { slot: [0.95, -0.6] });
      });
  };
  if (st0.step === 1) follow();

  const w = window as unknown as { __packing?: Record<string, unknown> };
  w.__packing = { mama, giver, state: () => state() };
  return st0.done ? mama : null;
}

/** Put a model in the suitcase. */
function tuck(box: THREE.Object3D, o: THREE.Object3D, x: number, y: number, z: number, ry: number, rx = 0) {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, 0);
  box.add(o);
  return o;
}

/**
 * Where Mama comes from when she walks over to her: a way through the house a few meters off,
 * toward the middle of the house (out of a doorway, more or less).
 */
function offstage(p: THREE.Vector3): { pos: THREE.Vector3; yaw: number } {
  let best = WAY.livM;
  let bd = Infinity;
  for (const w of Object.values(WAY)) {
    const d = w.distanceTo(p);
    const score = Math.abs(d - 4);
    if (d > 2.5 && score < bd) {
      bd = score;
      best = w;
    }
  }
  return { pos: best.clone(), yaw: Math.atan2(p.x - best.x, p.z - best.z) };
}
