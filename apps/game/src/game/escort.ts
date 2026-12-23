import * as THREE from "three";
import { CLIPS } from "./anim/clips";
import type { GameCtx } from "./context";
import type { QuestPic } from "./quests";
import type { Story } from "./story";
import type { TalkId } from "./talk";
import type { SpeakerId } from "./talk/types";
import type { Player } from "./player";
import type { CityId } from "./worlds/types";
import { Flow, type Npc } from "./worlds/home/field/flow";

/**
 * Someone picks her up: the first time she lands in a city, one of the family waits outside the
 * welcome doors at the airport, walks her to the train, rides along, and takes her to where she'll
 * stay. She steers the whole way; they walk a few steps ahead (`Escort.walk`).
 *
 * - Bangkok: Papa, up to his flat (`bangkok-block/welcome.ts`).
 * - Vienna: Tobi, to Papa at the tram stop, where Omi's Postcard starts (`vienna/quests/postcard.ts`).
 * - Konan, the first time she flies home: Mama, to Baba and Jiji in the kitchen (`japan/welcome.ts`,
 *   `home/welcome.ts`).
 *
 * How far they are is story beats, one per part of the way, so it goes on at the start of the level
 * she's in when she comes back to a saved game.
 */
export const ESCORTS = {
  japan: { who: "mama", outfit: "knit" },
  bangkok: { who: "papa", outfit: "bangkok" },
  vienna: { who: "tobi", outfit: "winter" },
} as const satisfies Record<CityId, { who: SpeakerId & QuestPic; outfit: string }>;

export type EscortId = (typeof ESCORTS)[CityId]["who"];

const PREFIX = "escort.";
/** She has landed there for the first time: they're waiting at the airport. */
export const escortLanded = (city: CityId) => `${PREFIX}${city}.landed`;
/** They got on the train to the city together. */
export const escortCity = (city: CityId) => `${PREFIX}${city}.city`;
/** She's where they were taking her. */
export const escortDone = (city: CityId) => `${PREFIX}${city}.done`;
export const isEscortBeat = (beat: string) => beat.startsWith(PREFIX);

/** Where they are with it: not landed yet, at the airport, on the way through the city, or all done. */
export function escortStage(story: Pick<Story, "has">, city: CityId): "none" | "airport" | "city" | "done" {
  if (story.has(escortDone(city))) return "done";
  if (story.has(escortCity(city))) return "city";
  return story.has(escortLanded(city)) ? "airport" : "none";
}

/**
 * How far ahead they walk (m): closer than `close` they speed up, beyond `far` they stop and wave,
 * and once she's within `again` they go on.
 */
const GAP = { close: 3, far: 5.8, again: 4 };
/** Their slowest and fastest walk (m/s; she runs at 4.3). */
const PACE = { slow: 2.2, fast: 5.5 };

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const tmp = new THREE.Vector3();
const seg = new THREE.Vector3();

/** Someone who takes her somewhere. Wraps an `Npc` for as long as they lead. */
export class Escort {
  readonly flow: Flow;
  /** They stand and wait for her to catch up. */
  waiting = false;
  private go = new THREE.Vector3();

  constructor(
    readonly ctx: GameCtx,
    readonly who: EscortId,
    readonly npc: Npc,
  ) {
    this.flow = new Flow(ctx);
    // For the console and automated checks.
    (window as unknown as { __escort?: Escort }).__escort = this;
  }

  /** The marker shows where to go now: to them, unless they're right there, or to `pos`. */
  guide(pos?: () => THREE.Vector3 | null) {
    this.ctx.quests.guide({
      pic: this.who,
      pos: pos ?? (() => (this.distance() > 6 ? this.npc.pos : null)),
      lift: this.npc.player.avatar.height + 0.75,
    });
  }

  /** From her to them (m), stairs counting too. */
  distance() {
    return this.ctx.playerPos.distanceTo(this.npc.pos);
  }

  /** Resolves when she's within `d` of them and nothing else is going on. */
  async comes(d: number) {
    await this.flow.until(() => this.distance() < d && this.ctx.story.free, Infinity);
  }

  /** Until something is true, however long it takes. */
  until(pred: () => boolean) {
    return this.flow.until(pred, Infinity);
  }

  /**
   * They walk along `path` (feet positions, clear of furniture: walls don't stop them) with her
   * behind them: they keep a few steps ahead at her pace, hurry when she overtakes them, and when
   * she falls behind they stop, turn round and wave until she comes. Resolves when they're at the
   * end, turned to her.
   */
  walk(path: readonly THREE.Vector3[]) {
    const { npc, ctx } = this;
    const pts = [npc.pos.clone(), ...path];
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
    let next = 1;
    let pace = 0;
    let waveIn = 0;
    /** How far along she is. */
    let hers = 0;
    npc.quiet();
    this.waiting = false;
    // Doors open and cars stop for them too.
    if (!ctx.company.includes(npc.pos)) ctx.company.push(npc.pos);
    return new Promise<void>((done) => {
      npc.steer((dt) => {
        const p = npc.pos;
        while (next < pts.length) {
          const to = pts[next];
          if (Math.hypot(to.x - p.x, to.z - p.z) > (next === pts.length - 1 ? 0.12 : 0.35)) break;
          // Fell off, or something moved from under them: back on the way.
          if (Math.abs(to.y - p.y) > 1.2) npc.player.teleport(to.x, to.y, to.z);
          next++;
        }
        if (next === pts.length) {
          npc.steer(null);
          npc.player.ghost = false;
          this.waiting = false;
          void npc.faceTo(ctx.playerPos);
          done();
          return null;
        }
        npc.player.ghost = true;
        const to = pts[next];
        const left = Math.hypot(to.x - p.x, to.z - p.z);
        hers = along(pts, cum, ctx.playerPos, hers);
        const ahead = hers > cum[next] - to.distanceTo(p) + 0.4;
        const d = this.distance();
        if (!this.waiting && !ahead && d > GAP.far) {
          this.waiting = true;
          waveIn = 0.5;
        } else if (this.waiting && (ahead || d < GAP.again)) {
          this.waiting = false;
          npc.quiet();
        }
        if (this.waiting) {
          pace = 0;
          turnToHer(ctx, npc, dt);
          waveIn -= dt;
          if (waveIn <= 0 && ctx.story.free) {
            waveIn = 5;
            this.wave();
          }
          return null;
        }
        const her = Math.hypot(ctx.playerVel.x, ctx.playerVel.z);
        const want = ahead
          ? PACE.fast
          : THREE.MathUtils.clamp(her * (d < GAP.close ? 1.25 : d < GAP.again ? 1 : 0.8), PACE.slow, PACE.fast);
        pace += (want - pace) * (1 - Math.exp(-4 * dt));
        const rest = cum[cum.length - 1] - cum[next] + left;
        return this.go.set(to.x - p.x, 0, to.z - p.z).multiplyScalar(Math.min(pace, 0.6 + rest * 3) / left);
      });
    });
  }

  /** Over here! */
  wave() {
    this.npc.say(["👋"], 2);
    this.npc.player.play(CLIPS.wave, { loops: 2 });
  }

  /**
   * They stand and talk: she comes up to them (or to `mark`), the camera moves in (from `yaw`; left
   * where it is without one; looking `at` a spot between them), her controls rest.
   */
  async talk(
    ids: TalkId | readonly TalkId[],
    o: {
      yaw?: number;
      cast?: Partial<Record<SpeakerId, Player>>;
      mark?: { pos: THREE.Vector3; yaw: number };
      at?: THREE.Vector3;
      zoom?: number;
    } = {},
  ) {
    const { ctx, npc } = this;
    const me = ctx.player!();
    ctx.story.cutscene(true);
    npc.quiet();
    void npc.faceTo(ctx.playerPos);
    const dx = npc.pos.x - me.pos.x;
    const dz = npc.pos.z - me.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const step = Math.max(0, d - 1.35) / d;
    const mark = me.pos.clone().add(new THREE.Vector3(dx * step, 0, dz * step));
    me.direct(o.mark ? { ...o.mark } : { pos: mark, yaw: Math.atan2(dx, dz) });
    ctx.stageCamera?.({
      at: o.at ?? tmp.addVectors(mark, npc.pos).multiplyScalar(0.5).clone(),
      yaw: o.yaw,
      pitch: 0.16,
      zoom: o.zoom ?? 0.72,
      height: 1.15,
    });
    // None of the escort's lines have placeholders of their own (`name` is always filled in).
    await (ctx.talk as (id: TalkId | readonly TalkId[], o: object) => Promise<void>)(ids, {
      cast: { [this.who]: npc.player, ...o.cast },
    });
    ctx.stageCamera?.(null);
    me.direct(null);
    npc.free();
    ctx.story.cutscene(false);
  }
}

/** Turn someone to her, eased (call every frame). */
export function turnToHer(ctx: GameCtx, npc: Npc, dt: number) {
  const p = ctx.playerPos;
  npc.player.yaw += wrap(Math.atan2(p.x - npc.pos.x, p.z - npc.pos.z) - npc.player.yaw) * (1 - Math.exp(-6 * dt));
}

/**
 * How far along the way `p` is (m). Where the way passes over itself (Bangkok's stairs) the part
 * nearer to where she was before wins.
 */
function along(pts: readonly THREE.Vector3[], cum: readonly number[], p: THREE.Vector3, was: number) {
  let best = was;
  let bd = Infinity;
  for (let i = 1; i < pts.length; i++) {
    seg.subVectors(pts[i], pts[i - 1]);
    const len = seg.length() || 1;
    const k = THREE.MathUtils.clamp(tmp.subVectors(p, pts[i - 1]).dot(seg) / (len * len), 0, 1);
    const s = cum[i - 1] + k * len;
    const d =
      tmp
        .copy(pts[i - 1])
        .addScaledVector(seg, k)
        .distanceTo(p) +
      0.12 * Math.abs(s - was);
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
