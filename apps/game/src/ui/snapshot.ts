import * as THREE from "three";
import { disposeTree } from "../engine/kit";
import { buildAvatar, type Avatar, type AvatarConfig } from "../game/avatar";
import type { Outfit } from "../game/family/types";

/**
 * Pictures of her, taken with the game's renderer and read back into a canvas: her passport photo
 * and the cards in her closet's outfit picker.
 */

/** Render `scene` into a canvas with a transparent background. */
export function snapshot(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  cam: THREE.Camera,
  w: number,
  h: number,
): HTMLCanvasElement {
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4 });
  const prevTarget = renderer.getRenderTarget();
  const prevColor = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, cam);
  const px = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, w, h, px);
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevColor, prevAlpha);
  rt.dispose();

  // Linear → sRGB with a soft shoulder (render targets skip tone mapping), flipped right side up.
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    let v = i / 255;
    v = v < 0.8 ? v : 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.2));
    lut[i] = Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  }
  const img = new ImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((h - 1 - y) * w + x) * 4;
      const d = (y * w + x) * 4;
      const a = px[s + 3];
      if (a === 0) continue;
      // Half-covered edges come back darkened by their alpha; a canvas wants the full color, or
      // every cut-out gets a thin dark rim.
      for (let i = 0; i < 3; i++) img.data[d + i] = lut[Math.min(255, Math.round((px[s + i] * 255) / a))];
      img.data[d + 3] = a;
    }
  }
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.putImageData(img, 0, 0);
  return c;
}

/** Her in a photo studio: soft light from the front. `pose` can tilt her head; the scene is freed afterwards. */
export function studioShot(
  renderer: THREE.WebGLRenderer,
  config: AvatarConfig,
  outfit: Outfit,
  cam: THREE.Camera,
  w: number,
  h: number,
  pose?: (av: Avatar) => void,
) {
  const scene = new THREE.Scene();
  const av = buildAvatar(config, outfit);
  scene.add(av.root);
  pose?.(av);
  scene.add(new THREE.HemisphereLight("#ffffff", "#f3d2c0", 1.6));
  const key = new THREE.DirectionalLight("#fff4e8", 1.5);
  key.position.set(-1.2, 1.8, 2.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#dceeff", 0.5);
  fill.position.set(2, 0.5, 1);
  scene.add(fill);
  const c = snapshot(renderer, scene, cam, w, h);
  disposeTree(av.root);
  return c;
}

const cards = new Map<string, HTMLCanvasElement>();

/** A full-length picture of her in `outfit` for the outfit picker (made once per outfit). */
export function outfitCard(renderer: THREE.WebGLRenderer, config: AvatarConfig, outfit: Outfit): HTMLCanvasElement {
  let c = cards.get(outfit.id);
  if (!c) {
    const W = 240;
    const H = 300;
    const cam = new THREE.PerspectiveCamera(24, W / H, 0.1, 20);
    cam.position.set(0.9, 0.95, 3.4);
    cam.lookAt(0, 0.6, 0);
    c = studioShot(renderer, config, outfit, cam, W, H, (av) => av.head.rotation.set(0.02, 0.1, -0.05));
    cards.set(outfit.id, c);
  }
  return c;
}
