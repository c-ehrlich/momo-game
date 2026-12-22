import * as THREE from "three";
import { group, mat, part } from "../engine/kit";
import type { Vowel } from "../engine/voice";
import type { Avatar } from "./avatar";

/** A half disc, flat side up: the shape of a laughing mouth. */
let half: THREE.BufferGeometry | null = null;
function halfGeo() {
  half ??= new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  return half;
}

/** The open mouth that shows while someone talks, `w` wide each side of its middle. Faces +Z, hidden until `setMouth`. */
export function openMouth(head: THREE.Object3D, w: number) {
  const g = group(head);
  // Its top edge sits above the middle, so it opens downward from where the resting mouth is.
  part(g, halfGeo(), mat("#8e3b3e", { rough: 0.5 }), 0, w * 0.45, 0, {
    sx: w,
    sy: w * 1.25,
    sz: w * 0.35,
    shadow: false,
  });
  part(g, halfGeo(), mat("#f0959a", { rough: 0.6 }), 0, w * -0.22, w * 0.16, {
    sx: w * 0.55,
    sy: w * 0.42,
    sz: w * 0.24,
    shadow: false,
  });
  g.visible = false;
  return g;
}

/** Width and height of the open mouth for each vowel (ん closes it). */
const SHAPE: Record<Exclude<Vowel, "n">, [number, number]> = {
  a: [1.05, 1.1],
  i: [1.15, 0.5],
  u: [0.6, 0.6],
  e: [1.1, 0.75],
  o: [0.72, 0.95],
};

/** Shape someone's mouth like this vowel, or close it (`null`). */
export function setMouth(av: Avatar, vowel: Vowel | null) {
  const { rest, open } = av.mouth;
  const shape = vowel && vowel !== "n" ? SHAPE[vowel] : null;
  rest.visible = !shape;
  open.visible = !!shape;
  if (shape) open.scale.set(shape[0], shape[1], 1);
}
