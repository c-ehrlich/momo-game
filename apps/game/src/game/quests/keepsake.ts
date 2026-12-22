import * as THREE from "three";
import type { GameCtx } from "../context";
import { photos } from "../photoStore";

/**
 * Keepsakes: photos the story keeps by name (`Story.keepsake(key)`): the intro's selfie with Mama
 * (`intro`), and the photo a quest ends in (its quest id). `keepsakePicture` puts one in a frame in
 * the world: the frame stays hidden until there is a photo, shows the saved one when the level
 * loads, and takes a new one at once (with a sparkle) when it's taken while she's there.
 */

/** The keepsake key of the intro's selfie with Mama. */
export const INTRO_SELFIE = "intro";

/**
 * Fill `frame` (a group the level built, already placed or mounted on a wall) with keepsake `key`: a
 * picture `w` × `h` meters, `z` in front of the frame's middle. `frame` stays hidden until there's a
 * photo to show.
 */
export function keepsakePicture(
  ctx: GameCtx,
  key: string,
  frame: THREE.Object3D,
  o: { w: number; h: number; z: number; sparkle?: readonly string[] },
) {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = Math.round((320 * o.h) / o.w);
  const cg = c.getContext("2d")!;
  cg.fillStyle = "#fffaf0";
  cg.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const pic = new THREE.Mesh(
    new THREE.PlaneGeometry(o.w, o.h),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }),
  );
  pic.position.z = o.z;
  frame.add(pic);
  frame.userData.dynamic = true;
  frame.visible = false;
  const colors = o.sparkle ?? ["#ffd166", "#ff9fb8", "#ffffff"];

  /** Cover the picture with `src`, cropped to fit. */
  const paint = (src: CanvasImageSource, sw: number, sh: number, sparkle = false) => {
    const ar = c.width / c.height;
    let sx = 0;
    let sy = 0;
    let rw = sw;
    let rh = sh;
    if (sw / Math.max(1, sh) > ar) {
      rw = sh * ar;
      sx = (sw - rw) / 2;
    } else {
      rh = sw / ar;
      sy = (sh - rh) / 2;
    }
    cg.drawImage(src, sx, sy, rw, rh, 0, 0, c.width, c.height);
    tex.needsUpdate = true;
    frame.visible = true;
    if (!sparkle) return;
    const at = pic.getWorldPosition(new THREE.Vector3());
    const out = new THREE.Vector3(0, 0, 1).applyQuaternion(pic.getWorldQuaternion(new THREE.Quaternion()));
    for (let i = 0; i < 14; i++)
      ctx.fx.sparkle.spawn(
        at
          .clone()
          .add(new THREE.Vector3((Math.random() - 0.5) * o.w, (Math.random() - 0.5) * o.h, 0))
          .addScaledVector(out, 0.06),
        out
          .clone()
          .multiplyScalar(0.3 + Math.random() * 0.4)
          .add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8)),
        { life: 0.95, size: 0.04, grav: 1.5, color: colors[i % colors.length] },
      );
  };

  /** A saved photo, from the photo store (the level may be gone by the time it's loaded). */
  const load = (id: string) => {
    void photos
      .thumb(id)
      .then((b) => b ?? photos.full(id))
      .then((blob) => {
        if (!blob || !frame.parent) return;
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          if (frame.parent) paint(img, img.naturalWidth, img.naturalHeight);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      })
      .catch(() => {});
  };

  const saved = ctx.story.keepsake(key);
  if (saved) load(saved);
  ctx.story.onKeepsake(key, (id, canvas) => {
    if (canvas) paint(canvas, canvas.width, canvas.height, true);
    else load(id);
  });
}
