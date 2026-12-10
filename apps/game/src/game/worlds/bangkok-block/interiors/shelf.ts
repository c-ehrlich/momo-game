import * as THREE from "three";
import { disposeTree, geo, mat, mergeChildren, part } from "../../../../engine/kit";
import { C, M } from "../../../kits/bangkok";
import { blob, leafGeo, lowCyl, yx } from "../../../kits/bangkok/shapes";
import type { GameCtx } from "../../../context";
import { buildAvatar, DEFAULT_AVATAR, type Avatar } from "../../../avatar";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import { momoOutfit } from "../../../outfits";
import type { Cutaway } from "../../../cutaway";

/**
 * Papa's sideboard in the living room, against the wall to the bedroom: a teak credenza on tapered
 * legs with two doors, chest high, and on it a framed photo of Papa and Momo. On top stands a
 * shallower bookshelf full of books.
 *
 * The credenza stands on the floor with the rest of the room. The bookshelf hangs in the wall's
 * fading group (`wall`), so it fades away with the wall when the camera looks through it into
 * the bedroom.
 *
 * `x0`..`x1` is its width along the wall, `back` the wall's face (z), `F` the floor; it faces +z.
 */
export function sideboard(
  ctx: GameCtx,
  g: THREE.Object3D,
  wall: THREE.Object3D,
  cut: Cutaway,
  F: number,
  x0: number,
  x1: number,
  back: number,
) {
  const W = x1 - x0;
  const cx = (x0 + x1) / 2;
  const box = (
    p: THREE.Object3D,
    m: THREE.Material,
    a: number,
    b: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
  ) => part(p, geo.box(b - a, y1 - y0, z1 - z0), m, (a + b) / 2, F + (y0 + y1) / 2, (z0 + z1) / 2);
  const teak = M.teak();
  const light = M.teakLight();
  const dark = M.teakDark();
  const brass = mat("#c9a24a", { rough: 0.3 });

  // --- The credenza: 1 m tall, 45 cm deep ---
  const D = 0.45;
  const front = back + D;
  const legH = 0.16;
  const top = 0.98;
  // Tapered legs, splayed a little outward.
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lx = cx + sx * (W / 2 - 0.08);
      const lz = (back + front) / 2 + sz * (D / 2 - 0.07);
      part(g, lowCyl(0.018, 0.028, legH, 6), dark, lx + sx * 0.008, F + legH / 2, lz + sz * 0.008, {
        rz: -sx * 0.08,
        rx: sz * 0.08,
      });
    }
  // Carcass, then the top with a little overhang.
  box(g, teak, x0 + 0.01, x1 - 0.01, legH, top - 0.035, back, front - 0.012);
  box(g, teak, x0, x1, top - 0.035, top, back, front + 0.012);
  // Two doors, a hair proud of the carcass, with a gap down the middle and brass knobs by it.
  const gap = 0.006;
  const dy0 = legH + 0.03;
  const dy1 = top - 0.065;
  for (const s of [-1, 1]) {
    const a = s < 0 ? x0 + 0.03 : cx + gap / 2;
    const b = s < 0 ? cx - gap / 2 : x1 - 0.03;
    box(g, light, a, b, dy0, dy1, front - 0.012, front + 0.004);
    part(g, lowCyl(0.016, 0.016, 0.022, 8), brass, cx + s * 0.06, F + 0.66, front + 0.015, { rx: Math.PI / 2 });
  }
  // A shadow line under the top.
  box(g, dark, x0 + 0.03, x1 - 0.03, top - 0.06, top - 0.035, front - 0.02, front - 0.008);
  ctx.physics.box(cx, F + top / 2, (back + front) / 2, W / 2, top / 2, D / 2 + 0.01);

  // --- On top: the photo, a little plant, a bowl for keys ---
  photoFrame(ctx, g, cx - 0.22, F + top, front - 0.12, 0.14);
  part(g, lowCyl(0.06, 0.045, 0.1, 8), mat(C.white, { rough: 0.6 }), x1 - 0.2, F + top + 0.05, front - 0.12);
  for (let i = 0; i < 6; i++)
    leaf(g, 0.17, 0.08, i, yx(x1 - 0.2, F + top + 0.09, front - 0.12, (i / 6) * Math.PI * 2, -0.5 - (i % 2) * 0.35));
  part(g, lowCyl(0.09, 0.05, 0.035, 10), mat(C.potBlue, { rough: 0.4 }), cx + 0.3, F + top + 0.018, front - 0.11);

  // --- The bookshelf: 24 cm deep, sitting on the credenza against the wall, up to 2.2 m ---
  const shelf = new THREE.Group();
  const sd = 0.24;
  const sf = back + sd;
  const t = 0.022;
  const stop = 2.2;
  const shelves = [top, 1.38, 1.78];
  // Sides, back, top (with a little overhang), and the shelves between.
  for (const x of [x0 + t / 2, x1 - t / 2]) box(shelf, teak, x - t / 2, x + t / 2, top, stop - t, back, sf);
  box(shelf, dark, x0 + t, x1 - t, top, stop - t, back, back + 0.012);
  box(shelf, teak, x0 - 0.01, x1 + 0.01, stop - t, stop, back, sf + 0.012);
  for (const y of shelves.slice(1)) box(shelf, teak, x0 + t, x1 - t, y - t, y, back + 0.012, sf);
  // Books on every shelf.
  const rand = seeded(7);
  const colors = ["#c8553d", "#2f6690", "#e9c46a", "#3a7d44", "#f4f1de", "#8e5572", "#264653", "#e07a5f", "#7a6c5d"];
  const bookMats = colors.map((c) => mat(c, { rough: 0.8 }));
  const pageMat = mat("#f3ead2", { rough: 0.9 });
  const inside = { a: x0 + t + 0.01, b: x1 - t - 0.01 };
  shelves.forEach((y0, row) => {
    const h = (shelves[row + 1] ?? stop - t) - y0;
    let x = inside.a;
    // A stack lying flat on the middle shelf, at the right end.
    const end = row === 1 ? inside.b - 0.26 : inside.b;
    // The lowest row leaves a gap in the middle (a little brass elephant stands there).
    const skip = row === 0 ? { a: cx - 0.12, b: cx + 0.12 } : null;
    while (x < end - 0.03) {
      if (skip && x > skip.a && x < skip.b) {
        x = skip.b;
        continue;
      }
      const bw = 0.022 + rand() * 0.03;
      const bh = Math.min(h - 0.04, 0.2 + rand() * 0.14);
      const bd = 0.15 + rand() * 0.05;
      if (x + bw > end) break;
      const m = bookMats[Math.floor(rand() * bookMats.length)];
      // Now and then a book leans on its neighbour at the end of a run.
      const last = x + bw + 0.06 > end || (skip && x + bw + 0.06 > skip.a && x < skip.a);
      if (last && rand() < 0.7) {
        const lean = -0.22;
        const bx = x + (Math.sin(-lean) * bh) / 2 + bw / 2;
        part(shelf, geo.box(bw, bh, bd), m, bx, F + y0 + (Math.cos(lean) * bh) / 2 + 0.004, back + 0.015 + bd / 2, {
          rz: lean,
        });
        x += bw + Math.sin(-lean) * bh + 0.01;
        continue;
      }
      part(shelf, geo.box(bw, bh, bd), m, x + bw / 2, F + y0 + bh / 2, back + 0.015 + bd / 2);
      // A light band across some spines.
      if (rand() < 0.35)
        part(shelf, geo.box(bw + 0.002, 0.018, 0.004), pageMat, x + bw / 2, F + y0 + bh * 0.72, back + 0.015 + bd);
      x += bw + (rand() < 0.15 ? 0.008 : 0.001);
    }
    if (row === 1) {
      // Big picture books lying flat.
      let y = y0;
      for (let i = 0; i < 4; i++) {
        const th = 0.025 + rand() * 0.02;
        const w = 0.22 - i * 0.015;
        part(
          shelf,
          geo.box(w, th, 0.18),
          bookMats[(i * 3 + 1) % bookMats.length],
          inside.b - 0.13 + (rand() - 0.5) * 0.02,
          F + y + th / 2,
          back + 0.11,
          {
            ry: (rand() - 0.5) * 0.12,
          },
        );
        y += th;
      }
    }
  });
  // The little brass elephant, trunk up, on the lowest shelf.
  const ex = cx;
  const ey = F + top;
  const ez = back + 0.12;
  part(shelf, blob(0.05, 1), brass, ex, ey + 0.07, ez, { sx: 1.3, sz: 0.8 });
  part(shelf, blob(0.035, 1), brass, ex + 0.06, ey + 0.1, ez);
  part(shelf, lowCyl(0.008, 0.012, 0.07, 5), brass, ex + 0.095, ey + 0.11, ez, { rz: -0.5 });
  for (const lx of [-0.035, 0.035])
    for (const lz of [-0.02, 0.02]) part(shelf, lowCyl(0.012, 0.012, 0.04, 5), brass, ex + lx, ey + 0.02, ez + lz);
  // A plant trailing over the top.
  part(shelf, lowCyl(0.07, 0.055, 0.1, 8), mat(C.terracotta, { rough: 0.8 }), x1 - 0.2, F + stop + 0.05, back + 0.12);
  for (let i = 0; i < 8; i++)
    leaf(
      shelf,
      0.22,
      0.09,
      i,
      yx(x1 - 0.2, F + stop + 0.09, back + 0.12, (i / 8) * Math.PI * 2 + 0.3, -0.45 - (i % 3) * 0.2),
    );
  ctx.physics.box(cx, F + (top + stop) / 2, back + sd / 2, W / 2, (stop - top) / 2, sd / 2);

  // Into the wall's group, so it fades with the wall.
  mergeChildren(shelf);
  wall.updateWorldMatrix(true, false);
  wall.attach(shelf);
  cut.touch(wall);
}

/**
 * A photo frame standing on its strut, leaning back a little: Papa and Momo, rendered from their
 * own models (once; the picture is kept for later visits).
 */
function photoFrame(ctx: GameCtx, g: THREE.Object3D, x: number, y: number, z: number, ry: number) {
  const fw = 0.34;
  const fh = 0.26;
  const frame = new THREE.Group();
  frame.position.set(x, y, z);
  frame.rotation.y = ry;
  const tilt = new THREE.Group();
  tilt.rotation.x = -0.14;
  frame.add(tilt);
  const wood = mat("#3b2a1f", { rough: 0.5 });
  const border = 0.022;
  // The frame's four sides and its back.
  part(tilt, geo.box(fw, border, 0.018), wood, 0, fh - border / 2, 0);
  part(tilt, geo.box(fw, border, 0.018), wood, 0, border / 2, 0);
  for (const s of [-1, 1]) part(tilt, geo.box(border, fh, 0.018), wood, (s * (fw - border)) / 2, fh / 2, 0);
  part(tilt, geo.box(fw - 0.01, fh - 0.01, 0.006), wood, 0, fh / 2, -0.006);
  const pic = new THREE.MeshStandardMaterial({ roughness: 0.35, map: photoTexture(ctx) });
  part(tilt, new THREE.PlaneGeometry(fw - border * 2, fh - border * 2), pic, 0, fh / 2, 0.001, { shadow: false });
  // The strut behind.
  part(frame, geo.box(0.03, fh * 0.8, 0.006), wood, 0, fh * 0.38, -0.06, { rx: 0.35 });
  g.add(frame);
}

let photo: HTMLCanvasElement | null = null;

/**
 * Papa crouching beside Momo, heads together, his arm round her, her free arm up: a holiday snap
 * on the river at sunset. Only the top halves show, so Papa's crouch is just lowering him.
 */
function photoTexture(ctx: GameCtx) {
  photo ??= takePhoto(ctx);
  const tex = new THREE.CanvasTexture(photo);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function takePhoto(ctx: GameCtx) {
  const W = 400;
  const H = 300;
  const scene = new THREE.Scene();
  // Her summer dress, without the sun hat (it would hide his face).
  const momo = buildAvatar(DEFAULT_AVATAR, { ...momoOutfit("summer"), extras: [] });
  const papaDef = personById("papa")!;
  const papa = buildPerson(papaDef.look, papaDef.outfits.find((o) => o.id === "bangkok") ?? papaDef.outfits[0]);
  scene.add(momo.root, papa.root);
  momo.root.position.set(-0.3, 0, 0.05);
  momo.root.rotation.y = 0.2;
  papa.root.position.set(0.3, 0, -0.1);
  papa.root.rotation.y = -0.3;
  // Crouch him down until his head is just above hers.
  const headY = (a: Avatar) => {
    a.root.updateMatrixWorld(true);
    return a.headCenter.getWorldPosition(new THREE.Vector3()).y;
  };
  papa.root.position.y = headY(momo) + 0.2 - headY(papa);
  // Heads together, a lean toward each other, his arm round her shoulders, her arm up.
  momo.head.rotation.set(0.05, 0.1, -0.2);
  momo.body.rotation.z = -0.06;
  papa.head.rotation.set(0.08, -0.05, 0.22);
  papa.body.rotation.z = 0.16;
  papa.armR.rotation.set(-0.3, 0, -1.25);
  momo.armR.rotation.set(0, 0, -2.6);
  momo.armL.rotation.set(-0.2, 0, 0.35);
  scene.add(new THREE.HemisphereLight("#fff4e0", "#f0c8a8", 1.5));
  const key = new THREE.DirectionalLight("#ffe2b8", 1.6);
  key.position.set(1.5, 1.6, 2.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight("#cfe4ff", 0.4);
  fill.position.set(-2, 0.6, 1);
  scene.add(fill);
  const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 10);
  const mid = (headY(momo) + headY(papa)) / 2;
  cam.position.set(0.02, mid + 0.05, 2.6);
  cam.lookAt(0.02, mid - 0.12, 0);
  const shot = ctx.snapshot(scene, cam, W, H);
  disposeTree(momo.root);
  disposeTree(papa.root);

  // Behind them: the river at sunset, a temple on the far bank.
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const p = c.getContext("2d")!;
  const sky = p.createLinearGradient(0, 0, 0, H * 0.62);
  sky.addColorStop(0, "#f7b2a0");
  sky.addColorStop(1, "#ffd9a0");
  p.fillStyle = sky;
  p.fillRect(0, 0, W, H);
  p.fillStyle = "#fff1c4";
  p.beginPath();
  p.arc(W * 0.83, H * 0.42, 26, 0, Math.PI * 2);
  p.fill();
  // The far bank: low roofs and a temple's spire.
  p.fillStyle = "#c48a6e";
  p.fillRect(0, H * 0.55, W, H * 0.1);
  p.beginPath();
  p.moveTo(W * 0.06, H * 0.56);
  p.lineTo(W * 0.11, H * 0.24);
  p.lineTo(W * 0.16, H * 0.56);
  p.fill();
  p.fillRect(W * 0.03, H * 0.48, W * 0.16, H * 0.1);
  for (const [bx, bw, bh] of [
    [0.55, 0.07, 0.12],
    [0.64, 0.05, 0.18],
    [0.92, 0.08, 0.14],
  ])
    p.fillRect(W * bx, H * (0.56 - bh), W * bw, H * bh);
  // The river.
  const river = p.createLinearGradient(0, H * 0.62, 0, H);
  river.addColorStop(0, "#e9b48c");
  river.addColorStop(1, "#b98468");
  p.fillStyle = river;
  p.fillRect(0, H * 0.62, W, H * 0.38);
  p.fillStyle = "rgba(255,241,196,0.5)";
  for (let i = 0; i < 5; i++) p.fillRect(W * 0.78 + Math.sin(i) * 8, H * (0.66 + i * 0.05), 40 - i * 6, 3);
  p.drawImage(shot, 0, 0);
  // A warm, slightly faded print.
  p.fillStyle = "rgba(255,226,180,0.12)";
  p.fillRect(0, 0, W, H);
  return c;
}

/** A leaf placed by a matrix (kept as position, rotation and scale, so merging keeps it where it is). */
function leaf(p: THREE.Object3D, len: number, w: number, i: number, m: THREE.Matrix4) {
  const l = new THREE.Mesh(leafGeo(len, w), M.leaf([C.leaf, C.leafDark, C.leafLight][i % 3]));
  m.decompose(l.position, l.quaternion, l.scale);
  l.castShadow = true;
  p.add(l);
}

/** Same numbers every visit, so the books don't reshuffle. */
function seeded(s: number) {
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
