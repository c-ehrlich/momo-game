import * as THREE from "three";
import { disposeTree } from "../../engine/kit";
import { buildAvatar, DEFAULT_AVATAR, type Avatar } from "../../game/avatar";
import type { Vowel } from "../../engine/voice";
import { buildPerson } from "../../game/family/person";
import { personById } from "../../game/family/specs";
import type { Outfit } from "../../game/family/types";
import { setMouth } from "../../game/mouth";
import type { Mood, SpeakerId } from "../../game/talk/types";
import type { Look } from "../../style/look";
import { snapshot } from "../snapshot";
import { sticker } from "../wishPictures";

/** What a portrait's face is doing. */
export type Face = "rest" | "blink" | "a" | "i" | "o";
export interface Portrait {
  pics: Record<Face, HTMLCanvasElement>;
  /** Where the mouth is, and how far the head reaches toward the bubble beside it (0 to 1 across the picture). */
  mouth: [x: number, y: number];
  edge: number;
}

const FACES: Record<Face, Vowel | null> = { rest: null, blink: null, a: "a", i: "i", o: "o" };
/** Which picture stands for each vowel. */
export const FACE_OF: Record<Vowel, Face> = { a: "a", e: "i", i: "i", o: "o", u: "o", n: "rest" };

const W = 340;
const H = 340;

/** How each mood holds the head (turned toward the bubble by `yaw`), and how wide the eyes are. */
const POSES: Record<Mood, { pitch: number; yaw: number; roll: number; eyes: number }> = {
  calm: { pitch: 0.03, yaw: 0.26, roll: 0, eyes: 1 },
  happy: { pitch: -0.05, yaw: 0.22, roll: 0.09, eyes: 1 },
  wow: { pitch: -0.13, yaw: 0.16, roll: -0.03, eyes: 1.2 },
  love: { pitch: 0.05, yaw: 0.2, roll: 0.16, eyes: 0.3 },
  ask: { pitch: 0.0, yaw: 0.28, roll: -0.16, eyes: 1.05 },
};

/**
 * The speakers' portraits: head and shoulders of the real models, in the world's look, one picture
 * per mouth shape so they can talk without drawing 3D every frame. Made ahead with `want`, a few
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

  private outfit(who: SpeakerId) {
    return who === "hero" ? this.heroOutfit() : personById(who)!.outfits[0];
  }

  private key(who: SpeakerId, mood: Mood) {
    return `${who}/${this.outfit(who).id}/${mood}`;
  }

  /** Make this one soon (one is made per frame). */
  want(who: SpeakerId, mood: Mood) {
    this.queue.push(() => this.get(who, mood));
  }

  update() {
    this.queue.shift()?.();
  }

  /** The level (and its look) is going. */
  clear() {
    this.made.clear();
    this.queue = [];
  }

  get(who: SpeakerId, mood: Mood): Portrait {
    const key = this.key(who, mood);
    let f = this.made.get(key);
    if (!f) this.made.set(key, (f = this.take(who, mood)));
    return f;
  }

  private take(who: SpeakerId, mood: Mood): Portrait {
    const outfit = this.outfit(who);
    const av: Avatar =
      who === "hero" ? buildAvatar(DEFAULT_AVATAR, outfit) : buildPerson(personById(who)!.look, outfit);
    const p = POSES[mood];
    // She stands on the right and looks left; everyone else the other way round.
    const side = who === "hero" ? -1 : 1;
    av.head.rotation.set(p.pitch, p.yaw * side * 0.6, p.roll * side);
    av.root.rotation.y = p.yaw * side * 0.6;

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
    const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 10);
    // Low enough to see the shoulders under the chin.
    cam.position.set(c.x, c.y - 0.02, c.z + 2.25);
    cam.lookAt(c.x, c.y - 0.075, c.z);

    // The eyes that are already happy arcs stay as they are.
    const arcs = who !== "hero" && personById(who)!.look.eyes.style === "smile";
    const open = av.eyes.map((e) => e.scale.y);
    const pics = {} as Portrait["pics"];
    for (const [face, vowel] of Object.entries(FACES) as [Face, Vowel | null][]) {
      setMouth(av, vowel);
      const k = face === "blink" ? 0.1 : arcs ? 1 : p.eyes;
      av.eyes.forEach((e, i) => (e.scale.y = open[i] * k));
      const pic = snapshot(this.renderer, scene, cam, W, H);
      pics[face] = sticker(pic);
    }
    cam.updateMatrixWorld();
    const m = av.mouth.open.getWorldPosition(new THREE.Vector3()).project(cam);
    disposeTree(av.root);
    // The sticker's border makes its picture a little bigger all round.
    const { width, height } = pics.rest;
    const mouth: Portrait["mouth"] = [0.5 + (m.x * W) / 2 / width, 0.5 - (m.y * H) / 2 / height];
    return { pics, mouth, edge: edgeAt(pics.rest, mouth[1], side) };
  }
}

/** Where the picture ends on its left (-1) or right (1) at height `v`, 0 to 1 across. */
function edgeAt(pic: HTMLCanvasElement, v: number, side: 1 | -1) {
  const { width } = pic;
  const row = pic.getContext("2d")!.getImageData(0, Math.round(v * pic.height), width, 1).data;
  let x = side > 0 ? width - 1 : 0;
  while (x > 0 && x < width && row[x * 4 + 3] < 200) x -= side;
  return x / width;
}
