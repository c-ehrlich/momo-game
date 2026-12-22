import * as THREE from "three";
import { disposeTree, geo, mat, part } from "../engine/kit";
import { buildPerson } from "../game/family/person";
import { personById } from "../game/family/specs";
import { ITEMS } from "../game/items";
import { buildCamera } from "../game/photo";
import type { QuestDef, QuestPic } from "../game/quests";
import { THING_MODELS, scarecrow } from "../game/quests/models";
import type { Look } from "../style/look";
import { wishPicture } from "./wishPictures";

/** Someone's head, by itself. */
function head(id: string) {
  const d = personById(id)!;
  const g = new THREE.Group();
  g.add(buildPerson(d.look, d.outfits[0]).head);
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
  babaJiji: () => heads(["baba", "jiji"]),
};

/** Seen straight from the front (groups and the things that only read face on). */
const FRONT: ReadonlySet<QuestPic> = new Set<QuestPic>(["babaJiji", "family", "jijiScarecrow", "travelWall", "vienna"]);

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
