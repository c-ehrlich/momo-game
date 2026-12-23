import * as THREE from "three";
import { fullDetail } from "../engine/kit";
import type { Look } from "../style/look";
import { snapshot } from "./snapshot";

/**
 * Pictures of the photo wishes for her notebook, the HUD strip and the viewfinder: the actual
 * model, alone in a little studio, lit with the world's look and cut out like a sticker (a white
 * edge and a soft shadow). Made once per wish when she first visits its world (the models only
 * exist while their world is loaded), and kept in `WishAlbum` so other worlds' pages have them too.
 */

const W = 400;
const H = 300;
const FOV = 26;
/** Longest side of a kept picture, in pixels (a card in the notebook is ~130 CSS px). */
const KEEP = 256;

/**
 * `model` is posed in world space (a static copy, or a moving thing's live object, which is cloned).
 * `from` is the horizontal direction to look from (world space); the camera sits a little above.
 */
export function wishPicture(
  renderer: THREE.WebGLRenderer,
  look: Look,
  model: THREE.Object3D,
  from: THREE.Vector3,
): HTMLCanvasElement {
  return look.asAuthored(() => take(renderer, look, model, from));
}

function take(
  renderer: THREE.WebGLRenderer,
  look: Look,
  model: THREE.Object3D,
  from: THREE.Vector3,
): HTMLCanvasElement {
  const scene = new THREE.Scene();
  const m = model.clone(true);
  m.visible = true;
  // `clone` deep-copies userData through JSON, which turns the look's `baseMat` into a plain object.
  const orig: THREE.Object3D[] = [];
  model.traverse((o) => orig.push(o));
  let i = 0;
  m.traverse((o) => {
    o.visible = true;
    const base = orig[i++]?.userData.baseMat;
    if (base) o.userData.baseMat = base;
    // Close up, so no coarse stand-ins.
    const mesh = o as THREE.Mesh;
    const full = mesh.isMesh ? fullDetail.get(mesh.geometry) : undefined;
    if (full) mesh.geometry = full;
  });
  if (model.parent) {
    // A live object: take its pose in the world.
    model.updateWorldMatrix(true, false);
    model.matrixWorld.decompose(m.position, m.quaternion, m.scale);
  }
  scene.add(m);
  m.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(m);
  const sphere = box.getBoundingSphere(new THREE.Sphere());

  const s = look.current;
  scene.add(new THREE.HemisphereLight(s.light.skyColor, s.light.groundColor, s.light.hemiIntensity * 1.15));
  const sun = new THREE.DirectionalLight(s.light.sunColor, s.light.sunIntensity);
  scene.add(sun, sun.target);
  look.apply(scene);

  const dir = new THREE.Vector3(from.x, 0, from.z).normalize();
  if (!(dir.lengthSq() > 0)) dir.set(0.6, 0, 0.8);
  dir.y = 0.32;
  dir.normalize();
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 0.05, 2000);
  // Start from the bounding sphere, then move in until the box's corners fill the frame (tall thin
  // towers and long trains would otherwise be tiny in the middle of a sphere-sized picture).
  let dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2));
  const corner = new THREE.Vector3();
  for (let k = 0; k < 4; k++) {
    cam.position.copy(sphere.center).addScaledVector(dir, dist);
    cam.lookAt(sphere.center);
    cam.near = Math.max(0.05, dist - sphere.radius * 1.5);
    cam.far = dist + sphere.radius * 1.5;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    let edge = 0;
    for (let c = 0; c < 8; c++) {
      corner.set(c & 1 ? box.max.x : box.min.x, c & 2 ? box.max.y : box.min.y, c & 4 ? box.max.z : box.min.z);
      corner.project(cam);
      edge = Math.max(edge, Math.abs(corner.x), Math.abs(corner.y));
    }
    dist *= 0.15 + 0.85 * (edge / 0.92);
  }
  // Key light from over her left shoulder.
  const side = new THREE.Vector3().crossVectors(dir, THREE.Object3D.DEFAULT_UP).normalize();
  sun.position
    .copy(sphere.center)
    .addScaledVector(dir, 1)
    .addScaledVector(side, 0.8)
    .add(new THREE.Vector3(0, 1.4, 0));
  sun.target.position.copy(sphere.center);

  const raw = snapshot(renderer, scene, cam, W, H);
  return shrink(sticker(trim(raw)), KEEP);
}

/** A white cut-out edge and a soft shadow around whatever isn't transparent. */
export function sticker(src: HTMLCanvasElement) {
  const out = halo(src);
  out.getContext("2d")!.drawImage(src, HALO, HALO);
  return out;
}

/** Room `halo` adds on each side. */
export const HALO = 10;

/** Just a sticker's white border and its shadow: the picture's shape grown a little, on a canvas `HALO` bigger all round. */
export function halo(src: HTMLCanvasElement) {
  const sil = document.createElement("canvas");
  sil.width = src.width;
  sil.height = src.height;
  const s = sil.getContext("2d")!;
  s.drawImage(src, 0, 0);
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "#fff";
  s.fillRect(0, 0, sil.width, sil.height);

  const out = document.createElement("canvas");
  out.width = src.width + HALO * 2;
  out.height = src.height + HALO * 2;
  const o = out.getContext("2d")!;
  o.shadowColor = "rgba(74, 59, 54, 0.35)";
  o.shadowBlur = 6;
  o.shadowOffsetY = 3;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    o.drawImage(sil, HALO + Math.cos(a) * 5, HALO + Math.sin(a) * 5);
    if (i === 0) o.shadowColor = "transparent";
  }
  return out;
}

/** Crop to what isn't transparent. */
function trim(src: HTMLCanvasElement) {
  const d = src.getContext("2d")!.getImageData(0, 0, src.width, src.height).data;
  let x0 = src.width;
  let y0 = src.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < src.height; y++)
    for (let x = 0; x < src.width; x++)
      if (d[(y * src.width + x) * 4 + 3] > 8) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (x1 < x0) return src;
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d")!.drawImage(src, -x0, -y0);
  return out;
}

function shrink(src: HTMLCanvasElement, max: number) {
  const k = Math.min(1, max / Math.max(src.width, src.height));
  if (k === 1) return src;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(src.width * k));
  out.height = Math.max(1, Math.round(src.height * k));
  const o = out.getContext("2d")!;
  o.imageSmoothingQuality = "high";
  o.drawImage(src, 0, 0, out.width, out.height);
  return out;
}

const KEY = "momo.notebook.v1";
/** Bump to make every picture again (after changing how they're made). */
const VERSION = 1;

interface AlbumData {
  v: number;
  /** Pictures by `${world}.${wish}` (data URLs). */
  pics: Record<string, string>;
  /** Wishes the notebook has already shown crossed off (newer ones get their はなまる drawn in). */
  seen: string[];
}

/**
 * What the notebook remembers between visits, in localStorage (separate from the save: it's all
 * remade on the next visit if it's lost). Every access is guarded.
 */
export class WishAlbum {
  private d: AlbumData = { v: VERSION, pics: {}, seen: [] };

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      const d = raw ? (JSON.parse(raw) as Partial<AlbumData>) : null;
      if (d && d.v === VERSION) {
        this.d.pics = d.pics ?? {};
        this.d.seen = Array.isArray(d.seen) ? d.seen : [];
      }
    } catch {
      // Start empty.
    }
  }

  picture(key: string): string | undefined {
    return this.d.pics[key];
  }

  setPicture(key: string, url: string) {
    this.d.pics[key] = url;
    this.write();
  }

  /** Worlds with at least one picture: she has been there. */
  visited(world: string) {
    const p = `${world}.`;
    return Object.keys(this.d.pics).some((k) => k.startsWith(p));
  }

  seen(key: string) {
    return this.d.seen.includes(key);
  }

  markSeen(keys: string[]) {
    const add = keys.filter((k) => !this.d.seen.includes(k));
    if (!add.length) return;
    this.d.seen.push(...add);
    this.write();
  }

  /** Forget which wishes were shown crossed off (progress was reset). Pictures stay. */
  resetSeen() {
    this.d.seen = [];
    this.write();
  }

  private write() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.d));
    } catch {
      // Full or blocked: pictures are just made again next visit.
    }
  }
}
