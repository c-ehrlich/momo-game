import * as THREE from "three";
import { geo, mat, seeded } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx } from "../../context";
import { rectBounds } from "../../scenery";
import type { BuiltWorld } from "../types";
import { THEMES, themeGifts, type AirportThemeId } from "./themes";
import {
  ARCH_Z,
  ARR_GATE,
  BAG_X,
  BELTS_X,
  BELTS_Z,
  CAFE,
  CAROUSEL,
  CENTER,
  ESC_ARR,
  ESC_DEP,
  F2,
  FLOOR,
  GATES,
  PLAY,
  SEC_X,
  SHOP,
  STALLS,
  TOY,
  WELCOME_Z,
  X0,
  X1,
  Z0,
  Z1,
  ZB,
} from "./layout";
import { roof, shell } from "./shell";
import { station, STATION_SPOT } from "./station";
import { checkIn, departureBoard, gates, type Booking } from "./checkin";
import {
  BELT_SPEED,
  beltAt,
  carousel,
  carouselVel,
  escalators,
  escalatorVel,
  onCarousel,
  walkways,
  type Belt,
  type Escalator,
} from "./movers";
import { bagTunnel, passportControl, xrayArch } from "./security";
import { cafe, centerpiece, foodStall, greeters, plants, playPlane, seats, souvenirShop, toyStand } from "./shops";
import { hangingSign, signPlane, signText, slidingDoor } from "./kit";
import { apron } from "./planes";
import { outside } from "./outside";

/**
 * An airport, themed for its city (Kansai, Bangkok or Vienna): one long hall with two floors (see
 * `layout.ts`). She arrives by train at the station in the middle of the ground floor, checks in
 * (picks a city and gets a boarding pass), rides the escalator up, goes through security and
 * walks (or zooms along the moving walkways) past food stalls and a souvenir shop to the gate that
 * shows her city. Landing here, she comes in at the arrivals gate, gets her stamp at passport
 * control, rides down to the baggage carousel and out through the welcome doors to the station.
 */
export function build(ctx: GameCtx, themeId: AirportThemeId): BuiltWorld {
  const th = THEMES[themeId];
  const rnd = seeded(21);
  ctx.inst.define("column", geo.cyl(0.32, 0.4, 1, 14), mat(th.colors.column, { rough: 0.4 }));
  ctx.inst.define("giftBox", geo.rbox(0.36, 0.3, 0.36, 0.05), mat("#ffffff", { rough: 0.5 }));
  ctx.inst.define("seat", geo.rbox(0.54, 0.1, 0.5, 0.04), mat(th.colors.seat, { rough: 0.5 }));
  ctx.inst.define("seatBack", geo.rbox(0.54, 0.5, 0.08, 0.04), mat(th.colors.seat, { rough: 0.5 }));

  const top = roof(ctx, th);
  shell(ctx, th, top);
  station(ctx, th, top);

  // Ground floor: check-in, the centerpiece, the board.
  const booking: Booking = { city: null, changed: [] };
  checkIn(ctx, th, booking);
  departureBoard(ctx, th, booking, CENTER.x);
  centerpiece(ctx, th, CENTER.x, CENTER.z, top(CENTER.x, CENTER.z));
  gates(ctx, th, booking);

  // Getting around: escalators between the floors, walkways upstairs, the carousel downstairs.
  const escs: Escalator[] = [
    { x: ESC_DEP.up, dir: "up" },
    { x: ESC_DEP.down, dir: "down" },
    { x: ESC_ARR.up, dir: "up" },
    { x: ESC_ARR.down, dir: "down" },
  ];
  escalators(ctx, th, escs);
  const belts: Belt[] = [
    { x0: BELTS_X[0], x1: BELTS_X[1], z: BELTS_Z[0], y: F2, dir: 1 },
    { x0: BELTS_X[0], x1: BELTS_X[1], z: BELTS_Z[1], y: F2, dir: -1 },
  ];
  walkways(ctx, belts);
  carousel(ctx, th);

  // Security on the way out, passport control on the way in.
  xrayArch(ctx, SEC_X, F2, ARCH_Z, Math.PI / 2);
  bagTunnel(ctx, th, SEC_X, F2, -10);
  passportControl(ctx, th, { x: -2.2, z: -11.2, ry: 0 }, { x: -3.2, z: -9.3, ry: 0 }, F2);
  passportControl(ctx, th, { x: 30.6, z: -8, ry: -Math.PI / 2 }, { x: 26.4, z: -8.6, ry: Math.PI / 2 }, F2);

  // Upstairs: the café and the play plane before security; food, shops and seats after it.
  cafe(ctx, th, CAFE.x, F2, CAFE.z);
  playPlane(ctx, th, PLAY.x, F2, PLAY.z);
  th.stalls.forEach((s, i) => foodStall(ctx, th, s, STALLS[i], F2, -8.2, i));
  souvenirShop(ctx, th, SHOP.x, F2, SHOP.z);
  toyStand(ctx, th, TOY.x, F2, TOY.z);
  for (const [a, b] of [
    [3.4, 7.6],
    [10.6, 14.6],
    [17.6, 22.4],
  ])
    seats(ctx, a, b, F2, -11.2);
  seats(ctx, -24, -20, F2, -4.4);

  // The hall: plants by the glass, people waiting at the welcome doors, signs.
  plants(ctx, th, [
    [-28.6, 11],
    [-24, 11],
    [-12, 11],
    [-8.4, 11],
    [8.4, 11],
    [17, 11],
    [25, 11],
    [30.6, 11],
  ]);
  slidingDoor(ctx, BAG_X, FLOOR, WELCOME_Z, 3, true, th.colors.frame);
  signPlane(
    ctx,
    `👋 ${signText(th, "sign.welcome")}`,
    BAG_X - 0.2,
    3.1,
    WELCOME_Z,
    2.8,
    0.5,
    th.colors.signBg,
    th.colors.signFg,
    -Math.PI / 2,
  );
  greeters(ctx, th, [
    { x: 11.4, z: -0.9, ry: Math.PI / 2, pic: "💐" },
    { x: 10.8, z: 1.5, ry: Math.PI / 2 + 0.3, pic: "🎈" },
    { x: 12.0, z: 3.4, ry: Math.PI / 2 + 0.5, pic: "👋" },
  ]);
  hangingSign(
    ctx,
    th,
    `🛫 ${signText(th, "sign.gates")}`,
    (ESC_DEP.up + ESC_DEP.down) / 2,
    6.6,
    ZB + 3.4,
    top((ESC_DEP.up + ESC_DEP.down) / 2, ZB + 3.4),
    3,
  );
  hangingSign(
    ctx,
    th,
    `🧳 ${signText(th, "sign.baggage")}`,
    (ESC_ARR.up + ESC_ARR.down) / 2,
    F2 + 2.9,
    -6,
    top((ESC_ARR.up + ESC_ARR.down) / 2, -6),
    2.8,
  );
  hangingSign(
    ctx,
    th,
    `🧳 ${signText(th, "sign.baggage")}`,
    CAROUSEL.x,
    4.8,
    CAROUSEL.z,
    top(CAROUSEL.x, CAROUSEL.z),
    2.8,
  );
  // Doors in the back wall downstairs: toilets and a little shop (closed, just for looks).
  for (const [x, icon] of [
    [9.4, "🚻"],
    [-13.4, "🏪"],
  ] as const) {
    signPlane(ctx, icon, x, 2.75, ZB + 0.02, 0.9, 0.7, th.colors.signBg, th.colors.signFg);
    signPlane(ctx, "", x, 1.15, ZB + 0.02, 1.4, 2.2, th.colors.accent2, th.colors.accent2);
  }

  // Outside the glass.
  apron(ctx, {
    wallZ: Z0,
    floor: F2,
    gates: GATES,
    arrival: ARR_GATE,
    liveries: th.liveries,
    tower: th.colors.accent,
    x0: -70,
    x1: 80,
  });
  outside(ctx, th, rnd);
  ctx.inst.flush(ctx.scene);

  // Now and then, a ding-dong from the speakers.
  let pa = 25;
  ctx.updaters.push((dt) => {
    pa -= dt;
    if (pa <= 0) {
      pa = 50 + Math.random() * 30;
      ctx.sfx.paChime();
    }
  });

  const tmp = new THREE.Vector3();
  const conveyor = (x: number, y: number, z: number, out: THREE.Vector3) => {
    const b = beltAt(belts, x, y, z);
    if (b) {
      out.set(b.dir * BELT_SPEED, 0, 0);
      return true;
    }
    return escalatorVel(escs, x, y, z, out) || carouselVel(x, y, z, out);
  };
  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (beltAt(belts, x, y, z) || escalatorVel(escs, x, y, z, tmp) || (y > 0.2 && y < 1.2 && onCarousel(x, z)))
      return "metal";
    return "stone";
  };

  return {
    spawn: STATION_SPOT.pos.clone(),
    spawnYaw: STATION_SPOT.yaw,
    arrival: STATION_SPOT,
    entries: {
      station: STATION_SPOT,
      // Off the plane, just inside the arrivals gate, facing the corridor.
      gate: { pos: new THREE.Vector3(ARR_GATE, F2 + 0.06, Z0 + 3.2), yaw: Math.PI },
    },
    bounds: rectBounds(X0 + 0.4, X1 - 0.4, Z0 + 0.4, Z1 - 0.4),
    surfaceAt,
    conveyor,
    camera: { distance: 6, pitch: 0.38 },
    gifts: [
      ...themeGifts(th),
      { ...th.hidden.carousel, pos: new THREE.Vector3(CAROUSEL.x, CAROUSEL.hood, CAROUSEL.z) }, // on top of the baggage carousel
      { ...th.hidden.play, pos: new THREE.Vector3(PLAY.x, F2 + 2.0, PLAY.z + 1.3) }, // over the play plane's cockpit
    ],
  };
}
