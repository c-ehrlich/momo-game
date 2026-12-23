import * as THREE from "three";
import { disposeTree, geo, group, mat, part } from "../engine/kit";
import { DEFAULT_AVATAR, buildAvatar } from "../game/avatar";
import { hanger, hangingClothes } from "../game/clothes";
import { momoOutfit } from "../game/outfits";
import { buildPerson } from "../game/family/person";
import { personById } from "../game/family/specs";
import { ITEMS } from "../game/items";
import { buildCamera } from "../game/photo";
import { mangoRice, planCards } from "../game/quests/props";
import type { QuestDef, QuestPic } from "../game/quests";
import { THING_MODELS, scarecrow } from "../game/quests/models";
import {
  archModel,
  cake,
  euroCoin,
  fountainModel,
  lionDoor,
  melange,
  serviceTray,
} from "../game/worlds/vienna/quests/models";
import type { Look } from "../style/look";
import { wishPicture } from "./wishPictures";

/** Someone's head, by itself. */
function head(id: string) {
  const d = personById(id)!;
  const g = new THREE.Group();
  g.add(buildPerson(d.look, d.outfits[0]).head);
  return g;
}

/** Tipped toward the camera. */
function tipped(m: THREE.Object3D, rx = 0.6) {
  const g = new THREE.Group();
  m.rotation.x = rx;
  g.add(m);
  return g;
}

/** Baba's clay pot, like the one on her stove. */
function stew() {
  const g = new THREE.Group();
  const clay = mat("#c95a3d", { rough: 0.45 });
  part(g, geo.cyl(0.16, 0.13, 0.14, 18), clay, 0, 0.08, 0);
  part(g, geo.torus(0.16, 0.014), mat("#f2e3c8", { rough: 0.5 }), 0, 0.15, 0, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) part(g, geo.rbox(0.05, 0.025, 0.06, 0.01), clay, s * 0.175, 0.12, 0);
  part(g, geo.cyl(0.145, 0.145, 0.015, 16), mat("#d9573b", { rough: 0.3 }), 0, 0.142, 0);
  for (let i = 0; i < 6; i++)
    part(
      g,
      geo.sphere(0.024, 8, 6),
      mat(i % 2 ? "#fff2dc" : "#f5a642", { rough: 0.4 }),
      Math.cos(i) * 0.08,
      0.152,
      Math.sin(i) * 0.08,
    );
  return g;
}

/** Heads side by side, tilted in a little. */
function heads(ids: readonly string[]) {
  const g = new THREE.Group();
  ids.forEach((id, i) => {
    const h = head(id);
    const k = i - (ids.length - 1) / 2;
    h.position.x = k * 0.5;
    h.rotation.z = k * 0.14;
    g.add(h);
  });
  return g;
}

/** The canal boat of Bangkok, short and round: a red hull with a canopy, on a bit of water. */
function boat() {
  const g = new THREE.Group();
  const red = mat("#e2463f", { rough: 0.6 });
  part(g, geo.sphere(1, 20, 10), mat("#59b7ae", { rough: 0.4 }), 0, 0, 0, { sx: 1.15, sy: 0.05, sz: 0.62 });
  part(g, geo.sphere(1, 20, 12), red, 0, 0.14, 0, { sx: 0.95, sy: 0.24, sz: 0.36 });
  part(g, geo.sphere(1, 20, 10), mat("#f7e3bd", { rough: 0.8 }), 0, 0.2, 0, { sx: 0.82, sy: 0.2, sz: 0.28 });
  for (const x of [-0.5, 0.4]) for (const z of [-0.24, 0.24]) part(g, geo.cyl(0.025, 0.025, 0.6, 6), red, x, 0.6, z);
  part(g, geo.rbox(1.15, 0.09, 0.66, 0.04), mat("#ffd23f", { rough: 0.6 }), -0.05, 0.92, 0);
  return g;
}

/** A rubber duck ring on the pool. */
function pool() {
  const g = new THREE.Group();
  const yellow = mat("#ffd23f", { rough: 0.45 });
  part(g, geo.cyl(0.85, 0.85, 0.05, 28), mat("#58cbe0", { rough: 0.2 }), 0, 0, 0);
  part(g, geo.torus(0.42, 0.17), yellow, 0, 0.14, 0, { rx: Math.PI / 2 });
  part(g, geo.sphere(0.25, 16, 12), yellow, 0.1, 0.55, 0.42);
  part(g, geo.sphere(0.1, 12, 8), mat("#ff8a2a", { rough: 0.5 }), 0.12, 0.51, 0.66, { sx: 1.3, sy: 0.5 });
  for (const s of [-1, 1]) part(g, geo.sphere(0.035, 8, 6), mat("#2b1d1b"), 0.1 + s * 0.11, 0.61, 0.63);
  return g;
}

/** A Skytrain car on its viaduct. */
function skytrain() {
  const g = new THREE.Group();
  const glass = mat("#37506b", { rough: 0.2 });
  part(g, geo.rbox(1.7, 0.62, 0.56, 0.12), mat("#e2463f", { rough: 0.5 }), 0, 0.62, 0);
  part(g, geo.box(1.72, 0.1, 0.57), mat("#ffffff"), 0, 0.42, 0);
  for (const x of [-0.6, -0.2, 0.2, 0.6]) part(g, geo.rbox(0.27, 0.22, 0.03, 0.01), glass, x, 0.7, 0.28);
  part(g, geo.rbox(0.03, 0.24, 0.4, 0.01), glass, 0.85, 0.7, 0);
  part(g, geo.box(2, 0.18, 0.7), mat("#b9bfc6"), 0, 0.2, 0);
  part(g, geo.box(0.36, 0.5, 0.5), mat("#a3aab3"), 0, -0.14, 0);
  return g;
}

/** Two plastic chairs up on a roof, under the sun. */
function rooftop() {
  const g = new THREE.Group();
  part(g, geo.box(1.5, 0.7, 0.9), mat("#f0cfa0"), 0, -0.35, 0);
  part(g, geo.box(1.62, 0.1, 1.02), mat("#c96f4a"), 0, 0.02, 0);
  for (const x of [-0.45, 0, 0.45]) part(g, geo.box(0.24, 0.3, 0.04), mat("#4d878c"), x, -0.32, 0.45);
  for (const [x, c] of [
    [-0.38, "#fffaf0"],
    [0.38, "#e2463f"],
  ] as const) {
    const ch = group(g, x, 0.07, 0.05, x < 0 ? 0.35 : -0.35);
    const m = mat(c, { rough: 0.5 });
    part(ch, geo.box(0.4, 0.05, 0.36), m, 0, 0.26, 0);
    part(ch, geo.box(0.4, 0.42, 0.05), m, 0, 0.5, -0.17);
    for (const lx of [-0.17, 0.17])
      for (const lz of [-0.14, 0.14]) part(ch, geo.box(0.05, 0.26, 0.05), m, lx, 0.13, lz);
  }
  part(g, geo.sphere(0.2, 16, 12), mat("#ffc83a", { emissive: "#ffb020", emissiveIntensity: 0.4 }), 0.05, 1.0, -0.3);
  return g;
}

/** Two heads, cheek to cheek. */
function pair(a: THREE.Object3D, b: THREE.Object3D) {
  const g = new THREE.Group();
  for (const [h, s] of [
    [a, -1],
    [b, 1],
  ] as const) {
    h.position.x = s * 0.27;
    h.rotation.z = s * 0.08;
    g.add(h);
  }
  return g;
}

const MODELS: Record<QuestPic, () => THREE.Object3D> = {
  ...THING_MODELS,
  baba: () => head("baba"),
  jiji: () => head("jiji"),
  mama: () => head("mama"),
  family: () => heads(["baba", "mama", "jiji"]),
  jijiScarecrow: () => {
    const g = new THREE.Group();
    const s = scarecrow();
    s.scale.setScalar(0.6);
    s.position.set(0.35, -0.9, 0);
    const h = head("jiji");
    h.position.x = -0.25;
    g.add(s, h);
    return g;
  },
  bread: () => {
    // Tipped toward the camera, or its curve doesn't show and it looks like a potato.
    const g = new THREE.Group();
    const m = ITEMS.bread.model();
    m.rotation.set(1.15, 0, 0.35);
    g.add(m);
    return g;
  },
  tomato: ITEMS.tomato.model,
  stew,
  camera: buildCamera,
  babaJiji: () => pair(head("baba"), head("jiji")),
  papa: () => head("papa"),
  papaMomo: () => {
    const momo = new THREE.Group();
    momo.add(buildAvatar(DEFAULT_AVATAR).head);
    return pair(momo, head("papa"));
  },
  plan: planCards,
  boat,
  pool,
  mango: mangoRice,
  squirt: () => {
    // From the side, tipped up: from the front it's only a nozzle.
    const g = new THREE.Group();
    const m = ITEMS.squirtGun.model();
    m.rotation.set(-0.35, Math.PI / 2, 0, "YXZ");
    g.add(m);
    return g;
  },
  // --- Vienna (`game/worlds/vienna/quests/models.ts`) ---
  tobi: () => head("tobi"),
  omi: () => head("omi"),
  papaTobi: () => pair(head("papa"), head("tobi")),
  fountain: fountainModel,
  arch: archModel,
  door: () => lionDoor().root,
  // Seen a little from above, or a plate is only a line.
  cup: () => tipped(melange()),
  cake: () => tipped(cake("sacher")),
  tray: () => tipped(serviceTray("sacher").root),
  snowball: ITEMS.snowball.model,
  coins: () => {
    const g = new THREE.Group();
    const one = euroCoin(false);
    one.position.set(0.045, 0.012, 0.03);
    g.add(euroCoin(true), one);
    return tipped(g, 1.1);
  },
  skytrain,
  rooftop,
  // Her yukata on its hanger, as in her closet.
  yukata: () => {
    const g = new THREE.Group();
    hanger(g);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
    g.add(hangingClothes(momoOutfit("yukata"), m));
    return g;
  },
  everyone: () => {
    const g = new THREE.Group();
    const back = heads(["papa", "omi", "tobi"]);
    back.position.set(0, 0.34, -0.2);
    g.add(back, heads(["jiji", "mama", "baba"]));
    return g;
  },
};

/** Seen straight from the front (groups and the things that only read face on). */
const FRONT: ReadonlySet<QuestPic> = new Set<QuestPic>([
  "babaJiji",
  "papaMomo",
  "papaTobi",
  "plan",
  "family",
  "jijiScarecrow",
  "travelWall",
  "vienna",
  "everyone",
  "foxMask",
  "firework",
  "yukata",
]);

/** Stickers of what's on her quest lists (`game/quests.ts`), made like the wish pictures. Each is made once per visit. */
export class QuestPictures {
  private made = new Map<QuestPic, string>();

  constructor(
    private renderer: THREE.WebGLRenderer,
    private look: () => Look,
  ) {}

  /** Make a quest's pictures now (while a level loads), so the game doesn't stutter when she's asked. */
  prepare(q: QuestDef) {
    for (const id of [q.giver.pic, q.prize, ...q.steps.flatMap((s) => [s.to, ...s.things.map((x) => x.pic)])])
      this.get(id);
  }

  get(id: QuestPic): string {
    let url = this.made.get(id);
    if (!url) {
      const m = MODELS[id]();
      const from = new THREE.Vector3(FRONT.has(id) ? 0 : 0.3, id.startsWith("face") ? 0.1 : 0, 1);
      url = wishPicture(this.renderer, this.look(), m, from).toDataURL("image/png");
      disposeTree(m);
      this.made.set(id, url);
    }
    return url;
  }
}
