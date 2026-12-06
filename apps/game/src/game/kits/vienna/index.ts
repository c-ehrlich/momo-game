import type * as THREE from "three";
import {
  BAY,
  baroqueHouse,
  caryatid,
  cornerBuilding,
  gruenderzeit,
  gruenderzeitRow,
  streetSign,
  timberDoor,
} from "./buildings";
import { cafeTable, cafeTerrace, kaffeehausFront, melangeTray, newspaperHolder, pastryCase } from "./kaffeehaus";
import { gothicTracery, riesenrad, stephansdom } from "./landmarks";
import { bollard, posterColumn, railsAlong, straightPath, streetLamp, wirePole, wuerstelstand } from "./street";
import { fiaker, tram } from "./vehicles";

/**
 * The Vienna kit: low-poly pieces built from primitives, each a `THREE.Group` facing +z in meters,
 * colored from `palette.ts`, with simple colliders recorded on it (`addColliders` makes them real).
 * See the kit sheet level (`?world=kit-vienna`) for all of them side by side.
 */
export * from "./palette";
export * from "./buildings";
export * from "./kaffeehaus";
export * from "./street";
export * from "./vehicles";
export * from "./landmarks";
export { settsGround, settsMat, SETTS_TILE } from "./textures";
export {
  Repeats,
  addColliders,
  colliderCount,
  collide,
  boxC,
  kinematicBody,
  sagCable,
  triCount,
  type KitCollider,
} from "./shapes";

export type KitRow = "street" | "cafe" | "vehicles" | "buildings" | "landmarks";

export interface KitPiece {
  id: string;
  name: string;
  build: () => THREE.Group;
  /** Triangle budget for its kind (from the kit's rules). */
  budget: number;
  row: KitRow;
}

/** Every piece, in the brief's priority order. */
export const PIECES: KitPiece[] = [
  {
    id: "gz",
    name: "Gründerzeit module",
    build: () => gruenderzeit({ balcony: true, open: 2, flowers: [3] }),
    budget: 2500,
    row: "buildings",
  },
  { id: "row", name: "Gründerzeit row ×5", build: () => gruenderzeitRow(5, 2), budget: 12500, row: "buildings" },
  // Two wing modules and the rounded corner with its dome: budgeted as two modules.
  { id: "corner", name: "Corner building", build: () => cornerBuilding(), budget: 5000, row: "buildings" },
  { id: "baroque", name: "Baroque gable", build: () => baroqueHouse(), budget: 2500, row: "buildings" },
  {
    id: "arch",
    name: "Carriage arch + Innenhof",
    build: () => gruenderzeit({ ground: "arch", roof: "tile" }),
    budget: 2500,
    row: "buildings",
  },
  { id: "door", name: "Timber door", build: () => timberDoor(), budget: 300, row: "street" },
  { id: "cafe", name: "Kaffeehaus front", build: () => kaffeehausFront(), budget: 2500, row: "cafe" },
  { id: "terrace", name: "Café terrace", build: () => cafeTerrace(3), budget: 2500, row: "cafe" },
  { id: "table", name: "Table + 2 chairs", build: cafeTable, budget: 600, row: "cafe" },
  { id: "holder", name: "Newspaper holder", build: newspaperHolder, budget: 300, row: "cafe" },
  { id: "case", name: "Pastry case", build: pastryCase, budget: 300, row: "cafe" },
  { id: "melange", name: "Melange tray", build: melangeTray, budget: 300, row: "cafe" },
  { id: "tram", name: "Tram", build: () => tram(), budget: 2000, row: "vehicles" },
  {
    id: "rails",
    name: "Rails 12 m",
    build: () => railsAlong(straightPath(0, 6, 0, -6, 4)),
    budget: 300,
    row: "vehicles",
  },
  { id: "pole", name: "Wire pole", build: wirePole, budget: 300, row: "street" },
  { id: "column", name: "Poster column", build: posterColumn, budget: 300, row: "street" },
  { id: "wurst", name: "Würstelstand", build: wuerstelstand, budget: 1500, row: "street" },
  { id: "fiaker", name: "Fiaker", build: fiaker, budget: 1500, row: "vehicles" },
  { id: "dom", name: "Stephansdom roof", build: () => stephansdom(), budget: 4000, row: "landmarks" },
  { id: "tracery", name: "Gothic tracery", build: gothicTracery, budget: 1000, row: "landmarks" },
  { id: "rad", name: "Riesenrad", build: () => riesenrad(), budget: 4000, row: "landmarks" },
  { id: "sign", name: "Street sign", build: () => streetSign(), budget: 300, row: "street" },
  { id: "lamp", name: "Street lamp", build: streetLamp, budget: 300, row: "street" },
  { id: "bollard", name: "Bollard", build: bollard, budget: 300, row: "street" },
  { id: "caryatid", name: "Caryatid", build: caryatid, budget: 300, row: "street" },
];

/** Width of `n` Gründerzeit bays (rows are centered on x = 0). */
export const rowWidth = (n: number) => n * BAY;
