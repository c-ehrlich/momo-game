import * as THREE from "three";
import { clip } from "../../../../engine/anim/clip";
import { geo, glows, group, mat, part } from "../../../../engine/kit";
import { t } from "../../../../i18n";
import { CLIPS } from "../../../anim/clips";
import type { GameCtx } from "../../../context";
import { PLAIN_USE } from "../../../items";
import type { Player } from "../../../player";
import { CANDIES, goldfish, type Candy } from "../../../quests/models";
import { hearts, sparkles, tween, v3 } from "../../vienna/quests/stage";
import type { Flow } from "../../home/field/flow";
import { FRONT, STALLS, TUB, type Grounds } from "./grounds";

/**
 * The three stalls: goldfish, rings and candy. None can be lost. She steps up to the counter and the
 * camera leans in; then there's only the big button. A scoop that misses brings the fish closer, and
 * every ring lands on the prize that's lit when she throws.
 */

export type Stall = "fish" | "rings" | "candy";

export interface GamesHost {
  ctx: GameCtx;
  flow: Flow;
  grounds: Grounds;
  /** The stalls are open and nothing else is going on. */
  open: () => boolean;
  /** A game starts (true) or is over: nothing else should start meanwhile. */
  busy: (on: boolean) => void;
  /** Whoever stands at the stall is happy for her. */
  cheer: (at: Stall) => void;
  /** She did it (the quest hears it; on later visits it's just fun). */
  won: (at: Stall) => Promise<void>;
}

const throwRing = clip("throwRing", (b) => {
  b.keys("armR.rx", [0, 0], [0.16, 0.7, "out"], [0.32, -2.2, "outBack"], [0.7, 0, "inOut"]);
  b.keys("smile", [0.2, 0], [0.4, 1], [0.9, 1], [1.1, 0]);
  b.event(0.28, "throw");
});

export function games(h: GamesHost) {
  const { ctx, flow, grounds } = h;
  const { story, sfx } = ctx;

  /** She steps up to the stall, the camera leans in, `play` runs, and everyone lets go again. */
  const at = async (
    stall: Stall,
    cam: { at: THREE.Vector3; pitch: number; zoom: number; yaw?: number },
    play: (me: Player) => Promise<void>,
  ) => {
    const me = ctx.player?.();
    if (!me || !h.open()) return;
    h.busy(true);
    story.cutscene(true);
    const s = STALLS[stall];
    const pos = v3(s.x, 0, s.z - FRONT);
    me.direct({ pos, yaw: 0 });
    ctx.stageCamera?.({ yaw: Math.PI + (cam.yaw ?? 0), at: cam.at, pitch: cam.pitch, zoom: cam.zoom });
    await flow.until(() => Math.hypot(me.pos.x - pos.x, me.pos.z - pos.z) < 0.1, 1.6);
    await flow.sleep(0.35);
    await play(me);
    me.pose = null;
    ctx.stageCamera?.(null);
    me.direct(null);
    await h.won(stall);
    story.cutscene(false);
    h.busy(false);
  };

  const button = (stall: Stall, icon: string, label: string, act: () => void) => {
    const s = STALLS[stall];
    const pos = v3(s.x, 0, s.z - FRONT);
    ctx.interactables.push({
      pos: () => pos,
      radius: 1.5,
      icon,
      label,
      priority: 1,
      enabled: h.open,
      act,
      onUse: PLAIN_USE,
    });
  };

  const fish = pond(ctx, grounds);
  button(
    "fish",
    "🐟",
    t("act.scoop"),
    () => void at("fish", { at: v3(TUB.x, -0.15, TUB.z - 0.12), pitch: 0.8, zoom: 0.36 }, (me) => fish.play(me, h)),
  );

  const rings = hoopla(ctx, grounds);
  button(
    "rings",
    "⭕",
    t("act.throw"),
    () =>
      void at(
        "rings",
        { at: v3(STALLS.rings.x, 0.35, STALLS.rings.z - 0.5), pitch: 0.34, zoom: 0.62, yaw: 0.24 },
        (me) => rings.play(me, h),
      ),
  );

  button(
    "candy",
    "🍎",
    t("act.candy"),
    () =>
      void at(
        "candy",
        { at: v3(STALLS.candy.x, 0.2, STALLS.candy.z - 0.9), pitch: 0.24, zoom: 0.56, yaw: 0.35 },
        async (me) => {
          grounds.keepers.candy.wave();
          const pick = (await ctx.quests.pickPicture(CANDIES.map((id) => ({ id, pic: id })))) as Candy;
          ctx.quests.remember("festival", "candy", pick);
          ctx.hold({ kind: "thing", quest: "festival", thing: pick });
          sfx.pickup();
          grounds.keepers.candy.wave();
          await flow.sleep(0.6);
          // Chomp.
          sfx.yum();
          hearts(ctx, me.pos.clone().setY(1.2), 4);
          me.play(CLIPS.cheer, { loops: 1 });
          h.cheer("candy");
          await flow.sleep(1.1);
        },
      ),
  );
}

// --- Goldfish ------------------------------------------------------------------------------------

interface Swimmer {
  g: THREE.Group;
  tail: THREE.Object3D;
  to: THREE.Vector3;
  yaw: number;
  speed: number;
  /** Being scooped: not swimming. */
  up: boolean;
  phase: number;
}

const NEED = 3;

/** The tub: fish that wander about, and the paper net. */
function pond(ctx: GameCtx, grounds: Grounds) {
  const { sfx, story } = ctx;
  const depth = TUB.y - 0.045;
  const spot = () =>
    v3(TUB.x + (Math.random() - 0.5) * (TUB.w - 0.25), depth, TUB.z + (Math.random() - 0.5) * (TUB.d - 0.25));
  const fish = ["#ff6a3d", "#ff6a3d", "#ffffff", "#ff8a3d", "#2f2a35", "#ff5a45", "#ffb347", "#ffffff"].map(
    (c, i): Swimmer => {
      const m = goldfish(c, c === "#ffffff" ? "#ff8a5c" : c === "#2f2a35" ? "#5a5266" : undefined);
      m.scale.setScalar(1.75);
      m.position.copy(spot());
      grounds.near.add(m);
      return { g: m, tail: m.getObjectByName("tail")!, to: spot(), yaw: 0, speed: 0.2, up: false, phase: i * 1.7 };
    },
  );

  // The net: paper in a pink hoop, with a handle toward her. And her bowl on the tub's edge.
  const net = group(grounds.root, TUB.x, 0, TUB.z);
  net.visible = false;
  part(net, geo.torus(0.125, 0.012), mat("#ff8fb0", { rough: 0.5 }), 0, 0, 0, { rx: Math.PI / 2, shadow: false });
  const paper = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  part(net, new THREE.CircleGeometry(0.12, 20), paper, 0, 0, 0, { rx: -Math.PI / 2, shadow: false });
  part(net, geo.cyl(0.013, 0.016, 0.24, 8), mat("#ff8fb0", { rough: 0.5 }), 0, 0.03, -0.235, {
    rx: Math.PI / 2 + 0.25,
    shadow: false,
  });
  const bowl = group(grounds.root, TUB.x + 0.62, TUB.y + 0.11, TUB.z - TUB.d / 2 + 0.06);
  bowl.visible = false;
  part(bowl, geo.cyl(0.17, 0.11, 0.12, 18), mat("#fffaf0", { rough: 0.4 }), 0, 0, 0, { shadow: false });
  part(bowl, geo.cyl(0.155, 0.155, 0.01, 18), mat("#8fdcf0", { rough: 0.2 }), 0, 0.056, 0, { shadow: false });

  /** The net's place: fish are drawn to it while she plays. */
  const under = v3(TUB.x + 0.05, depth, TUB.z - 0.05);
  let playing = false;
  /** Who's coming to the net now. */
  let lure: Swimmer | null = null;
  let lureT = 0;
  let misses = 0;

  ctx.updaters.push((dt, time) => {
    if (!grounds.root.visible) return;
    if (playing) {
      lureT -= dt;
      if (!lure || lure.up || lureT <= 0) {
        // The next one swims under the net, dawdles there a while, and wanders off.
        const free = fish.filter((f) => !f.up && f !== lure);
        free.sort((a, b) => a.g.position.distanceTo(under) - b.g.position.distanceTo(under));
        lure = free[misses > 0 ? 0 : Math.min(1, free.length - 1)] ?? null;
        lureT = 3 + misses;
      }
      lure?.to.copy(under);
    }
    for (const f of fish) {
      if (f.up) continue;
      const p = f.g.position;
      const dx = f.to.x - p.x;
      const dz = f.to.z - p.z;
      const d = Math.hypot(dx, dz);
      const lured = playing && f === lure;
      if (d < 0.07 && !lured) {
        f.to.copy(spot());
        f.speed = 0.1 + Math.random() * 0.22;
      }
      const want = lured ? Math.min(0.55, 0.06 + d * 1.1) : f.speed;
      const go = lured && d < 0.05 ? 0 : want;
      const yaw = Math.atan2(dx, dz);
      f.yaw += Math.atan2(Math.sin(yaw - f.yaw), Math.cos(yaw - f.yaw)) * (1 - Math.exp(-4 * dt));
      if (go > 0) {
        p.x += Math.sin(f.yaw) * go * dt * 0.6 + (dx / d) * go * dt * 0.4;
        p.z += Math.cos(f.yaw) * go * dt * 0.6 + (dz / d) * go * dt * 0.4;
      }
      p.x = THREE.MathUtils.clamp(p.x, TUB.x - TUB.w / 2 + 0.1, TUB.x + TUB.w / 2 - 0.1);
      p.z = THREE.MathUtils.clamp(p.z, TUB.z - TUB.d / 2 + 0.09, TUB.z + TUB.d / 2 - 0.09);
      p.y = depth + Math.sin(time * 1.4 + f.phase) * 0.008;
      const wag = Math.sin(time * (7 + go * 26) + f.phase);
      f.g.rotation.y = f.yaw + wag * 0.09;
      f.tail.rotation.y = wag * 0.55;
    }
  });

  const play = async (me: Player, h: GamesHost) => {
    const got: Swimmer[] = [];
    playing = true;
    misses = 0;
    lure = null;
    net.visible = bowl.visible = true;
    const rest = TUB.y + 0.26;
    net.position.set(under.x, rest, under.z);
    me.pose = (rig) => {
      rig.reach.R.target.set(net.position.x, net.position.y + 0.06, net.position.z - 0.35);
      rig.set("reachR", 1);
      rig.lookAt.copy(under);
      rig.set("look", 0.8);
    };
    while (got.length < NEED) {
      await story.promptAction("🐟", t("act.scoop"));
      sfx.whoosh();
      const near = fish
        .filter((f) => !f.up)
        .sort((a, b) => a.g.position.distanceTo(under) - b.g.position.distanceTo(under))[0];
      const hit = near.g.position.distanceTo(under) < 0.21 || misses >= 2;
      if (hit) near.up = true;
      await tween(ctx, 0.16, (k) => (net.position.y = rest + (depth - 0.02 - rest) * k));
      sfx.splash(hit ? 1 : 0.7);
      for (let i = 0; i < 9; i++)
        ctx.fx.dust.spawn(
          under.clone().setY(TUB.y),
          v3((Math.random() - 0.5) * 0.9, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 0.9),
          { life: 0.5, size: 0.022, grav: 5, color: "#d8f6ff" },
        );
      if (!hit) {
        misses++;
        await tween(ctx, 0.3, (k) => (net.position.y = depth + (rest - depth) * k));
        continue;
      }
      misses = 0;
      got.push(near);
      const a = near.g.position.clone();
      await tween(ctx, 0.3, (k) => {
        net.position.y = depth + (rest + 0.05 - depth) * k;
        near.g.position.lerpVectors(a, v3(under.x, net.position.y + 0.03, under.z), Math.min(1, k * 2));
        near.g.rotation.z = Math.sin(k * 30) * 0.35;
      });
      // Hop into the bowl.
      const b = near.g.position.clone();
      const to = bowl.position.clone().add(v3((got.length - 2) * 0.07, 0.075, (got.length % 2) * 0.05 - 0.02));
      sfx.boing();
      await tween(ctx, 0.42, (k) => {
        near.g.position.lerpVectors(b, to, k).y += Math.sin(k * Math.PI) * 0.3;
        near.g.rotation.z = Math.sin(k * 24) * 0.3;
        near.g.scale.setScalar(1.75 - 0.75 * k);
      });
      near.g.rotation.z = 0;
      sfx.splash(0.6);
      sfx.twinkle(got.length * 2);
      sparkles(ctx, to.clone().setY(to.y + 0.1), ["#ffd166", "#ffffff", "#8fdcf0"], 10, 0.8);
    }
    playing = false;
    net.visible = false;
    me.pose = null;
    grounds.keepers.fish.wave();
    ctx.hold({ kind: "thing", quest: "festival", thing: "fish" });
    sfx.fanfare();
    me.play(CLIPS.cheer, { loops: 1 });
    h.cheer("fish");
    await h.flow.sleep(1.2);
    // New ones for the next time.
    bowl.visible = false;
    for (const f of got) {
      f.up = false;
      f.g.scale.setScalar(1.75);
      f.g.position.copy(spot());
    }
  };
  return { play };
}

// --- Rings ---------------------------------------------------------------------------------------

/** Prizes on two shelves: a light hops from one to the next, and her ring lands on the lit one. */
function hoopla(ctx: GameCtx, grounds: Grounds) {
  const { sfx, story } = ctx;
  const rope = mat("#ffd34d", { rough: 0.6 });
  const light = glows(mat("#fff2a8", { rough: 0.6, emissive: "#ffd34d", emissiveIntensity: 0.9 }), 0.8);
  const halo = part(grounds.root, geo.torus(0.2, 0.014), light, 0, 0, 0, { rx: Math.PI / 2, shadow: false });
  halo.visible = false;
  const thrown = [0, 1, 2].map(() => {
    const r = part(grounds.root, geo.torus(0.17, 0.018), rope, 0, 0, 0, { rx: Math.PI / 2, shadow: false });
    r.visible = false;
    return r;
  });

  let lit = -1;
  let hopT = 0;
  let slow = 1;
  const landed = new Set<number>();
  ctx.updaters.push((dt, time) => {
    if (lit < 0) return;
    hopT -= dt;
    if (hopT <= 0) {
      hopT = 0.95 * slow;
      do lit = (lit + 1) % grounds.prizes.length;
      while (landed.has(lit));
      sfx.tone(620 + lit * 70, 0.05, { type: "triangle", vol: 0.03 });
    }
    const p = grounds.prizes[lit].at;
    halo.position.set(p.x, p.y + 0.05 + Math.sin(time * 6) * 0.015, p.z);
    for (const [i, x] of grounds.prizes.entries()) {
      const s = i === lit ? 1.1 + Math.sin(time * 9) * 0.03 : 1;
      x.model.scale.setScalar(x.model.scale.x + (s - x.model.scale.x) * (1 - Math.exp(-14 * dt)));
    }
  });

  const play = async (me: Player, h: GamesHost) => {
    landed.clear();
    lit = 0;
    hopT = 0.9;
    halo.visible = true;
    me.pose = (rig) => {
      rig.lookAt.copy(halo.position);
      rig.set("look", 0.8);
    };
    for (const ring of thrown) {
      halo.visible = true;
      await story.promptAction("⭕", t("act.throw"));
      const prize = grounds.prizes[lit];
      // It waits for her ring.
      hopT = 60;
      await new Promise<void>((done) => {
        let gone = false;
        me.play(throwRing, {
          loops: 1,
          onEvent: (e) => {
            if (e.name !== "throw" || gone) return;
            gone = true;
            done();
          },
          onDone: () => done(),
        });
      });
      sfx.whoosh();
      const a = me.pos.clone().add(v3(-0.2, 1.05, 0.25));
      const b = prize.at.clone();
      b.y += 0.04;
      ring.visible = true;
      await tween(ctx, 0.62, (k) => {
        ring.position.lerpVectors(a, b, k).y += Math.sin(k * Math.PI) * 0.75;
        ring.rotation.set(Math.PI / 2 + Math.sin(k * Math.PI) * 0.5, 0, k * 9);
      });
      landed.add(lit);
      halo.visible = false;
      sfx.tone(520, 0.09, { type: "triangle", vol: 0.12 });
      sfx.twinkle(landed.size * 2);
      sparkles(ctx, prize.at.clone().setY(prize.at.y + 0.25), ["#ffd34d", "#ffffff", "#ff8fb0"], 14, 1);
      // Clack, wobble, settle.
      await tween(ctx, 0.5, (k) => {
        ring.position.y = b.y + Math.abs(Math.sin(k * 9)) * 0.06 * (1 - k);
        prize.model.rotation.z = Math.sin(k * 18) * 0.16 * (1 - k);
        prize.model.position.y = prize.at.y + Math.sin(k * Math.PI) * 0.09;
      });
      hopT = 0;
    }
    lit = -1;
    halo.visible = false;
    for (const x of grounds.prizes) x.model.scale.setScalar(1);
    me.pose = null;
    grounds.keepers.rings.wave();
    ctx.hold({ kind: "thing", quest: "festival", thing: "rings" });
    sfx.fanfare();
    me.play(CLIPS.cheer, { loops: 1 });
    h.cheer("rings");
    await h.flow.sleep(1.2);
    for (const r of thrown) r.visible = false;
  };
  return { play };
}
