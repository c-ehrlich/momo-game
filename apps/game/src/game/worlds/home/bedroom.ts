import * as THREE from "three";
import { geo, glows, mat, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { FLOOR, DOOR_H, type Shell } from "./shell";
import { MOMO_OUTFITS } from "../../outfits";
import { hanger, hangingClothes } from "../../clothes";
import { packProp, Spring, glyphStream, later, play, press } from "./bits";
import { t } from "../../../i18n";
import { CRAYONS, PAPER } from "../../drawing";
import { photos } from "../../photoStore";

const FUTON = { x: 5.0, z: -3.2 };
/**
 * Lying on the futon: hips at `seat`, head on the pillow, feet toward `yaw` (the folded quilt).
 * `stand` is where she hops out to in the morning, next to it.
 */
export const BED = {
  seat: new THREE.Vector3(FUTON.x, FLOOR + 0.32, FUTON.z - 0.18),
  yaw: 0,
  stand: new THREE.Vector3(FUTON.x - 0.6, FLOOR, FUTON.z + 0.45),
};

/**
 * Her bedroom: a futon to lie down on (Zzz and a music-box lullaby), a teddy to squeeze, the closet
 * (oshiire) where she changes her outfit, a desk where she draws pictures that get pinned on the wall,
 * and a toy xylophone that plays a little tune one note per tap.
 */
export function bedroom(ctx: GameCtx, shell: Shell) {
  futon(ctx);
  teddy(ctx, 4.15, -4.3);
  closet(ctx);
  desk(ctx, shell);
  xylophone(ctx, 3.75, -1.45);
  selfieFrame(ctx, shell);
  // Window over the futon.
  const win = new THREE.Group();
  win.position.set(FUTON.x, FLOOR + 1.5, -4.92);
  part(win, geo.box(1.0, 0.7, 0.05), mat("#8a5a3c"), 0, 0, 0, { shadow: false });
  part(
    win,
    geo.box(0.9, 0.6, 0.06),
    glows(mat("#cfeaff", { rough: 0.2, emissive: "#e6f6ff", emissiveIntensity: 0.55 }), 0.4),
    0,
    0,
    0,
    { shadow: false },
  );
  part(win, geo.box(0.03, 0.59, 0.07), mat("#8a5a3c"), 0, 0, 0, { shadow: false });
  for (const s of [-1, 1]) part(win, geo.box(0.2, 0.74, 0.03), mat("#ffd6e7"), s * 0.56, 0, 0.05, { shadow: false });
  shell.mount(win);
}

/**
 * A pastel frame on the north wall beside her window: holds the very first selfie she took with
 * Mama during the intro, and stays on her wall from then on.
 */
function selfieFrame(ctx: GameCtx, shell: Shell) {
  const c = document.createElement("canvas");
  c.width = 320;
  c.height = 240;
  const cg = c.getContext("2d")!;
  cg.fillStyle = "#fffaf0";
  cg.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const g = new THREE.Group();
  g.position.set(3.92, FLOOR + 1.4, -4.92);
  g.userData.dynamic = true;
  // Soft pink frame, white mat, and a little heart charm at the top.
  part(g, geo.box(0.46, 0.36, 0.024), mat("#ff9fb8", { rough: 0.65 }), 0, 0, 0, { shadow: false });
  part(g, geo.box(0.4, 0.3, 0.026), mat("#fffaf0", { rough: 0.9 }), 0, 0, 0.002, { shadow: false });
  const pic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.262),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }),
  );
  pic.position.z = 0.017;
  g.add(pic);
  // Little pink heart accent sitting on the top edge.
  for (const sx of [-1, 1])
    part(g, geo.sphere(0.02, 8, 6), mat("#ff6b8b"), sx * 0.014, 0.19, 0.008, { sz: 0.5, shadow: false });
  part(g, geo.cone(0.026, 0.034, 4), mat("#ff6b8b"), 0, 0.168, 0.008, {
    rx: Math.PI,
    ry: Math.PI / 4,
    sz: 0.45,
    shadow: false,
  });
  g.visible = false;
  shell.mount(g);

  const paint = (src: CanvasImageSource, sw: number, sh: number, sparkle = false) => {
    const ar = c.width / c.height;
    const sar = sw / Math.max(1, sh);
    let sx = 0;
    let sy = 0;
    let rw = sw;
    let rh = sh;
    if (sar > ar) {
      rw = sh * ar;
      sx = (sw - rw) / 2;
    } else {
      rh = sw / ar;
      sy = (sh - rh) / 2;
    }
    cg.drawImage(src, sx, sy, rw, rh, 0, 0, c.width, c.height);
    tex.needsUpdate = true;
    g.visible = true;
    if (sparkle) {
      const at = g.getWorldPosition(new THREE.Vector3());
      for (let i = 0; i < 12; i++)
        ctx.fx.sparkle.spawn(
          at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.2, 0.08)),
          new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.3 + Math.random() * 0.6, 0.3 + Math.random() * 0.4),
          { life: 0.9, size: 0.035, grav: 1.5, color: ["#ff9fb8", "#fff2a0", "#ffffff"][i % 3] },
        );
    }
  };

  const loadById = (id: string) => {
    void photos
      .thumb(id)
      .then((b) => b ?? photos.full(id))
      .then((blob) => {
        if (!blob || !g.parent) return;
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(url);
          if (g.parent) paint(img, img.naturalWidth, img.naturalHeight);
        };
        img.onerror = () => URL.revokeObjectURL(url);
        img.src = url;
      })
      .catch(() => {});
  };

  if (ctx.story.mamaSelfie) loadById(ctx.story.mamaSelfie);
  ctx.story.onMamaSelfie((id, canvas) => {
    if (canvas) paint(canvas, canvas.width, canvas.height, true);
    else loadById(id);
  });
}

/** Futon on the tatami: mattress, pillow, quilt folded at the foot, and a paper lamp beside it. */
function futon(ctx: GameCtx) {
  const s = ctx.scene;
  const { x, z } = FUTON;
  part(s, geo.rbox(0.9, 0.09, 1.75, 0.04), mat("#f7f3ea", { rough: 0.95 }), x, FLOOR + 0.045, z);
  part(s, geo.rbox(0.42, 0.09, 0.26, 0.04), mat("#bfe3ff", { rough: 0.95 }), x, FLOOR + 0.12, z - 0.68);
  part(s, geo.rbox(0.92, 0.14, 0.45, 0.06), mat("#ffb3c6", { rough: 0.95 }), x, FLOOR + 0.16, z + 0.6);
  for (let i = 0; i < 6; i++)
    part(
      s,
      geo.sphere(0.03, 8, 6),
      mat("#ffffff"),
      x - 0.3 + (i % 3) * 0.3,
      FLOOR + 0.235,
      z + 0.5 + Math.floor(i / 3) * 0.2,
      { sy: 0.3, shadow: false },
    );
  // Andon: a wooden frame around glowing paper.
  const lx = x + 0.85;
  const lz = z - 1.1;
  const lampMat = glows(
    new THREE.MeshStandardMaterial({ color: "#fff6e2", emissive: "#ffd89a", emissiveIntensity: 0.35, roughness: 0.9 }),
    2,
  );
  const lamp = part(s, geo.box(0.22, 0.36, 0.22), lampMat, lx, FLOOR + 0.28, lz);
  lamp.userData.dynamic = true;
  for (const [dx, dz] of [
    [-0.12, -0.12],
    [0.12, -0.12],
    [-0.12, 0.12],
    [0.12, 0.12],
  ])
    part(s, geo.box(0.03, 0.5, 0.03), mat("#5e3d2a"), lx + dx, FLOOR + 0.25, lz + dz);
  ctx.physics.box(lx, FLOOR + 0.25, lz, 0.14, 0.25, 0.14);

  let asleep = false;
  let sleepT = 0;
  ctx.updaters.push((dt) => {
    const p = ctx.playerPos;
    asleep = !!ctx.isSeated?.() && Math.hypot(p.x - x, p.z - z) < 1.4;
    sleepT = asleep ? sleepT + dt : 0;
    // The lamp dims a little while she sleeps.
    const want = asleep ? 0.2 : 0.35;
    lampMat.emissiveIntensity += (want - lampMat.emissiveIntensity) * Math.min(1, dt * 2);
  });
  glyphStream(
    ctx,
    () => new THREE.Vector3(x + 0.1, FLOOR + 0.55, z - 0.7),
    () => asleep && sleepT > 0.8,
    [
      { text: "Z", color: "#7aa6ff" },
      { text: "z", color: "#a7c4ff" },
    ],
    1.1,
  );
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z + 0.75),
    "😴",
    t("home.sleep"),
    () => {
      ctx.sitPlayer?.(BED.seat, BED.yaw, "lie");
      // Music-box lullaby (made up).
      play(
        ctx.sfx,
        [
          [7, 0, 1],
          [4, 1, 1],
          [7, 2, 2],
          [5, 4, 1],
          [2, 5, 1],
          [5, 6, 2],
          [4, 8, 1],
          [7, 9, 1],
          [12, 10, 2],
          [11, 12, 1],
          [7, 13, 1],
          [4, 14, 3],
        ],
        { beat: 0.32, type: "sine", vol: 0.06, octave: 1 },
      );
    },
    { radius: 0.9, enabled: () => !asleep },
  );
}

/** A soft teddy bear sitting by the pillow. Squeeze: ぎゅっ, hearts. */
function teddy(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, FLOOR, z, 0.3);
  g.userData.dynamic = true;
  const fur = mat("#c98a55", { rough: 1 });
  const light = mat("#efd2ad", { rough: 1 });
  part(g, geo.sphere(0.14, 14, 10), fur, 0, 0.14, 0, { sy: 1.05 });
  part(g, geo.sphere(0.09, 12, 8), light, 0, 0.13, 0.08, { sz: 0.6 });
  part(g, geo.sphere(0.12, 14, 10), fur, 0, 0.36, 0);
  part(g, geo.sphere(0.05, 10, 8), light, 0, 0.34, 0.1, { sz: 0.7 });
  part(g, geo.sphere(0.018, 6, 4), mat("#3b2416"), 0, 0.36, 0.14, { shadow: false });
  for (const sx of [-1, 1]) {
    part(g, geo.sphere(0.045, 10, 8), fur, sx * 0.09, 0.46, 0, { sz: 0.6 });
    part(g, geo.sphere(0.015, 6, 4), mat("#2b1d1b"), sx * 0.045, 0.39, 0.105, { shadow: false });
    part(g, geo.sphere(0.05, 10, 8), fur, sx * 0.13, 0.2, 0.04, { sy: 1.4 });
    part(g, geo.sphere(0.055, 10, 8), fur, sx * 0.08, 0.04, 0.09, { sz: 1.3 });
  }
  part(g, geo.torus(0.05, 0.012), mat("#ff6b8b"), 0, 0.27, 0.02, { rx: Math.PI / 2, shadow: false });
  packProp(g);
  const squish = new Spring(ctx, 180, 7);
  ctx.updaters.push(() => g.scale.set(1 + squish.x * 0.5, 1 - squish.x, 1 + squish.x * 0.5));
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z + 0.6),
    "🧸",
    t("home.hug"),
    () => {
      squish.kick(3.5);
      ctx.sfx.tone(900, 0.12, { vol: 0.07, slideTo: 1300, type: "sine" });
      ctx.sfx.tone(1300, 0.15, { vol: 0.05, slideTo: 900, type: "sine", delay: 0.12 });
      for (let i = 0; i < 3; i++)
        ctx.fx.hearts.spawn(
          new THREE.Vector3(x, FLOOR + 0.6, z),
          new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.9, (Math.random() - 0.5) * 0.5),
          {
            life: 1.2,
            size: 0.09,
            color: "#ff7aa8",
          },
        );
    },
    { radius: 0.7 },
  );
}

/** In front of the closet's open half: where she stands to change, facing the room. */
const MIRROR = new THREE.Vector3(3.72, FLOOR, -3.42);

/**
 * The oshiire, her closet: two sliding fusuma in the west wall. Pressing slides one open over the
 * other and opens the outfit picker (`ctx.dressUp`): her outfits hang on two rails inside, and the
 * hanger of the one she is wearing is bare. A bunny on the shelf pops up to watch: ばあ!
 */
function closet(ctx: GameCtx) {
  const s = ctx.scene;
  const fx = 2.99;
  const z0 = -4.85;
  const z1 = -2.95;
  const mid = (z0 + z1) / 2;
  const pw = (z1 - z0) / 2;
  // Inside: a shelf halfway up. Behind the fusuma that stays shut, futons on it and the toy chest below.
  part(s, geo.box(1.25, 0.05, z1 - z0), mat("#c9a77c"), 2.25, FLOOR + 0.82, mid);
  const cols = ["#ffd6e7", "#cfe9df", "#fff1c9", "#d8e4ff"];
  for (let i = 0; i < 4; i++)
    part(s, geo.rbox(1.0, 0.13, 0.8, 0.05), mat(cols[i], { rough: 0.95 }), 2.2, FLOOR + 0.92 + i * 0.14, mid - pw / 2);
  part(s, geo.rbox(1.15, 0.7, 0.8, 0.04), mat("#e8b04f"), 2.22, FLOOR + 0.35, mid - pw / 2);
  part(s, geo.rbox(1.17, 0.08, 0.82, 0.03), mat("#d4573d"), 2.22, FLOOR + 0.665, mid - pw / 2);
  // Behind the one that opens: her clothes on two rails, above and below the shelf.
  const cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  const railX = 2.5;
  const rails = [FLOOR + 1.74, FLOOR + 0.775];
  for (const y of rails)
    part(s, geo.cyl(0.012, 0.012, pw, 8), mat("#b9bcc4", { rough: 0.3 }), railX, y, mid + pw / 2, {
      rx: Math.PI / 2,
      shadow: false,
    });
  const hung = MOMO_OUTFITS.map((o, i) => {
    const g = group(s, railX + (i % 2) * 0.05, rails[i < 4 ? 0 : 1], mid + 0.13 + (i % 4) * 0.225, Math.PI / 2 - 0.3);
    g.scale.setScalar(0.85);
    hanger(g);
    const clothes = hangingClothes(o, cloth);
    clothes.userData.dynamic = true;
    g.add(clothes);
    return { id: o.id, clothes, swing: new Spring(ctx, 60, 4) };
  });
  // The bunny sits on the shelf under them.
  const bunny = group(s, 2.76, FLOOR + 0.845, z1 - 0.2, Math.PI / 2);
  bunny.scale.setScalar(0.8);
  bunny.userData.dynamic = true;
  const white = mat("#ffffff", { rough: 1 });
  part(bunny, geo.sphere(0.11, 12, 10), white, 0, 0.1, 0);
  part(bunny, geo.sphere(0.09, 12, 10), white, 0, 0.26, 0.02);
  for (const sx of [-1, 1]) {
    part(bunny, geo.capsule(0.025, 0.12), white, sx * 0.04, 0.42, 0, { rz: -sx * 0.15 });
    part(bunny, geo.capsule(0.012, 0.09), mat("#ffb3c6"), sx * 0.04, 0.42, 0.015, { rz: -sx * 0.15 });
    part(bunny, geo.sphere(0.013, 6, 4), mat("#2b1d1b"), sx * 0.035, 0.28, 0.095, { shadow: false });
  }
  part(bunny, geo.sphere(0.012, 6, 4), mat("#ff8fab"), 0, 0.25, 0.105, { shadow: false });
  packProp(bunny);
  // Fusuma: the north one stays, the south one slides in front of it.
  const panels = [z0 + pw / 2, z1 - pw / 2].map((pz, i) => {
    const g = group(s, fx + (i === 0 ? 0.02 : 0.05), 0, pz, Math.PI / 2);
    g.userData.dynamic = true;
    // Up to the lintel, so there is no gap to see her clothes through from above.
    const h = DOOR_H + 0.02;
    part(g, geo.box(pw, h, 0.03), mat("#f4ecd8", { rough: 0.95 }), 0, FLOOR + h / 2, 0, { shadow: false });
    part(g, geo.box(pw, 0.35, 0.035), mat("#f1c3d4", { rough: 0.95 }), 0, FLOOR + 0.3, 0, { shadow: false });
    for (let k = 0; k < 3; k++)
      part(g, geo.sphere(0.06, 10, 6), mat("#ffffff"), -0.25 + k * 0.25, FLOOR + 1.3 + (k % 2) * 0.12, 0.01, {
        sz: 0.2,
        shadow: false,
      });
    part(
      g,
      geo.cyl(0.045, 0.045, 0.02, 12),
      mat("#6b4a33", { rough: 0.4 }),
      (i === 0 ? 1 : -1) * pw * 0.36,
      FLOOR + 0.95,
      0.02,
      { rx: Math.PI / 2, shadow: false },
    );
    for (const e of [-1, 1])
      part(g, geo.box(0.04, h + 0.01, 0.04), mat("#5e3d2a"), (e * pw) / 2, FLOOR + (h + 0.01) / 2, 0, {
        shadow: false,
      });
    packProp(g);
    return g;
  });
  ctx.physics.box(fx, FLOOR + DOOR_H / 2, mid, 0.04, DOOR_H / 2, pw);

  let open = false;
  let k = 0;
  let worn = ctx.outfit();
  const pop = new Spring(ctx, 90, 5);
  const slide = () => ctx.sfx.noise(0.3, { vol: 0.06, freq: 700, q: 0.7, filter: "lowpass" });
  ctx.updaters.push((dt) => {
    k += ((open ? 1 : 0) - k) * (1 - Math.exp(-dt * 8));
    panels[1].position.z = z1 - pw / 2 - k * pw;
    bunny.position.y = FLOOR + 0.845 + Math.max(0, pop.x) * 0.2;
    bunny.rotation.z = pop.x * 0.3;
    // What she wears is off its hanger. Clothes sway when they are taken down or hung back.
    const now = ctx.outfit();
    for (const h of hung) {
      if (now !== worn && (h.id === now || h.id === worn)) h.swing.kick(h.id === now ? 2.5 : -2.5);
      h.clothes.visible = h.id !== now;
      h.clothes.rotation.z = h.swing.x * 0.25;
    }
    worn = now;
  });
  press(
    ctx,
    new THREE.Vector3(3.6, FLOOR, -3.42),
    "👗",
    t("home.change"),
    () => {
      open = true;
      slide();
      later(ctx, 0.35, () => {
        pop.kick(4);
        ctx.sfx.boing();
      });
      // She steps in front of it and turns her back to it, and the camera comes round to look at her.
      void ctx.dressUp({ pos: MIRROR, yaw: Math.PI / 2 }).then(() => {
        open = false;
        slide();
      });
    },
    { radius: 0.9 },
  );
}

// --- Drawing desk ----------------------------------------------------------------------------------

type Stroke = { color: string; width: number; pts: [number, number][] };

/**
 * Her desk by the east wall, with a red randoseru beside it. The paper holds her draft,
 * and the frames show the last three pictures she chose to hang.
 */
function desk(ctx: GameCtx, shell: Shell) {
  const s = ctx.scene;
  const x = 6.62;
  const z = -1.75;
  const top = FLOOR + 0.55;
  const wood = mat("#e2b884");
  part(s, geo.rbox(0.55, 0.04, 1.0, 0.015), wood, x, top, z);
  part(s, geo.box(0.5, top - FLOOR - 0.02, 0.04), wood, x, (FLOOR + top) / 2, z - 0.46);
  part(s, geo.box(0.5, top - FLOOR - 0.02, 0.04), wood, x, (FLOOR + top) / 2, z + 0.46);
  ctx.physics.box(x, (FLOOR + top) / 2, z, 0.28, (top - FLOOR) / 2, 0.5);
  // Stool, crayons in a cup, and the randoseru.
  part(s, geo.cyl(0.16, 0.16, 0.04, 16), mat("#7fc8a9"), x - 0.55, FLOOR + 0.3, z);
  part(s, geo.cyl(0.03, 0.03, 0.3, 8), mat("#7fc8a9"), x - 0.55, FLOOR + 0.15, z);
  part(s, geo.cyl(0.04, 0.035, 0.08, 10), mat("#7aa6ff"), x + 0.12, top + 0.06, z - 0.38);
  for (const [i, { color }] of CRAYONS.entries())
    part(
      s,
      geo.cyl(0.006, 0.006, 0.1, 5),
      mat(color),
      x + 0.1 + (i % 2) * 0.03,
      top + 0.11,
      z - 0.39 + Math.floor(i / 2) * 0.03,
      { shadow: false },
    );
  const r = group(s, x, FLOOR, z + 0.78, -Math.PI / 2);
  part(r, geo.rbox(0.3, 0.32, 0.18, 0.05), mat("#d6303f", { rough: 0.4 }), 0, 0.16, 0);
  part(r, geo.rbox(0.31, 0.2, 0.06, 0.04), mat("#b52634", { rough: 0.4 }), 0, 0.2, 0.08);
  part(r, geo.rbox(0.05, 0.03, 0.02, 0.01), mat("#f2c14e", { rough: 0.3 }), 0, 0.12, 0.115);
  ctx.physics.box(x, FLOOR + 0.16, z + 0.78, 0.1, 0.16, 0.16);

  // The paper on the desk, and three frames on the wall above.
  const SIZE = 192;
  const mk = () => {
    const c = document.createElement("canvas");
    c.width = SIZE;
    c.height = Math.round(SIZE * 0.72);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return { c, g: c.getContext("2d")!, t };
  };
  const paper = mk();
  const paperMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.216),
    new THREE.MeshStandardMaterial({ map: paper.t, roughness: 0.95 }),
  );
  // Flat on the desk, the right way up for her (she sits west of it, facing east).
  paperMesh.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  paperMesh.position.set(x - 0.04, top + 0.022, z + 0.05);
  paperMesh.userData.dynamic = true;
  s.add(paperMesh);
  const paint = (target: ReturnType<typeof mk>, source: HTMLCanvasElement) => {
    target.g.fillStyle = PAPER;
    target.g.fillRect(0, 0, target.c.width, target.c.height);
    target.g.drawImage(source, 0, 0, target.c.width, target.c.height);
    target.t.needsUpdate = true;
  };
  paint(paper, ctx.drawingDesk.draft);
  const frames = [-0.5, 0, 0.5].map((dz, i) => {
    const f = mk();
    const saved = ctx.drawingDesk.frame(i);
    if (saved) paint(f, saved);
    else {
      drawAll(f.g, SIZE, DOODLES[i * 2]());
      f.t.needsUpdate = true;
    }
    const g = new THREE.Group();
    g.position.set(6.92, FLOOR + 1.35 + (i % 2) * 0.12, z + dz);
    g.rotation.y = -Math.PI / 2;
    part(g, geo.box(0.4, 0.31, 0.02), mat(["#ffd166", "#9fd3ff", "#ffb3c6"][i]), 0, 0, 0, { shadow: false });
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.245),
      new THREE.MeshStandardMaterial({ map: f.t, roughness: 0.95 }),
    );
    pic.position.z = 0.012;
    g.add(pic);
    shell.mount(g);
    return f;
  });
  press(
    ctx,
    new THREE.Vector3(x - 0.62, FLOOR, z),
    "🖍️",
    t("home.draw"),
    () =>
      ctx.drawingDesk.open({
        camera: { at: new THREE.Vector3(x, top, z), yaw: -Math.PI / 2, pitch: 1.16, height: 0, zoom: 0.26 },
        closed: (hung) => {
          paint(paper, ctx.drawingDesk.draft);
          if (hung === null) return;
          const source = ctx.drawingDesk.frame(hung);
          if (source) paint(frames[hung], source);
          ctx.sfx.chime();
          const frame = new THREE.Vector3(6.82, FLOOR + 1.35 + (hung % 2) * 0.12, z + (hung - 1) * 0.5);
          for (let i = 0; i < 10; i++)
            ctx.fx.sparkle.spawn(
              frame,
              new THREE.Vector3((Math.random() - 0.5) * 1.2, 0.2 + Math.random(), (Math.random() - 0.5) * 1.2),
              { life: 0.95, size: 0.035, grav: 2, color: CRAYONS[i % CRAYONS.length].color },
            );
        },
      }),
    { radius: 0.75 },
  );
}

/** The starter pictures on the wall, in the same 100 × 72 proportions as the drawing paper. */
function drawAll(g: CanvasRenderingContext2D, size: number, strokes: Stroke[]) {
  const k = size / 100;
  g.fillStyle = PAPER;
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const s of strokes) {
    g.strokeStyle = s.color;
    g.lineWidth = s.width * k;
    g.beginPath();
    g.moveTo(s.pts[0][0] * k, s.pts[0][1] * k);
    for (const [x, y] of s.pts.slice(1)) g.lineTo(x * k, y * k);
    g.stroke();
  }
}

// Doodles, as crayon strokes on a 100 × 72 page. Each call wobbles them a little.
const wob = (pts: [number, number][]) =>
  pts.map(([x, y]) => [x + (Math.random() - 0.5) * 1.6, y + (Math.random() - 0.5) * 1.6] as [number, number]);
const circle = (cx: number, cy: number, r: number, n = 18, ry = r): [number, number][] =>
  wob(
    Array.from(
      { length: n + 1 },
      (_, i) =>
        [cx + Math.cos((i / n) * Math.PI * 2) * r, cy + Math.sin((i / n) * Math.PI * 2) * ry] as [number, number],
    ),
  );

const DOODLES: (() => Stroke[])[] = [
  // Sun with rays over a green hill.
  () => [
    {
      color: "#6bd66b",
      width: 3,
      pts: wob([
        [0, 60],
        [25, 50],
        [50, 56],
        [75, 48],
        [100, 58],
      ]),
    },
    { color: "#ffb300", width: 3, pts: circle(50, 28, 11) },
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return {
        color: "#ffb300",
        width: 2.5,
        pts: wob([
          [50 + Math.cos(a) * 15, 28 + Math.sin(a) * 15],
          [50 + Math.cos(a) * 22, 28 + Math.sin(a) * 22],
        ]),
      };
    }),
  ],
  // A flower.
  () => [
    {
      color: "#3fa55a",
      width: 3,
      pts: wob([
        [50, 70],
        [50, 36],
      ]),
    },
    {
      color: "#3fa55a",
      width: 3,
      pts: wob([
        [50, 56],
        [60, 50],
        [64, 54],
        [50, 58],
      ]),
    },
    ...Array.from({ length: 6 }, (_, i) => {
      const a = (i / 6) * Math.PI * 2;
      return { color: "#ff6b8b", width: 3, pts: circle(50 + Math.cos(a) * 9, 26 + Math.sin(a) * 9, 6, 12) };
    }),
    { color: "#ffd23f", width: 4, pts: circle(50, 26, 4, 10) },
  ],
  // A cat.
  () => [
    { color: "#ff8a3d", width: 3, pts: circle(50, 40, 18, 22, 15) },
    {
      color: "#ff8a3d",
      width: 3,
      pts: wob([
        [36, 30],
        [38, 14],
        [46, 26],
      ]),
    },
    {
      color: "#ff8a3d",
      width: 3,
      pts: wob([
        [64, 30],
        [62, 14],
        [54, 26],
      ]),
    },
    {
      color: "#3b2b26",
      width: 3.5,
      pts: wob([
        [43, 37],
        [43, 39],
      ]),
    },
    {
      color: "#3b2b26",
      width: 3.5,
      pts: wob([
        [57, 37],
        [57, 39],
      ]),
    },
    {
      color: "#ff6b8b",
      width: 2.5,
      pts: wob([
        [46, 46],
        [50, 49],
        [54, 46],
      ]),
    },
    {
      color: "#3b2b26",
      width: 1.5,
      pts: wob([
        [30, 42],
        [42, 43],
      ]),
    },
    {
      color: "#3b2b26",
      width: 1.5,
      pts: wob([
        [70, 42],
        [58, 43],
      ]),
    },
  ],
  // A house with a tree.
  () => [
    {
      color: "#d6303f",
      width: 3,
      pts: wob([
        [22, 34],
        [40, 18],
        [58, 34],
        [22, 34],
      ]),
    },
    {
      color: "#7aa6ff",
      width: 3,
      pts: wob([
        [26, 34],
        [26, 62],
        [54, 62],
        [54, 34],
      ]),
    },
    {
      color: "#8a5a3c",
      width: 3,
      pts: wob([
        [36, 62],
        [36, 48],
        [44, 48],
        [44, 62],
      ]),
    },
    {
      color: "#8a5a3c",
      width: 4,
      pts: wob([
        [76, 62],
        [76, 40],
      ]),
    },
    { color: "#3fa55a", width: 3, pts: circle(76, 32, 10, 16) },
    {
      color: "#6bd66b",
      width: 3,
      pts: wob([
        [0, 64],
        [100, 64],
      ]),
    },
  ],
  // A rainbow.
  () =>
    ["#ff5b5b", "#ff9f40", "#ffd23f", "#6bd66b", "#4fa8ff", "#a67bff"].map((c, i) => ({
      color: c,
      width: 3.5,
      pts: wob(
        Array.from(
          { length: 17 },
          (_, k) =>
            [
              50 - Math.cos((k / 16) * Math.PI) * (40 - i * 4.5),
              62 - Math.sin((k / 16) * Math.PI) * (40 - i * 4.5),
            ] as [number, number],
        ),
      ),
    })),
  // Her family: three tall people and her, holding hands, under a heart.
  () => {
    const out: Stroke[] = [];
    const people: [number, number, string][] = [
      [20, 1, "#4fa8ff"],
      [40, 0.9, "#ff6b8b"],
      [60, 0.9, "#a67bff"],
      [78, 0.6, "#ff9f40"],
    ];
    for (const [px, k, c] of people) {
      const head = 62 - 40 * k;
      out.push({ color: "#3b2b26", width: 2.5, pts: circle(px, head, 5 * Math.max(0.8, k), 12) });
      out.push({
        color: c,
        width: 3,
        pts: wob([
          [px, head + 5],
          [px - 7 * k, 62 - 8 * k],
          [px + 7 * k, 62 - 8 * k],
          [px, head + 5],
        ]),
      });
      out.push({
        color: "#3b2b26",
        width: 2.5,
        pts: wob([
          [px - 3, 62 - 8 * k],
          [px - 4, 66],
          [px - 4, 66],
        ]),
      });
      out.push({
        color: "#3b2b26",
        width: 2.5,
        pts: wob([
          [px + 3, 62 - 8 * k],
          [px + 4, 66],
        ]),
      });
    }
    out.push({
      color: "#3b2b26",
      width: 2,
      pts: wob([
        [20, 44],
        [78, 50],
      ]),
    });
    out.push({
      color: "#ff6b8b",
      width: 3,
      pts: wob([
        [50, 16],
        [44, 9],
        [40, 12],
        [50, 22],
        [60, 12],
        [56, 9],
        [50, 16],
      ]),
    });
    return out;
  },
];

// --- Xylophone -------------------------------------------------------------------------------------

/** A rainbow toy xylophone on the floor: each tap plays the next note of a little tune. */
function xylophone(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, FLOOR, z, 0.4);
  const cols = ["#ff5b5b", "#ff9f40", "#ffd23f", "#6bd66b", "#4ecdc4", "#4fa8ff", "#7a6bff", "#c77bff"];
  for (const s of [-1, 1])
    part(g, geo.rbox(0.62, 0.05, 0.05, 0.02), mat("#c98a55"), 0, 0.03, s * (0.1 - 0.0), { ry: s * 0.12 });
  const bars = cols.map((c, i) => {
    const b = group(g, -0.26 + i * 0.075, 0.07, 0);
    b.userData.dynamic = true;
    part(b, geo.rbox(0.06, 0.025, 0.3 - i * 0.022, 0.01), mat(c, { rough: 0.35 }), 0, 0, 0);
    return { b, spring: new Spring(ctx, 260, 9) };
  });
  // Two mallets lying beside it.
  for (const s of [-1, 1]) {
    part(g, geo.cyl(0.007, 0.007, 0.25, 5), mat("#e2b884"), s * 0.08, 0.02, 0.24, { rz: Math.PI / 2 });
    part(g, geo.sphere(0.022, 8, 6), mat("#ff6b8b"), s * 0.08 + 0.13, 0.02, 0.24);
  }
  ctx.updaters.push(() => {
    for (const { b, spring } of bars) b.position.y = 0.07 + spring.x * 0.05;
  });
  // A made-up tune, as bar numbers (C D E F G A B C').
  const tune = [0, 2, 4, 4, 5, 4, 2, 0, 1, 2, 3, 1, 4, 6, 7, 7, 4, 2, 0];
  const semis = [0, 2, 4, 5, 7, 9, 11, 12];
  let i = 0;
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z + 0.45),
    "🎵",
    t("home.xylophone"),
    () => {
      const n = tune[i];
      i = (i + 1) % tune.length;
      const f = 523.25 * 2 ** (semis[n] / 12);
      ctx.sfx.tone(f, 0.6, { vol: 0.1, type: "sine", attack: 0.002 });
      ctx.sfx.tone(f * 4, 0.12, { vol: 0.02, type: "sine", attack: 0.002 });
      bars[n].spring.kick(-2);
      const p = new THREE.Vector3();
      bars[n].b.getWorldPosition(p);
      ctx.fx.sparkle.spawn(p, new THREE.Vector3(0, 0.8, 0), { life: 0.6, size: 0.04, color: cols[n] });
    },
    { radius: 0.75 },
  );
}
