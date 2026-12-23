import * as THREE from "three";
import type { GameCtx } from "../../context";
import { Escort, escortDone } from "../../escort";
import type { Npc } from "../home/field/flow";
import type { LiftPort } from "./interiors/condo";
import { CURB, LAND_Y, PLATFORM, SKYWALK, STATION_Y } from "./plan";

const at = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** On the platform beside her, as if they'd just got off. */
const OFF = at(18.9, STATION_Y, PLATFORM.z1 - 0.75);
const DECK = SKYWALK.y;
/** Down from the station: over the tracks, through the ticket gate, down to the street, over the zebra, into the lobby. */
const DOWN = [
  at(19.5, STATION_Y, 7),
  at(13.6, DECK, 6.95),
  at(12.9, DECK, 7.6),
  at(12.9, DECK, 17),
  at(13.6, DECK, 17.7),
  at(19.3, STATION_Y, 17.7),
  at(19.5, STATION_Y, 20.6),
  at(20.4, STATION_Y, 21.1),
  at(27.8, LAND_Y, 21.1),
  at(28.2, LAND_Y, 20.75),
  at(29.3, LAND_Y, 20.75),
  at(29.3, LAND_Y, 19.2),
  at(17, LAND_Y, 19.5),
  at(16.2, LAND_Y, 19.5),
  at(7.6, CURB, 19.5),
  at(7.6, CURB, 21.4),
  at(10, CURB, 21.6),
  at(30, CURB, 20),
  at(32, CURB, 18.8),
  at(32, CURB, 6.8),
  at(32, CURB, 3.4),
];

/**
 * Her first time in Bangkok (`game/escort.ts`): Papa got off the Skytrain with her. He leads her
 * down from the station, over the zebra crossing and through the lobby into the glass lift, presses
 * the button, and shows her his flat. Then his day off can begin (`arrived`, `dayoff.ts`).
 */
export function papaWelcomes(ctx: GameCtx, o: { papa: Npc; lift: LiftPort; floor: number; arrived: () => void }) {
  const { papa, lift, floor: F } = o;
  const escort = new Escort(ctx, "papa", papa);
  papa.player.teleport(OFF.x, OFF.y, OFF.z);
  papa.player.yaw = 0.8;
  escort.guide();
  /** Where he stands in the cabin: on the side she isn't. */
  const aboard = (lead: { pos: THREE.Vector3 }, out: THREE.Vector3) =>
    out.set(lift.x + (lead.pos.x > lift.x ? -0.42 : 0.42), lead.pos.y, lift.z + 0.12);

  void (async () => {
    await escort.until(() => ctx.story.free);
    await escort.flow.sleep(0.8);
    await escort.talk("escort.bangkok.city", { yaw: 0.35 });
    lift.guided = true;
    const front = at(lift.x, CURB, lift.z - 2);
    await escort.walk([...DOWN, at(40, CURB, 1.2), front]);
    // It comes down to the lobby by itself once she's in there.
    papa.say(["🛗"], Infinity);
    await escort.until(() => lift.at(0) && escort.distance() < 4.5);
    await escort.walk([at(lift.x + 0.42, CURB, lift.z + 0.12)]);
    papa.say(["🛗"], Infinity);
    escort.guide(() => at(lift.x, CURB, lift.z));
    await escort.until(() => lift.at(0) && lift.hasHer() && ctx.story.free);
    papa.quiet();
    escort.guide(() => null);
    papa.followLeader(ctx.player!(), { aboard });
    lift.take(2);
    await escort.until(() => !lift.carrying());
    papa.followLeader(null);
    escort.guide();
    // Into the living room, to the big window.
    await escort.walk([at(lift.x, F, lift.z - 1.9), at(42.6, F, -0.75)]);
    await escort.comes(2.6);
    await escort.talk("escort.bangkok.home", { yaw: 2.6 });
    void ctx.story.add(escortDone("bangkok"));
    lift.guided = false;
    ctx.quests.guide(null);
    // A moment to look around before he tells her about his day off.
    await escort.flow.sleep(7);
    o.arrived();
  })();
}
