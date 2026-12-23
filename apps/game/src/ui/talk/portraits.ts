import * as THREE from "three";
import { disposeTree } from "../../engine/kit";
import { buildAvatar, DEFAULT_AVATAR, type Avatar } from "../../game/avatar";
import type { Vowel } from "../../engine/voice";
import { buildPerson } from "../../game/family/person";
import { personById } from "../../game/family/specs";
import type { Outfit } from "../../game/family/types";
import type { Mood, SpeakerId } from "../../game/talk/types";
import type { Look } from "../../style/look";
import { snapshot } from "../snapshot";
import { HALO, halo } from "../wishPictures";
import { blinks, express, type Pose } from "./expressions";

/** What a portrait's face is doing. `shut`: between two syllables. `rest`: done talking. */
export type Face = "rest" | "shut" | "blink" | "a" | "i" | "o";
/** Cut-outs, and the white sticker borders that go under them. Places are in pixels of a box `BOX` wide and high: a picture with its border (`PAD` bigger all round). */
export interface Portrait {
  /** The shoulders, without the head. */
  body: HTMLCanvasElement;
  bodyHalo: HTMLCanvasElement;
  /** The whole head, for behind the shoulders: hair down the back, all of the neck. */
  back: HTMLCanvasElement;
  /** What's in front of the shoulders, with every face it makes. */
  heads: Record<Face, HTMLCanvasElement>;
  headHalo: HTMLCanvasElement;
  /** Where the head turns. */
  neck: [x: number, y: number];
  mouth: [x: number, y: number];
  /** How far the head reaches toward the bubble, at the height of the mouth. */
  edge: number;
}

const POSES: Record<Face, Pose> = {
  rest: { mouth: "rest", blink: false },
  shut: { mouth: null, blink: false },
  blink: { mouth: "rest", blink: true },
  a: { mouth: "a", blink: false },
  i: { mouth: "i", blink: false },
  o: { mouth: "o", blink: false },
};
/** Which picture stands for each vowel. */
export const FACE_OF: Record<Vowel, Face> = { a: "a", e: "i", i: "i", o: "o", u: "o", n: "shut" };

const SIZE = 340;
export const PAD = HALO;
export const BOX = SIZE + PAD * 2;

/**
 * The speakers' portraits: head and shoulders of the real models, in the world's look, one picture
 * per mouth shape so they can talk without drawing 3D every frame (`Puppet` moves them). Made ahead with `want`, a few
 * pictures at a time, and kept until the level changes.
 */
export class Portraits {
  private made = new Map<string, Portrait>();
  private queue: (() => void)[] = [];

  constructor(
    private renderer: THREE.WebGLRenderer,
    private look: () => Look,
    private heroOutfit: () => Outfit,
  ) {}

  /** `worn`: what they have on in the world (their usual outfit when they're not there). */
  private outfit(who: SpeakerId, worn?: Outfit) {
    return who === "hero" ? this.heroOutfit() : (worn ?? personById(who)!.outfits[0]);
  }

  private key(who: SpeakerId, mood: Mood, worn?: Outfit) {
    return `${who}/${this.outfit(who, worn).id}/${mood}`;
  }

  /** Make this one soon (one is made per frame). */
  want(who: SpeakerId, mood: Mood, worn?: Outfit) {
    this.queue.push(() => this.get(who, mood, worn));
  }

  update() {
    this.queue.shift()?.();
  }

  /** The level (and its look) is going. */
  clear() {
    this.made.clear();
    this.queue = [];
  }

  get(who: SpeakerId, mood: Mood, worn?: Outfit): Portrait {
    const key = this.key(who, mood, worn);
    let f = this.made.get(key);
    if (!f) this.made.set(key, (f = this.look().asAuthored(() => this.take(who, mood, worn))));
    return f;
  }

  private take(who: SpeakerId, mood: Mood, worn?: Outfit): Portrait {
    const outfit = this.outfit(who, worn);
    const av: Avatar =
      who === "hero" ? buildAvatar(DEFAULT_AVATAR, outfit) : buildPerson(personById(who)!.look, outfit);
    // She stands on the right and looks left; everyone else the other way round.
    const side = who === "hero" ? -1 : 1;
    const pose = express(av, mood, side, who === "hero" ? "dot" : personById(who)!.look.eyes.style);

    const scene = new THREE.Scene();
    scene.add(av.root);
    const light = this.look().current.light;
    scene.add(new THREE.HemisphereLight(light.skyColor, light.groundColor, light.hemiIntensity));
    const sun = new THREE.DirectionalLight(light.sunColor, light.sunIntensity * 0.9);
    scene.add(sun, sun.target);
    this.look().apply(scene);
    scene.updateMatrixWorld(true);

    const c = av.headCenter.getWorldPosition(new THREE.Vector3());
    sun.position.copy(c).add(new THREE.Vector3(0.5 * side, 1, 1.6));
    sun.target.position.copy(c);
    const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 10);
    // Low enough to see the shoulders under the chin.
    cam.position.set(c.x, c.y - 0.02, c.z + 2.25);
    cam.lookAt(c.x, c.y - 0.075, c.z);

    cam.updateMatrixWorld();
    const place = (o: THREE.Object3D): [number, number] => {
      const v = o.getWorldPosition(new THREE.Vector3()).project(cam);
      return [PAD + (0.5 + v.x / 2) * SIZE, PAD + (0.5 - v.y / 2) * SIZE];
    };

    const shoot = () => snapshot(this.renderer, scene, cam, SIZE, SIZE);
    av.head.visible = false;
    const body = shoot();
    av.head.visible = true;
    // The head alone, then without what the shoulders hide: they are still there, unseen.
    const ghost = new THREE.MeshBasicMaterial({ colorWrite: false });
    const hide = (o: THREE.Object3D) => {
      if (o === av.head) return;
      if ((o as THREE.Mesh).isMesh) {
        (o as THREE.Mesh).material = ghost;
        // First, or the hair is already drawn when it should be hidden.
        o.renderOrder = -1;
      }
      o.children.forEach(hide);
    };
    hide(av.root);
    pose(POSES.rest);
    ghost.visible = false;
    const back = shoot();
    ghost.visible = true;
    const heads = {} as Portrait["heads"];
    for (const [face, x] of Object.entries(POSES) as [Face, Pose][]) {
      if (face === "blink" && !blinks(mood)) heads.blink = heads.rest;
      else {
        pose(x);
        heads[face] = shoot();
      }
    }
    const [neck, mouth] = [place(av.head), place(av.mouth.open)];
    ghost.dispose();
    disposeTree(av.root);
    const headHalo = halo(back);
    return { body, bodyHalo: halo(body), back, heads, headHalo, neck, mouth, edge: edgeAt(headHalo, mouth[1], side) };
  }
}

/** Where the picture ends on its left (-1) or right (1) at height `y`. */
function edgeAt(pic: HTMLCanvasElement, y: number, side: 1 | -1) {
  const { width } = pic;
  const row = pic.getContext("2d")!.getImageData(0, Math.round(y), width, 1).data;
  let x = side > 0 ? width - 1 : 0;
  while (x > 0 && x < width && row[x * 4 + 3] < 200) x -= side;
  return x;
}
