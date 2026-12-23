import * as THREE from "three";
import type { GameCtx, Rect, Trip } from "./context";
import { t } from "../i18n";
import type { Npc } from "./worlds/home/field/flow";

/**
 * Getting on a train (or tram) that stands at a stop: while its doors are open, the action button
 * shows at whichever door she is nearest. Pressing it walks her to the door and in, the doors
 * close, the train pulls out, and the trip starts behind the curtain a moment later.
 *
 * The vehicle keeps driving itself; it asks this object three things each frame: `waiting()` (she
 * is on the platform, so the next one should come soon), `holding()` (she is at a door or walking
 * in, so keep the doors open) and `aboard` (she is inside: don't nudge her off the track). When she
 * steps in, `onBoard` tells it to close up and go.
 */
export class Boarding {
  aboard = false;
  private walking = false;
  /** Who gets on with her, until they're in. */
  private mate: Npc | null = null;
  private age = 0;
  /** Seconds before she can get back on, when she just got off this train. */
  private rest: number;
  private spot = new THREE.Vector3();
  private readonly target = new THREE.Vector3();

  constructor(
    private ctx: GameCtx,
    private o: {
      trip: Trip;
      /** Where she stands in front of each door, on the platform (world space; may change every frame). */
      doors: () => readonly THREE.Vector3[];
      /** The way into the vehicle, as a yaw (+z = 0). */
      inward: number;
      /** Doors are open: she can get on. */
      open: () => boolean;
      /** Where she waits for it (and how low she may be, for a platform up on a viaduct). */
      platform: Rect & { minY?: number };
      /** She stepped in: close the doors and leave. */
      onBoard: () => void;
      icon?: string;
      label?: string;
      radius?: number;
      /**
       * It doesn't take her yet (Konan's train before she has packed for a trip): the doors stay
       * shut for her, and `onLocked` hears when she stands at one, so the level can show why.
       */
      locked?: () => boolean;
      onLocked?: (door: THREE.Vector3) => void;
      /** Someone gets on with her (`escort.ts`, `Trip.with`): they step in first, then she does. */
      mate?: () => Npc | null;
    },
  ) {
    const radius = o.radius ?? 1.4;
    this.rest = ctx.arriving ? 3 : 0;
    // The way to the level it goes to, for the quest marker: the platform.
    const r = o.platform;
    const stop = new THREE.Vector3((r.x0 + r.x1) / 2, r.minY ?? 0, (r.z0 + r.z1) / 2);
    ctx.quests.exit(o.trip.to, () => (o.open() ? this.nearest() : stop));
    ctx.interactables.push({
      onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
      pos: () => this.nearest(),
      radius,
      icon: o.icon ?? "🚆",
      label: o.label ?? t("travel.airport"),
      enabled: () => this.rest <= 0 && !this.walking && !this.aboard && o.open() && !o.locked?.(),
      act: () => this.board(),
    });
    ctx.updaters.push((dt) => this.update(dt));
  }

  /** She is on the platform. */
  waiting() {
    const p = this.ctx.playerPos;
    const r = this.o.platform;
    return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && p.y > (r.minY ?? -Infinity);
  }

  /** She stands at a door, or is on her way in: keep the doors open. */
  holding() {
    if (this.walking) return true;
    if (this.aboard || this.rest > 0 || this.o.locked?.()) return false;
    return this.atDoor();
  }

  private atDoor() {
    const p = this.ctx.playerPos;
    const d = this.nearest();
    return Math.hypot(p.x - d.x, p.z - d.z) < (this.o.radius ?? 1.4) + 0.3 && Math.abs(p.y - d.y) < 1;
  }

  private nearest() {
    const p = this.ctx.playerPos;
    let best = this.o.doors()[0];
    let bd = Infinity;
    for (const d of this.o.doors()) {
      const dd = (d.x - p.x) ** 2 + (d.z - p.z) ** 2;
      if (dd < bd) {
        bd = dd;
        best = d;
      }
    }
    return best;
  }

  private board() {
    const player = this.ctx.player?.();
    if (!player) return;
    this.spot.copy(this.nearest());
    this.walking = true;
    this.age = 0;
    this.target.copy(this.spot);
    player.direct({ pos: this.target, yaw: this.o.inward });
    const mate = (this.mate = this.o.mate?.() ?? null);
    if (mate) {
      mate.quiet();
      mate.player.ghost = true;
      const way = new THREE.Vector3(Math.sin(this.o.inward), 0, Math.cos(this.o.inward));
      void mate
        .walkTo(this.spot, this.o.inward)
        .then(() => mate.walkTo(way.multiplyScalar(0.9).add(this.spot), this.o.inward));
    }
  }

  /** Whoever gets on with her is in (and out of sight), or takes too long about it. */
  private mateIn() {
    const m = this.mate;
    if (!m) return true;
    const dx = m.pos.x - this.spot.x;
    const dz = m.pos.z - this.spot.z;
    const deep = dx * Math.sin(this.o.inward) + dz * Math.cos(this.o.inward);
    if (deep < 0.6 && this.age < 5) return false;
    m.player.avatar.root.visible = false;
    this.mate = null;
    // Her own time to step in starts now.
    this.age = 0;
    return true;
  }

  private lockedT = 0;

  private update(dt: number) {
    this.rest -= dt;
    // Locked: when she walks up to a door of the waiting train, the level shows why (now and then).
    this.lockedT -= dt;
    if (this.o.locked?.() && this.o.open() && this.lockedT <= 0 && this.atDoor()) {
      this.lockedT = 3.5;
      this.o.onLocked?.(this.nearest());
    }
    if (!this.walking && !this.aboard) return;
    const player = this.ctx.player?.();
    if (!player) return;
    this.age += dt;
    const p = this.ctx.playerPos;
    if (this.walking) {
      if (!this.mateIn()) return;
      const there = Math.hypot(p.x - this.target.x, p.z - this.target.z) < 0.15;
      if (this.target.equals(this.spot) && (there || this.age > 2.5)) {
        // At the door: step in.
        this.target.set(Math.sin(this.o.inward), 0, Math.cos(this.o.inward)).multiplyScalar(0.7).add(this.spot);
        this.age = 0;
      } else if (!this.target.equals(this.spot) && this.age > 0.3) {
        // Inside: out of sight, and the doors close behind her.
        this.walking = false;
        this.aboard = true;
        this.age = 0;
        player.avatar.root.visible = false;
        // Back to the door (unseen), so she doesn't drop off the platform edge and take the camera with her.
        player.teleport(this.spot.x, this.spot.y, this.spot.z);
        player.direct({ yaw: this.o.inward });
        this.ctx.sfx.tone(880, 0.25, { type: "sine", vol: 0.05 });
        this.ctx.sfx.tone(660, 0.3, { type: "sine", vol: 0.05, delay: 0.3 });
        this.o.onBoard();
      }
    } else if (this.age > 2.4) {
      this.age = -Infinity;
      this.ctx.travel(this.o.trip);
    }
  }
}
