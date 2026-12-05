import * as THREE from "three";
import { geo, mat, seeded } from "../../../engine/kit";
import type { Surface } from "../../../engine/audio";
import type { GameCtx, GiftInfo } from "../../context";
import { GULL } from "../../critters";
import { buildTerrain, buildWater, buildClouds, rectBounds } from "../../scenery";
import type { BuiltWorld } from "../types";
import { terminal, beltAt, carouselVel, onCarousel, BELT_SPEED, CAROUSEL, BOARD, HX, HZ0, HZ1 } from "./terminal";
import { airside } from "./planes";
import { seawall, mainland, landside, X0, X1, Z0, Z1, SEA, DECK } from "./outside";

const GIFTS = {
  shop: { id: "kix-takosen", name: "gift.takosen", box: "#ff8a5c", ribbon: "#ffffff" },
  toy: { id: "kix-plane", name: "gift.toyPlane", box: "#7ec8ff", ribbon: "#ffd166" },
  cafe: { id: "kix-melonpan", name: "gift.melonpan", box: "#b8e07a", ribbon: "#e0526b" },
  keychain: { id: "kix-keychain", name: "gift.keychain", box: "#c79bff", ribbon: "#ffffff" },
  postcard: { id: "kix-postcard", name: "gift.postcard", box: "#ffd6e7", ribbon: "#3f8fd6" },
} satisfies Record<string, GiftInfo>;

const RUNWAY_Z = -29;
const FENCE_Z = -24;

/**
 * Kansai Airport: a rectangular man-made island in the sea. A glass terminal under a long,
 * wing-shaped silver roof (moving walkways, a giant baggage carousel, a souvenir shop, a split-flap
 * departure board that is the travel point, passport control with an X-ray arch), planes at the
 * gates with their tail fins lined up, a control tower, a runway with a plane landing and taking
 * off, and on the landside a bus curb, a car park, the station where the long bridge to the
 * mainland starts, and an observation deck.
 */
export function build(ctx: GameCtx): BuiltWorld {
  const rnd = seeded(21);
  ctx.inst.define("trunk", geo.cyl(0.13, 0.2, 1.5, 8), mat("#a87a55"));
  ctx.inst.define("canopy", new THREE.IcosahedronGeometry(1, 2), mat("#ffffff", { rough: 0.9 }));

  // The island: flat concrete inside straight seawalls, the seabed below.
  buildTerrain(ctx, {
    half: 50,
    step: 2,
    extraX: [X0, X0 - 0.05, X1, X1 + 0.05],
    extraZ: [Z0, Z0 - 0.05, Z1, Z1 + 0.05],
    height: (x, z) => (x >= X0 && x <= X1 && z >= Z0 && z <= Z1 ? 0 : -3.5),
    color: (_x, z, y, out) => {
      if (y < -1) out.set("#6f8a8c");
      else if (z < HZ0) out.set("#c4c8cc"); // apron concrete
      else out.set("#d5d7d6");
    },
  });
  buildWater(ctx, { y: SEA, foamR: null, color: "#4fb8d8" });
  buildClouds(ctx, rnd);
  mainland(ctx);
  seawall(ctx);

  airside(ctx, { wallZ: HZ0, runwayZ: RUNWAY_Z, fenceZ: FENCE_Z, x0: X0 + 0.4, x1: X1 - 0.4 });
  const belts = terminal(ctx, GIFTS);
  landside(ctx, rnd, { curbZ: HZ1, deckGiftY: DECK.H });

  ctx.inst.flush(ctx.scene);

  const conveyor = (x: number, y: number, z: number, out: THREE.Vector3) => {
    const b = beltAt(belts, x, y, z);
    if (b) {
      out.set(b.dir * BELT_SPEED, 0, 0);
      return true;
    }
    return carouselVel(x, y, z, out);
  };

  const surfaceAt = (x: number, z: number, y: number): Surface => {
    if (beltAt(belts, x, y, z) || (y > 0.2 && y < 1.2 && onCarousel(x, z))) return "metal";
    if (y > 1.5 && x > DECK.cx - 9) return "wood";
    if (x > -HX && x < HX && z > HZ0 && z < HZ1) return "stone";
    if (z > HZ1 && z < HZ1 + 2.2) return "stone";
    if (z > HZ1 + 8.8 && z < HZ1 + 10.4) return "grass";
    return "asphalt";
  };

  return {
    // At the curb, looking at the terminal and its roof.
    spawn: new THREE.Vector3(10, 0.1, HZ1 + 1.4),
    spawnYaw: 0,
    // Next to the departure board, facing it.
    arrival: { pos: new THREE.Vector3(BOARD.x + 0.5, 0.06, BOARD.z - 2.3), yaw: Math.PI },
    bounds: rectBounds(X0 + 0.6, X1 - 0.6, Z0 + 0.6, Z1 - 0.6),
    surfaceAt,
    conveyor,
    gifts: [
      GIFTS.shop,
      GIFTS.toy,
      GIFTS.cafe,
      { ...GIFTS.keychain, pos: new THREE.Vector3(CAROUSEL.x, CAROUSEL.hood, CAROUSEL.z) }, // on top of the baggage carousel
      { ...GIFTS.postcard, pos: new THREE.Vector3(DECK.cx + 1.5, DECK.H, 25) }, // up on the observation deck
    ],
    // A few gulls only: each one is a dozen draw calls.
    birds: [
      { area: { x: -30, z: 27.5, r: 4 }, count: 4, style: GULL },
      { area: { x: 26, z: 26.5, r: 2.5 }, count: 2, style: GULL },
    ],
  };
}

