import type * as THREE from "three";
import { canalBoat, btsCar, taxi, tukTuk } from "./vehicles";
import {
  grillCart,
  lightboxSigns,
  motorbikeStand,
  pottedPlants,
  spiritHouse,
  stools,
  utilityPole,
  wokCart,
} from "./street";
import { footbridge, shophouse, shophouseRow, stationStairs, stiltHouse, viaduct } from "./buildings";
import { condoTower } from "./condo";

/**
 * The Bangkok kit: low-poly pieces built from primitives, each a `THREE.Group` facing +z in meters,
 * colored from `palette.ts`. See the kit sheet level (`?world=kit-bangkok`) for all of them side by side.
 *
 * Each piece also describes a few box colliders in its own space (`solid()` in `engine/solids.ts`);
 * a level turns them into Rapier colliders where it places the piece with `addSolids()` (static)
 * or `solidBody()` (moving).
 */
export * from "./palette";
export * from "./vehicles";
export * from "./street";
export * from "./buildings";
export * from "./condo";
export { Repeats, sagCable, triCount } from "./shapes";

export type KitRow = "street" | "vehicles" | "buildings" | "canal" | "skytrain";

export interface KitPiece {
  id: string;
  name: string;
  build: () => THREE.Group;
  /** Triangle budget for its kind (from the kit's rules). */
  budget: number;
  row: KitRow;
}

/** Every piece, in the mood board's priority order. */
export const PIECES: KitPiece[] = [
  { id: "tuktuk", name: "Tuk-tuk", build: tukTuk, budget: 1500, row: "vehicles" },
  { id: "taxi", name: "Taxi", build: taxi, budget: 1500, row: "vehicles" },
  { id: "wok", name: "Wok cart", build: () => wokCart(), budget: 1500, row: "street" },
  { id: "stools", name: "Stools", build: () => stools(), budget: 300, row: "street" },
  { id: "grill", name: "Grill cart", build: () => grillCart(), budget: 1500, row: "street" },
  { id: "pole", name: "Utility pole", build: () => utilityPole(), budget: 300, row: "street" },
  {
    id: "shophouse",
    name: "Shophouse",
    build: () => shophouse({ front: "gate", awning: "orange", balcony: true }),
    budget: 2500,
    row: "buildings",
  },
  { id: "signs", name: "Lightbox signs", build: lightboxSigns, budget: 300, row: "street" },
  { id: "spirit", name: "Spirit house", build: () => spiritHouse(), budget: 300, row: "street" },
  { id: "stilt", name: "Stilt house", build: () => stiltHouse(), budget: 2500, row: "canal" },
  { id: "boat", name: "Canal boat", build: canalBoat, budget: 1500, row: "canal" },
  { id: "bts", name: "BTS car", build: btsCar, budget: 2000, row: "skytrain" },
  { id: "viaduct", name: "Viaduct", build: () => viaduct(), budget: 2500, row: "skytrain" },
  { id: "stairs", name: "Station stairs", build: () => stationStairs(), budget: 2500, row: "skytrain" },
  { id: "bridge", name: "Footbridge", build: () => footbridge(), budget: 2500, row: "canal" },
  { id: "plants", name: "Potted plants", build: () => pottedPlants(), budget: 300, row: "street" },
  { id: "moto", name: "Motorbike stand", build: motorbikeStand, budget: 1500, row: "vehicles" },
  { id: "row", name: "Shophouse row ×4", build: () => shophouseRow(4, 3), budget: 10000, row: "buildings" },
  { id: "condo", name: "Condo tower", build: () => condoTower(), budget: 3000, row: "buildings" },
];
