import * as THREE from "three";
import { geo, glows, mat, part, group, m4 } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { cityById } from "../index";
import { t, translate } from "../../../i18n";
import type { Meeting } from "./meet";
import type { AirportTheme } from "./themes";
import { bakeLocal } from "./planes";
import { frosted, hangingSign, signPlane, signText, wallCollider } from "./kit";
import { trackY } from "./outside";
import { STATION, Z1, ZB } from "./layout";
import { Boarding } from "../../boarding";

/** Where the platform doors open, along z (the train's doors stop there). */
const DOORS = [4.4, 9.2];
/** The train's nose stops here, just short of the buffers. */
const NOSE = STATION.buffer + 0.5;
/** The first car's middle behind the nose, from one car's middle to the next, and from a car's middle to its bogies. */
const CAR_Z = 5.9;
const CAR_GAP = 9.2;
const BOGIE = 3;

/**
 * The train to the city: a terminus between the check-in hall and the meeting area. One track
 * comes in through the landside glass and ends at buffers; a platform on each side has glass
 * screen walls whose doors open while the train waits. Standing at an open door shows the
 * action button: she gets on, the doors close and the train takes her back to the city. Now and
 * then it leaves and comes back (sooner while she waits on the platform).
 */
export function station(
  ctx: GameCtx,
  th: AirportTheme,
  top: (x: number, z: number) => number,
  /** Someone picks her up and rides along (`meet.ts`): she gets on with them, at the platform they take her to. */
  meet: Meeting | null,
) {
  const C = th.colors;
  const { track: tx, edge, buffer } = STATION;
  const city = cityById(th.city);
  // The track bed: a darker strip with sleepers and two rails, out through the glass.
  part(
    ctx.scene,
    geo.box(edge * 2, 0.02, Z1 - buffer + 0.4),
    mat("#8d8a82", { rough: 0.95 }),
    tx,
    0.07,
    (Z1 + buffer) / 2,
    { shadow: false },
  );
  ctx.inst.define("sleeper", geo.box(2.2, 0.06, 0.24), mat("#9a8a76", { rough: 0.9 }), false);
  for (let z = buffer + 0.4; z < Z1; z += 0.7) ctx.inst.add("sleeper", m4(tx, 0.1, z));
  for (const s of [-1, 1])
    part(
      ctx.scene,
      geo.box(0.08, 0.1, Z1 - buffer),
      mat("#c3ccd5", { rough: 0.3 }),
      tx + s * 0.72,
      0.17,
      (Z1 + buffer) / 2,
      { shadow: false },
    );
  // Buffers, red and yellow.
  part(ctx.scene, geo.rbox(edge * 2, 0.9, 0.5, 0.08), mat("#e0422a", { rough: 0.5 }), tx, 0.45, buffer);
  for (const s of [-1, 1])
    part(ctx.scene, geo.cyl(0.16, 0.16, 0.4, 12), mat("#ffd23a"), tx + s * 0.7, 0.6, buffer + 0.4, { rx: Math.PI / 2 });
  ctx.physics.box(tx, 0.6, buffer, edge, 0.6, 0.3);

  // Platform screen walls: frosted glass with doors that slide open while the train waits.
  const H = 2.2;
  const doorW = 1.6;
  const panels: { mesh: THREE.Mesh; s: number; z0: number }[] = [];
  for (const side of [-1, 1]) {
    const x = tx + side * edge;
    const cuts = [buffer + 0.3, ...DOORS.flatMap((d) => [d - doorW / 2, d + doorW / 2]), Z1];
    for (let i = 0; i < cuts.length; i += 2) {
      const z0 = cuts[i];
      const z1 = cuts[i + 1];
      part(ctx.scene, geo.box(0.06, H, z1 - z0), frosted(), x, H / 2, (z0 + z1) / 2, { shadow: false });
      part(ctx.scene, geo.box(0.14, 0.12, z1 - z0 + 0.02), mat(C.accent, { rough: 0.4 }), x, H, (z0 + z1) / 2, {
        shadow: false,
      });
    }
    for (const d of DOORS) {
      for (const s of [-1, 1]) {
        const p = part(ctx.scene, geo.box(0.05, H - 0.1, doorW / 2), frosted(), x, (H - 0.1) / 2, d + (s * doorW) / 4, {
          shadow: false,
        });
        p.userData.dynamic = true;
        panels.push({ mesh: p, s, z0: d + (s * doorW) / 4 });
      }
      part(ctx.scene, geo.box(0.06, 0.06, doorW), mat("#f2c230"), x + side * 0.4, 0.07, d, { shadow: false });
    }
    // She can't get onto the track, doors or not.
    wallCollider(ctx, x, buffer + 0.3, x, Z1, 0, H, true);
  }
  hangingSign(
    ctx,
    th,
    `🚆 ${th.signs ? translate(th.signs, city.name) : t(city.name)}`,
    tx,
    4.4,
    3.2,
    top(tx, 3.2),
    3.6,
  );
  signPlane(ctx, `🚆 ${signText(th, "sign.train")}`, tx, 2.7, ZB + 0.02, 3.0, 0.6, C.signBg, C.signFg);

  // The train: two cars with a round nose on the hall's end, in the city's colors.
  // Each car rides the track on its own bogies, so the train bends where the ramp starts and ends.
  const train = group(ctx.scene, tx, 0, NOSE);
  train.userData.dynamic = true;
  const cars = [0, 1].map((c) => group(train, 0, 0, CAR_Z + c * CAR_GAP));
  const front = cars[0];
  const body = mat(th.train.body, { rough: 0.35 });
  const nose = mat(th.train.nose, { rough: 0.35 });
  const stripe = mat(th.train.stripe, { rough: 0.4 });
  const win = glows(mat("#9fd2ee", { rough: 0.2, emissive: "#ffe6a8", emissiveIntensity: 0.05 }), 1.6);
  for (const car of cars) {
    part(car, geo.rbox(2.6, 2.7, 9, 0.5), body, 0, 1.6, 0);
    part(car, geo.box(2.64, 0.6, 7.8), win, 0, 2.15, 0, { shadow: false });
    part(car, geo.box(2.64, 0.18, 8.98), stripe, 0, 1.05, 0, { shadow: false });
  }
  // Its doors line up with the platform doors.
  for (const d of DOORS)
    for (const s of [-1, 1])
      part(front, geo.box(0.05, 2.0, 1.2), mat("#d8dde3"), s * 1.31, 1.35, d - NOSE - CAR_Z, { shadow: false });
  part(front, geo.sphere(1.3, 16, 12), nose, 0, 1.6, 1.4 - CAR_Z, { sz: 1.1, sy: 1.04 });
  part(front, geo.box(1.6, 0.5, 0.3), mat("#2b3440", { rough: 0.3 }), 0, 2.2, 0.35 - CAR_Z, {
    rx: -0.5,
    shadow: false,
  });
  for (const s of [-1, 1])
    part(
      front,
      geo.sphere(0.1, 8, 6),
      glows(mat("#fff6d8", { emissive: "#fff2c0", emissiveIntensity: 1 }), 2),
      s * 0.7,
      1.1,
      0.25 - CAR_Z,
      { shadow: false },
    );
  for (const car of cars) bakeLocal(car);

  // Parked with doors open most of the time; now and then it leaves and comes back.
  type State = "wait" | "close" | "leave" | "away" | "come" | "open";
  let state: State = "wait";
  let timer = 45;
  let pos = 0;
  let v = 0;
  let open = 1;
  const at = (dz: number) => {
    const p = ctx.playerPos;
    return Math.max(0, 1 - Math.hypot(p.x - tx, p.z - (NOSE + dz), p.y) / 24);
  };
  // The way back to the city, at each open platform door (a platform on each side of the track).
  const rides = [-1, 1].map((side) => {
    const spots = DOORS.map((d) => new THREE.Vector3(tx + side * (edge + 0.55), 0.06, d));
    return new Boarding(ctx, {
      trip: { to: city.id, by: "train", with: meet?.who },
      locked: () => !!meet && !(side > 0 && meet.ready()),
      mate: () => meet?.npc ?? null,
      doors: () => spots,
      inward: (-side * Math.PI) / 2,
      open: () => state === "wait" || state === "open",
      platform: {
        x0: side < 0 ? STATION.x0 : tx + edge,
        x1: side < 0 ? tx - edge : STATION.x1,
        z0: buffer,
        z1: Z1,
      },
      // She's in: close up and go now (the doors chime as she steps in).
      onBoard: () => {
        meet?.boarded();
        state = "close";
        timer = 1.2;
      },
      radius: 1.0,
      label: t(city.name),
    });
  });
  ctx.updaters.push((dt) => {
    timer -= dt;
    switch (state) {
      case "wait":
        // Someone's bringing her to it: it waits for them.
        if (meet || rides.some((r) => r.holding())) timer = Math.max(timer, 2);
        if (timer <= 0) {
          state = "close";
          timer = 1.2;
          ctx.sfx.tone(880, 0.25, { type: "sine", vol: 0.04 * at(0) });
          ctx.sfx.tone(660, 0.3, { type: "sine", vol: 0.04 * at(0), delay: 0.3 });
        }
        break;
      case "close":
        open = Math.max(0, open - dt * 1.5);
        if (timer <= 0) {
          state = "leave";
          v = 0;
        }
        break;
      case "leave":
        v = Math.min(14, v + dt * 2.2);
        pos += v * dt;
        if (pos > 140) {
          state = "away";
          timer = 10;
          train.visible = false;
        }
        break;
      case "away":
        if (rides.some((r) => r.waiting())) timer = Math.min(timer, 1.5);
        if (timer <= 0) {
          state = "come";
          train.visible = true;
          ctx.sfx.whoosh();
        }
        break;
      case "come": {
        const d = pos;
        v = Math.min(14, 0.4 + Math.sqrt(2 * 1.6 * d));
        pos = Math.max(0, pos - v * dt);
        if (pos <= 0) {
          state = "open";
          timer = 0.8;
          ctx.sfx.noise(0.5, { vol: 0.05 * at(0), freq: 900, q: 0.6, filter: "lowpass" });
        }
        break;
      }
      case "open":
        open = Math.min(1, open + dt * 1.5);
        if (timer <= 0 && open >= 1) {
          state = "wait";
          timer = 40;
        }
        break;
    }
    train.position.z = NOSE + pos;
    // Outside, the skytrain climbs onto its viaduct: each car's bogies stay on the track.
    for (const car of cars) {
      const z = train.position.z + car.position.z;
      const y0 = trackY(th, z - BOGIE);
      const y1 = trackY(th, z + BOGIE);
      car.position.y = (y0 + y1) / 2;
      car.rotation.x = -Math.atan2(y1 - y0, BOGIE * 2);
    }
    for (const p of panels) p.mesh.position.z = p.z0 + p.s * open * (doorW / 2 - 0.1);
  });
}

/** Where she stands at the first door of the east platform. */
export const EAST_DOOR = new THREE.Vector3(STATION.track + STATION.edge + 0.55, 0.06, DOORS[0]);

/** Where she gets off the train: at the buffer end of the platform, facing check-in (the camera looks over the buffers, not through the train). */
export const STATION_SPOT = { pos: new THREE.Vector3(STATION.track - STATION.edge - 1.8, 0.06, 0.4), yaw: Math.PI / 2 };
