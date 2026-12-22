import * as THREE from "three";
import { geo, glows, mat, mergeChildren, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { FLOOR, WALL_H, type Shell } from "./shell";
import { Spring, canvasTexture, later, packClock, packProp, play, press, type Tune } from "./bits";
import { t } from "../../../i18n";

const TV = { x: 1.0, z: -0.24 };
const KOTATSU = { x: 1.0, z: 1.6 };
/** The east cushion, clear of the quilt: the napping cat curls up on it, lying along the kotatsu. */
const CAT_CUSHION = 1.05;
export const CAT_SPOT = { x: KOTATSU.x + CAT_CUSHION, z: KOTATSU.z, y: FLOOR + 0.08, yaw: 0.45 };

/**
 * The living room: a kotatsu (sit with your legs under the warm quilt, eat mikan), a TV with
 * channels to flip through, a cuckoo clock, a wobbly daruma in the tokonoma alcove, and on the
 * veranda a wind chime and a pig-shaped mosquito coil holder puffing smoke.
 */
export function living(ctx: GameCtx, shell: Shell) {
  television(ctx);
  kotatsu(ctx);
  cuckooClock(ctx, shell, -1.6);
  tokonoma(ctx, shell);
  windChime(ctx, -0.4, 4.32);
  mosquitoPig(ctx, -2.7, 4.2);
  // A big potted plant in the corner.
  const pot = group(ctx.scene, 6.55, FLOOR, 3.05);
  part(pot, geo.cyl(0.2, 0.15, 0.36, 14), mat("#d9825b"), 0, 0.18, 0);
  part(pot, geo.cyl(0.18, 0.18, 0.02, 14), mat("#5a3d2b", { rough: 1 }), 0, 0.353, 0, { shadow: false });
  // A trunk, and a stalk out to each leaf.
  part(pot, geo.cyl(0.03, 0.045, 0.62, 8), mat("#7a5a3c", { rough: 0.9 }), 0, 0.66, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const ly = 0.62 + (i % 3) * 0.12;
    part(pot, geo.sphere(0.2, 10, 6), mat(i % 2 ? "#4f9a58" : "#5fae62"), Math.cos(a) * 0.2, ly, Math.sin(a) * 0.2, {
      sy: 0.35,
      ry: -a,
      rz: 0.5,
    });
    part(pot, geo.cyl(0.012, 0.012, 0.2, 5), mat("#4a8a4f"), Math.cos(a) * 0.08, ly - 0.05, Math.sin(a) * 0.08, {
      ry: -a,
      rz: -1.0,
      shadow: false,
    });
  }
  ctx.physics.cylinder(6.55, FLOOR + 0.3, 3.05, 0.3, 0.22);
}

// --- TV --------------------------------------------------------------------------------------------

type Channel = (g: CanvasRenderingContext2D, w: number, h: number, t: number) => void;

/** A low cabinet with a TV on it. Each press flips to the next channel (and back to off). */
function television(ctx: GameCtx) {
  const s = ctx.scene;
  const { x, z } = TV;
  part(s, geo.rbox(1.5, 0.4, 0.4, 0.03), mat("#9b6a45"), x, FLOOR + 0.2, z);
  for (const dx of [-0.37, 0.37])
    part(s, geo.box(0.66, 0.3, 0.01), mat("#b98257"), x + dx, FLOOR + 0.2, z + 0.2, { shadow: false });
  ctx.physics.box(x, FLOOR + 0.2, z, 0.75, 0.2, 0.2);
  const ty = FLOOR + 0.4;
  part(s, geo.rbox(0.3, 0.03, 0.16, 0.01), mat("#2a2a2e"), x, ty + 0.015, z);
  part(s, geo.box(0.05, 0.08, 0.04), mat("#2a2a2e"), x, ty + 0.06, z);
  part(s, geo.rbox(1.04, 0.64, 0.06, 0.02), mat("#2a2a2e", { rough: 0.3 }), x, ty + 0.42, z);
  const W = 192;
  const H = 108;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: "#ffffff",
    emissiveMap: tex,
    emissiveIntensity: 0,
    roughness: 0.25,
    color: "#ffffff",
  });
  glows(screen, 0.3);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.54), screen);
  mesh.position.set(x, ty + 0.42, z + 0.032);
  mesh.userData.dynamic = true;
  s.add(mesh);

  const channels: Channel[] = [rainbowShow, fishShow, danceShow, kittyShow];
  const jingles: Tune[] = [
    [
      [0, 0, 1],
      [4, 1, 1],
      [7, 2, 1],
      [12, 3, 2],
    ],
    [
      [7, 0, 1],
      [5, 1, 1],
      [3, 2, 1],
      [5, 3, 2],
    ],
    [
      [0, 0, 0.5],
      [0, 0.5, 0.5],
      [7, 1, 1],
      [5, 2, 0.5],
      [7, 2.5, 1.5],
    ],
    [
      [12, 0, 1],
      [7, 1, 1],
      [12, 2, 2],
    ],
  ];
  let ch = -1; // -1 = off
  let acc = 0;
  let flash = 0;
  const off = () => {
    g.fillStyle = "#1c1d22";
    g.fillRect(0, 0, W, H);
    g.fillStyle = "rgba(255,255,255,0.06)";
    g.fillRect(14, 10, 50, 6);
    tex.needsUpdate = true;
  };
  off();
  ctx.updaters.push((dt, t) => {
    flash = Math.max(0, flash - dt * 3);
    if (ch < 0) {
      screen.emissiveIntensity = flash * 0.8;
      return;
    }
    screen.emissiveIntensity = 0.85;
    acc += dt;
    if (acc < 1 / 15) return;
    acc = 0;
    channels[ch](g, W, H, t);
    if (flash > 0) {
      g.fillStyle = `rgba(255,255,255,${flash})`;
      g.fillRect(0, 0, W, H);
    }
    tex.needsUpdate = true;
  });
  press(ctx, new THREE.Vector3(x, FLOOR, z + 0.75), "📺", t("home.tv"), () => {
    ch = ch + 1 >= channels.length ? -1 : ch + 1;
    flash = 1;
    acc = 1;
    ctx.sfx.tone(1200, 0.04, { vol: 0.04, type: "square" });
    if (ch < 0) {
      off();
      ctx.sfx.tone(300, 0.2, { vol: 0.05, slideTo: 80 });
    } else play(ctx.sfx, jingles[ch], { beat: 0.13, type: "square", vol: 0.035, octave: 1 });
  });
}

const rainbowShow: Channel = (g, w, h, t) => {
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#6cc4ff");
  sky.addColorStop(1, "#d8f2ff");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const cols = ["#ff5b5b", "#ff9f40", "#ffe14d", "#6bd66b", "#4fa8ff", "#a67bff"];
  g.lineWidth = 6;
  for (const [i, col] of cols.entries()) {
    g.strokeStyle = col;
    g.beginPath();
    g.arc(w / 2, h + 10, 80 - i * 6, Math.PI, 0);
    g.stroke();
  }
  // Sun with turning rays.
  g.save();
  g.translate(32, 28);
  g.rotate(t * 0.8);
  g.fillStyle = "#ffd23f";
  for (let i = 0; i < 8; i++) {
    g.rotate(Math.PI / 4);
    g.fillRect(14, -2, 9, 4);
  }
  g.beginPath();
  g.arc(0, 0, 12, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.fillStyle = "#3b2b26";
  g.fillRect(28, 25, 2, 3);
  g.fillRect(35, 25, 2, 3);
  // Drifting clouds.
  g.fillStyle = "#ffffff";
  for (let i = 0; i < 2; i++) {
    const cx = ((t * 14 + i * 110) % (w + 60)) - 30;
    for (const [dx, r] of [
      [-10, 9],
      [0, 12],
      [11, 9],
    ])
      (g.beginPath(), g.arc(cx + dx, 22 + i * 26, r, 0, Math.PI * 2), g.fill());
  }
};

const fishShow: Channel = (g, w, h, t) => {
  g.fillStyle = "#1f7fc4";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#e9d49a";
  g.fillRect(0, h - 12, w, 12);
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 ? 1 : -1;
    const x = ((((t * (18 + i * 6) * dir + i * 60) % (w + 40)) + w + 40) % (w + 40)) - 20;
    const y = 22 + i * 20 + Math.sin(t * 2 + i) * 4;
    g.fillStyle = ["#ff8a3d", "#ffd166", "#ff6b8b", "#ffffff"][i];
    g.beginPath();
    g.ellipse(x, y, 12, 7, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(x - dir * 10, y);
    g.lineTo(x - dir * 20, y - 7);
    g.lineTo(x - dir * 20, y + 7);
    g.fill();
    g.fillStyle = "#1c1d22";
    g.fillRect(x + dir * 6 - 1, y - 2, 3, 3);
  }
  g.fillStyle = "rgba(255,255,255,0.7)";
  for (let i = 0; i < 6; i++) {
    const y = h - (((t * 20 + i * 23) % h) + 0);
    g.beginPath();
    g.arc(30 + i * 27 + Math.sin(t * 3 + i) * 3, y, 2.5, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#3fa55a";
  for (let i = 0; i < 5; i++) g.fillRect(12 + i * 40, h - 12 - 20 - (i % 2) * 8, 5, 20 + (i % 2) * 8);
};

const danceShow: Channel = (g, w, h, t) => {
  g.fillStyle = "#ffe7f1";
  g.fillRect(0, 0, w, h);
  const cols = ["#ff6b8b", "#ffd166", "#4ecdc4", "#7aa6ff", "#c79bff"];
  for (let i = 0; i < 5; i++) {
    const x = 22 + i * 37;
    const y = h - 18 - Math.abs(Math.sin(t * 4 + i * 0.7)) * 50;
    g.fillStyle = cols[i];
    g.beginPath();
    g.arc(x, y, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3b2b26";
    g.fillRect(x - 5, y - 3, 3, 3);
    g.fillRect(x + 2, y - 3, 3, 3);
  }
  g.fillStyle = "#c79bff";
  g.font = "bold 20px sans-serif";
  g.fillText("♪", 10 + ((t * 30) % (w - 20)), 24);
  g.fillText("♫", w - 20 - ((t * 24) % (w - 20)), 40);
};

const kittyShow: Channel = (g, w, h, t) => {
  g.fillStyle = "#fff4d6";
  g.fillRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2 + 8;
  const wig = Math.sin(t * 6) * 3;
  g.fillStyle = "#ffb15c";
  g.beginPath();
  g.moveTo(cx - 40, cy - 20);
  g.lineTo(cx - 34 - wig, cy - 52);
  g.lineTo(cx - 12, cy - 34);
  g.moveTo(cx + 40, cy - 20);
  g.lineTo(cx + 34 + wig, cy - 52);
  g.lineTo(cx + 12, cy - 34);
  g.fill();
  g.beginPath();
  g.ellipse(cx, cy, 46, 38, 0, 0, Math.PI * 2);
  g.fill();
  const blink = t % 3 < 0.15;
  g.fillStyle = "#3b2b26";
  if (blink) {
    g.fillRect(cx - 22, cy - 6, 12, 3);
    g.fillRect(cx + 10, cy - 6, 12, 3);
  } else {
    g.beginPath();
    g.arc(cx - 16, cy - 6, 6, 0, Math.PI * 2);
    g.arc(cx + 16, cy - 6, 6, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#ff7a9a";
  g.beginPath();
  g.arc(cx, cy + 6, 4, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "#3b2b26";
  g.lineWidth = 2;
  for (const s of [-1, 1])
    for (const dy of [-2, 5])
      (g.beginPath(), g.moveTo(cx + s * 22, cy + 8 + dy), g.lineTo(cx + s * 48, cy + 4 + dy * 1.6), g.stroke());
};

// --- Kotatsu ---------------------------------------------------------------------------------------

/**
 * A kotatsu: a low table with a quilt and a heater underneath. Press to sit at it (on the west or
 * south cushion, whichever is closer), legs under the quilt; it glows warm. Press again while
 * sitting to eat a mikan from the bowl.
 */
function kotatsu(ctx: GameCtx) {
  const s = ctx.scene;
  const { x, z } = KOTATSU;
  part(s, geo.rbox(1.3, 0.3, 1.3, 0.12), mat("#e8875f", { rough: 0.95 }), x, FLOOR + 0.17, z);
  part(s, geo.rbox(1.34, 0.08, 1.34, 0.04), mat("#f2b38f", { rough: 0.95 }), x, FLOOR + 0.3, z);
  // Dots on the quilt.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    part(s, geo.sphere(0.035, 8, 6), mat("#fff1df"), x + Math.cos(a) * 0.66, FLOOR + 0.18, z + Math.sin(a) * 0.66, {
      sx: 0.4,
      shadow: false,
    });
  }
  part(s, geo.rbox(0.95, 0.05, 0.95, 0.02), mat("#b98257", { rough: 0.5 }), x, FLOOR + 0.37, z);
  ctx.physics.box(x, FLOOR + 0.2, z, 0.62, 0.2, 0.62);
  // The heater's glow along the bottom of the quilt.
  // No depth: the ink outlines are drawn from it, and would ring the kotatsu even with the glow off.
  const glowMat = new THREE.MeshBasicMaterial({ color: "#ff9a3c", transparent: true, opacity: 0, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.RingGeometry(0.66, 0.85, 32), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(x, FLOOR + 0.01, z);
  glow.userData.dynamic = true;
  s.add(glow);
  // Cushions on three sides (the cat has the east one).
  for (const [dx, dz] of [
    [-0.82, 0],
    [0, 0.82],
    [CAT_CUSHION, 0],
  ])
    part(s, geo.rbox(0.55, 0.08, 0.55, 0.04), mat("#7a5aa8", { rough: 0.95 }), x + dx, FLOOR + 0.04, z + dz);
  // Mikan in a little basket.
  part(s, geo.cyl(0.14, 0.1, 0.06, 14), mat("#c7a173"), x, FLOOR + 0.42, z);
  const mikans: THREE.Mesh[] = [];
  for (const [dx, dz, dy] of [
    [-0.06, -0.04, 0],
    [0.06, -0.03, 0],
    [0, 0.06, 0],
    [0, 0, 0.06],
  ]) {
    const m = part(s, geo.sphere(0.055, 12, 8), mat("#ff9a1f", { rough: 0.6 }), x + dx, FLOOR + 0.47 + dy, z + dz, {
      sy: 0.85,
    });
    m.userData.dynamic = true;
    mikans.push(m);
  }

  const seats = [
    { pos: new THREE.Vector3(x - 0.78, FLOOR + 0.15, z), yaw: Math.PI / 2 },
    { pos: new THREE.Vector3(x, FLOOR + 0.15, z + 0.78), yaw: Math.PI },
  ];
  let warm = 0;
  let sitting = false;
  let restock = 0;
  ctx.updaters.push((dt) => {
    // She's at the kotatsu if she is seated close to it.
    const p = ctx.playerPos;
    sitting = !!ctx.isSeated?.() && Math.hypot(p.x - x, p.z - z) < 1.3;
    warm += ((sitting ? 1 : 0) - warm) * (1 - Math.exp(-dt * 2));
    glowMat.opacity = warm * 0.55;
    if (sitting && Math.random() < dt * 0.6) {
      ctx.fx.hearts.spawn(
        new THREE.Vector3(x + (Math.random() - 0.5) * 0.8, FLOOR + 0.6, z + (Math.random() - 0.5) * 0.8),
        new THREE.Vector3(0, 0.5, 0),
        {
          life: 1.4,
          size: 0.08,
          color: "#ff9a6b",
        },
      );
    }
    if (mikans.some((m) => !m.visible)) {
      restock -= dt;
      if (restock <= 0) {
        const m = mikans.find((k) => !k.visible)!;
        m.visible = true;
        restock = 6;
      }
    }
  });
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z),
    "🍊",
    t("home.kotatsu"),
    () => {
      if (sitting) {
        // Peel and eat a mikan.
        const m = [...mikans].reverse().find((k) => k.visible);
        if (!m) {
          ctx.sfx.tone(300, 0.15, { vol: 0.05, type: "triangle" });
          return;
        }
        m.visible = false;
        restock = 6;
        ctx.sfx.yum();
        for (let i = 0; i < 8; i++) {
          ctx.fx.sparkle.spawn(
            m.position.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 1.2, 1 + Math.random(), (Math.random() - 0.5) * 1.2),
            {
              life: 0.6,
              size: 0.03,
              grav: 5,
              color: i % 2 ? "#ff9a1f" : "#ffd28a",
            },
          );
        }
        return;
      }
      const p = ctx.playerPos;
      const seat = seats.reduce((a, b) => (a.pos.distanceToSquared(p) < b.pos.distanceToSquared(p) ? a : b));
      ctx.sitPlayer?.(seat.pos, seat.yaw);
      ctx.sfx.tone(392, 0.3, { vol: 0.05, type: "sine", delay: 0.15 });
      ctx.sfx.tone(523, 0.4, { vol: 0.05, type: "sine", delay: 0.3 });
    },
    { radius: 1.25 },
  );
}

// --- Cuckoo clock ----------------------------------------------------------------------------------

/**
 * A wall clock with a pendulum, showing the real time. Press (or wait a minute) and a little bird
 * pops out of the door above the face: ぽっぽー.
 */
function cuckooClock(ctx: GameCtx, shell: Shell, x: number) {
  const g = new THREE.Group();
  const y = FLOOR + 1.75;
  const z = -0.42;
  g.position.set(x, y, z);
  const wood = mat("#7a4b2c", { rough: 0.6 });
  part(g, geo.rbox(0.42, 0.5, 0.12, 0.03), wood, 0, 0, 0);
  part(g, geo.cone(0.34, 0.18, 4), mat("#5e3d2a"), 0, 0.33, 0, { ry: Math.PI / 4, sz: 0.4 });
  part(g, geo.cyl(0.15, 0.15, 0.02, 24), mat("#fff8e8", { rough: 0.5 }), 0, -0.05, 0.065, { rx: Math.PI / 2 });
  part(g, geo.box(0.12, 0.1, 0.01), mat("#3b2416"), 0, 0.16, 0.062, { shadow: false });
  const hour = group(g, 0, -0.05, 0.08);
  part(hour, geo.box(0.018, 0.08, 0.008), mat("#2b1d1b"), 0, 0.035, 0, { shadow: false });
  const minute = group(g, 0, -0.05, 0.085);
  part(minute, geo.box(0.012, 0.12, 0.008), mat("#2b1d1b"), 0, 0.055, 0, { shadow: false });
  const pend = group(g, 0, -0.25, 0.03);
  part(pend, geo.box(0.012, 0.32, 0.01), mat("#d4a84a", { rough: 0.3 }), 0, -0.16, 0, { shadow: false });
  part(pend, geo.cyl(0.05, 0.05, 0.015, 16), mat("#e6be5a", { rough: 0.3 }), 0, -0.34, 0, {
    rx: Math.PI / 2,
    shadow: false,
  });
  // The bird hides behind the little door and slides out.
  const bird = group(g, 0, 0.16, 0.0);
  part(bird, geo.sphere(0.045, 12, 8), mat("#ffd166"), 0, 0, 0);
  part(bird, geo.cone(0.015, 0.03, 6), mat("#ff8a3d"), 0, 0, 0.055, { rx: Math.PI / 2 });
  part(bird, geo.sphere(0.008, 6, 4), mat("#2b1d1b"), 0.02, 0.015, 0.035, { shadow: false });
  part(bird, geo.sphere(0.008, 6, 4), mat("#2b1d1b"), -0.02, 0.015, 0.035, { shadow: false });
  if (packClock) {
    // Original five-draw test, with one finish and shadow policy per pivot.
    for (const pivot of [g, pend, bird]) {
      for (const child of pivot.children) {
        if (!(child instanceof THREE.Mesh)) continue;
        child.material = mat(child.material.color, { rough: 0.72 });
        child.castShadow = pivot !== pend;
      }
      mergeChildren(pivot, undefined, true);
    }
  } else {
    // Leave the rod and bob separate so the wall fade can sort them independently.
    packProp(bird);
  }
  g.traverse((o) => (o.userData.dynamic = true));
  shell.mount(g);

  let out = 0;
  let lastMinute = new Date().getMinutes();
  ctx.updaters.push((dt, t) => {
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    minute.rotation.z = -(m / 60) * Math.PI * 2;
    hour.rotation.z = -(((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2;
    pend.rotation.z = Math.sin(t * Math.PI) * 0.25;
    out = Math.max(0, out - dt);
    // Slides out in a third of a second, waits, slides back in.
    bird.position.z = Math.min(1, out * 3, (2.2 - out) * 3) * 0.13;
    if (now.getMinutes() !== lastMinute) {
      lastMinute = now.getMinutes();
      coo();
    }
  });
  const coo = () => {
    out = 2.2;
    for (let i = 0; i < 2; i++) {
      ctx.sfx.tone(784, 0.18, { vol: 0.07, delay: 0.3 + i * 0.7 });
      ctx.sfx.tone(622, 0.3, { vol: 0.07, delay: 0.5 + i * 0.7 });
    }
  };
  press(ctx, new THREE.Vector3(x, FLOOR, 0.25), "🕰️", t("home.cuckoo"), coo, { radius: 0.75 });
}

// --- Tokonoma --------------------------------------------------------------------------------------

/** The alcove: a raised board, a hanging scroll, flowers in a vase, and a daruma that wobbles. */
function tokonoma(ctx: GameCtx, shell: Shell) {
  const s = ctx.scene;
  const x0 = 5.75;
  const x1 = 6.94;
  const z0 = -0.44;
  const z1 = 0.3;
  part(s, geo.box(x1 - x0, 0.12, z1 - z0), mat("#6b4a33", { rough: 0.3 }), (x0 + x1) / 2, FLOOR + 0.06, (z0 + z1) / 2);
  ctx.physics.box((x0 + x1) / 2, FLOOR + 0.06, (z0 + z1) / 2, (x1 - x0) / 2, 0.06, (z1 - z0) / 2);
  // The alcove's post (床柱) goes with the wall behind it when that is cut away.
  const post = new THREE.Mesh(geo.cyl(0.06, 0.06, WALL_H, 10), mat("#a0673f", { rough: 0.5 }));
  post.position.set(x0, FLOOR + WALL_H / 2, z1);
  post.castShadow = true;
  shell.mount(post, 1);
  ctx.physics.cylinder(x0, FLOOR + WALL_H / 2, z1, WALL_H / 2, 0.06);
  // Hanging scroll: mountains, a red sun and two cranes.
  const scroll = new THREE.Group();
  scroll.position.set(6.35, FLOOR + 1.35, -0.43);
  const paint = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 1.0),
    new THREE.MeshStandardMaterial({ map: scrollTexture(), roughness: 0.9 }),
  );
  paint.position.z = 0.012;
  scroll.add(paint);
  part(scroll, geo.box(0.56, 1.16, 0.01), mat("#7d9a8a"), 0, 0, 0, { shadow: false });
  for (const dy of [-0.6, 0.6])
    part(scroll, geo.cyl(0.015, 0.015, 0.6, 8), mat("#3b2416"), 0, dy, 0.015, { rz: Math.PI / 2, shadow: false });
  shell.mount(scroll);
  // Vase with a blossom branch.
  const vx = 6.65;
  part(s, geo.cyl(0.06, 0.09, 0.26, 12), mat("#3f6f8f", { rough: 0.25 }), vx, FLOOR + 0.25, -0.15);
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.25;
    part(s, geo.cyl(0.006, 0.008, 0.45, 5), mat("#5a3d2b"), vx + Math.sin(a) * 0.12, FLOOR + 0.55, -0.15, { rz: -a });
    part(
      s,
      geo.sphere(0.04, 8, 6),
      mat(i % 2 ? "#ffb7cf" : "#ffd3e2"),
      vx + Math.sin(a) * 0.24,
      FLOOR + 0.76 + (i % 2) * 0.04,
      -0.15,
    );
  }
  // Daruma: round, red, with a big face. Tap it and it wobbles back upright.
  const dx = 6.15;
  const dz = -0.05;
  const d = group(s, dx, FLOOR + 0.12, dz);
  d.userData.dynamic = true;
  const body = group(d, 0, 0, 0);
  part(body, geo.sphere(0.17, 18, 14), mat("#e8443a", { rough: 0.4 }), 0, 0.16, 0, { sy: 1.05 });
  part(body, geo.sphere(0.11, 14, 10), mat("#fff1df", { rough: 0.5 }), 0, 0.2, 0.09, { sz: 0.55 });
  for (const sx of [-1, 1]) {
    part(body, geo.sphere(0.022, 8, 6), mat("#ffffff"), sx * 0.04, 0.22, 0.15, { shadow: false });
    part(body, geo.sphere(0.011, 6, 4), mat("#1c1d22"), sx * 0.04, 0.22, 0.165, { shadow: false });
    part(body, geo.box(0.04, 0.012, 0.01), mat("#1c1d22"), sx * 0.045, 0.255, 0.15, { rz: sx * 0.4, shadow: false });
  }
  part(body, geo.torus(0.025, 0.006, Math.PI), mat("#1c1d22"), 0, 0.16, 0.152, { rz: Math.PI, shadow: false });
  part(body, geo.box(0.06, 0.02, 0.01), mat("#f2c14e"), 0, 0.08, 0.16, { shadow: false });
  packProp(body);
  const wob = new Spring(ctx, 30, 2.2);
  const wob2 = new Spring(ctx, 34, 2.4);
  ctx.updaters.push(() => {
    body.rotation.z = wob.x;
    body.rotation.x = wob2.x;
  });
  press(
    ctx,
    new THREE.Vector3(dx - 0.3, FLOOR, dz + 0.8),
    "🔴",
    t("home.daruma"),
    () => {
      wob.kick((Math.random() < 0.5 ? -1 : 1) * (3 + Math.random() * 2));
      wob2.kick((Math.random() - 0.5) * 3);
      ctx.sfx.tone(520, 0.12, { vol: 0.08, type: "triangle", slideTo: 380 });
      ctx.sfx.tone(390, 0.12, { vol: 0.06, type: "triangle", delay: 0.35, slideTo: 300 });
      ctx.sfx.tone(450, 0.1, { vol: 0.04, type: "triangle", delay: 0.7, slideTo: 340 });
    },
    { radius: 0.85 },
  );
}

function scrollTexture() {
  return canvasTexture(92, 200, (g, w, h) => {
    g.fillStyle = "#f6efdc";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#e0524a";
    g.beginPath();
    g.arc(w * 0.66, h * 0.3, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#6d8a9a";
    g.beginPath();
    g.moveTo(0, h * 0.75);
    g.lineTo(w * 0.35, h * 0.48);
    g.lineTo(w * 0.6, h * 0.66);
    g.lineTo(w * 0.8, h * 0.55);
    g.lineTo(w, h * 0.7);
    g.lineTo(w, h * 0.8);
    g.lineTo(0, h * 0.8);
    g.fill();
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.moveTo(w * 0.27, h * 0.53);
    g.lineTo(w * 0.35, h * 0.48);
    g.lineTo(w * 0.43, h * 0.535);
    g.fill();
    g.strokeStyle = "#2b2b2b";
    g.lineWidth = 2;
    for (const [cx, cy] of [
      [w * 0.3, h * 0.2],
      [w * 0.45, h * 0.15],
    ]) {
      g.beginPath();
      g.moveTo(cx - 9, cy + 3);
      g.quadraticCurveTo(cx, cy - 6, cx + 9, cy + 3);
      g.stroke();
    }
  });
}

// --- Veranda ---------------------------------------------------------------------------------------

/**
 * Glass wind chime (風鈴) on a bamboo stand on the veranda: it sways and rings now and then by
 * itself, and rings hard when she taps it. (x, z) = the foot of the stand; it hangs a bit east.
 */
function windChime(ctx: GameCtx, sx: number, z: number) {
  const bamboo = mat("#a9b65a", { rough: 0.5 });
  part(ctx.scene, geo.rbox(0.24, 0.05, 0.24, 0.02), mat("#8a5a3c"), sx, FLOOR + 0.025, z);
  part(ctx.scene, geo.cyl(0.018, 0.022, 1.55, 8), bamboo, sx, FLOOR + 0.8, z);
  part(ctx.scene, geo.cyl(0.014, 0.014, 0.4, 8), bamboo, sx + 0.18, FLOOR + 1.55, z, { rz: Math.PI / 2 });
  ctx.physics.cylinder(sx, FLOOR + 0.8, z, 0.8, 0.05);
  const x = sx + 0.36;
  const top = FLOOR + 1.55;
  const g = group(ctx.scene, x, top, z);
  g.userData.dynamic = true;
  part(g, geo.cyl(0.003, 0.003, 0.12, 4), mat("#ffffff"), 0, -0.06, 0, { shadow: false });
  const bell = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshStandardMaterial({
      color: "#bfe8ff",
      roughness: 0.1,
      transparent: true,
      opacity: 0.7,
      side: THREE.DoubleSide,
    }),
  );
  bell.position.y = -0.18;
  g.add(bell);
  // A red goldfish painted on it, and the paper strip that catches the wind.
  part(g, geo.sphere(0.02, 8, 6), mat("#ff5b4a"), 0.0, -0.2, 0.065, { sx: 1.5, sz: 0.4, shadow: false });
  part(g, geo.cyl(0.003, 0.003, 0.18, 4), mat("#ffffff"), 0, -0.3, 0, { shadow: false });
  const strip = part(g, geo.box(0.06, 0.2, 0.004), mat("#9fd3ff"), 0, -0.48, 0, { shadow: false });
  packProp(g, strip);
  const sway = new Spring(ctx, 12, 1.2);
  let nextRing = 3;
  const ring = (k: number) => {
    const f = 2100 + Math.random() * 300;
    ctx.sfx.tone(f, 1.4, { vol: 0.03 * k, attack: 0.002 });
    ctx.sfx.tone(f * 2.76, 0.6, { vol: 0.012 * k, attack: 0.002 });
  };
  ctx.updaters.push((dt, t) => {
    nextRing -= dt;
    if (nextRing <= 0) {
      nextRing = 4 + Math.random() * 7;
      sway.kick(0.6 + Math.random() * 0.6);
      // Quiet unless she's near.
      const d = Math.hypot(ctx.playerPos.x - x, ctx.playerPos.z - z);
      if (d < 7) ring(Math.max(0.2, 1 - d / 7));
    }
    g.rotation.x = sway.x * 0.5 + Math.sin(t * 1.3) * 0.04;
    strip.rotation.x = sway.x * 0.8;
  });
  press(
    ctx,
    new THREE.Vector3(x, FLOOR, z - 0.3),
    "🎐",
    t("home.chime"),
    () => {
      sway.kick(3);
      ring(1.4);
      later(ctx, 0.35, () => ring(1));
      later(ctx, 0.8, () => ring(0.7));
    },
    { radius: 0.75 },
  );
}

/** A ceramic pig that holds the mosquito coil, a ribbon of smoke curling from its snout. Press: ぶー! */
function mosquitoPig(ctx: GameCtx, x: number, z: number) {
  const g = group(ctx.scene, x, FLOOR, z, -0.6);
  g.userData.dynamic = true;
  const clay = mat("#e9e2d2", { rough: 0.6 });
  part(g, geo.sphere(0.14, 16, 12), clay, 0, 0.14, 0, { sz: 1.25 });
  part(g, geo.cyl(0.08, 0.08, 0.05, 16), mat("#3b2416"), 0, 0.14, 0.17, { rx: Math.PI / 2 });
  for (const sx of [-1, 1]) {
    part(g, geo.cone(0.035, 0.06, 6), clay, sx * 0.08, 0.27, 0.06, { rz: -sx * 0.4 });
    part(g, geo.sphere(0.012, 6, 4), mat("#2b1d1b"), sx * 0.06, 0.2, 0.15, { shadow: false });
    for (const lz of [-0.08, 0.08]) part(g, geo.cyl(0.025, 0.025, 0.05, 8), clay, sx * 0.07, 0.025, lz);
  }
  packProp(g);
  const boing = new Spring(ctx, 200, 8);
  ctx.updaters.push(() => g.scale.set(1 - boing.x * 0.3, 1 + boing.x * 0.5, 1 - boing.x * 0.3));
  const snout = new THREE.Vector3(x + Math.sin(-0.6) * 0.2, FLOOR + 0.14, z + Math.cos(-0.6) * 0.2);
  ctx.updaters.push((dt, t) => {
    if (Math.random() < dt * 5) {
      ctx.fx.dust.spawn(snout, new THREE.Vector3(Math.sin(t * 2) * 0.05, 0.22, 0), {
        life: 2.2,
        size: 0.02 + Math.random() * 0.015,
        drag: 0.4,
        color: "#d8d4cc",
      });
    }
  });
  press(
    ctx,
    new THREE.Vector3(x + 0.25, FLOOR, z - 0.35),
    "🐷",
    t("home.pig"),
    () => {
      boing.kick(4);
      ctx.sfx.tone(140, 0.12, { vol: 0.12, type: "sawtooth", slideTo: 110 });
      ctx.sfx.tone(160, 0.16, { vol: 0.1, type: "sawtooth", slideTo: 120, delay: 0.16 });
      for (let i = 0; i < 6; i++) {
        ctx.fx.dust.spawn(
          snout,
          new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.4, (Math.random() - 0.5) * 0.6),
          {
            life: 1.2,
            size: 0.04,
            drag: 1,
            color: "#ece8e0",
          },
        );
      }
    },
    { radius: 0.7 },
  );
}
