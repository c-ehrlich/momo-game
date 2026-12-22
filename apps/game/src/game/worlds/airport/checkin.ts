import * as THREE from "three";
import { geo, glows, mat, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { shopkeeper } from "../../people";
import { flightsFrom, type CityDef } from "../index";
import { t, translate } from "../../../i18n";
import type { AirportTheme } from "./themes";
import { signPlane, signText } from "./kit";
import { CHECKIN, F2, FLOOR, GATES, ZB, Z0 } from "./layout";

/** The flight she's checked in for (a city), shared by the check-in desks and the gates. */
export interface Booking {
  city: CityDef | null;
  /** Called when she gets a (new) boarding pass. */
  changed: (() => void)[];
}

const font = (px: number) => `900 ${px}px "Zen Maru Gothic", "Hiragino Maru Gothic ProN", sans-serif`;
const emoji = (px: number) => `${px}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;

/**
 * The check-in island: desks with an agent each, bag scales in front and a belt behind that carries
 * suitcases off through rubber flaps. At a desk she picks where to fly (the picker, with the other
 * cities) and gets a boarding pass for it; the gate with that city's picture lights up.
 */
export function checkIn(ctx: GameCtx, th: AirportTheme, booking: Booking) {
  const C = th.colors;
  const { x0, x1, z } = CHECKIN;
  const flights = flightsFrom(th.id);
  // Back panel with the sign, and the belt in front of it.
  const backZ = z - 2.05;
  part(ctx.scene, geo.box(x1 - x0 + 2.4, 2.6, 0.3), mat(C.wall), (x0 + x1) / 2 - 0.6, 1.3, backZ);
  part(ctx.scene, geo.box(x1 - x0 + 2.44, 0.4, 0.34), mat(C.accent, { rough: 0.4 }), (x0 + x1) / 2 - 0.6, 2.6, backZ);
  signPlane(ctx, `🧳 ${signText(th, "sign.checkIn")}`, (x0 + x1) / 2, 2.2, backZ + 0.16, 4.2, 0.62, C.signBg, C.signFg);
  const beltZ = z - 1.4;
  const beltX0 = x0 - 1.5;
  part(
    ctx.scene,
    geo.box(x1 - x0 + 2.2, 0.5, 0.75),
    mat("#c3ccd5", { rough: 0.35 }),
    (beltX0 + x1 + 0.7) / 2,
    0.25,
    beltZ,
  );
  part(
    ctx.scene,
    geo.box(x1 - x0 + 2.2, 0.03, 0.6),
    mat("#3a4048", { rough: 0.7 }),
    (beltX0 + x1 + 0.7) / 2,
    0.52,
    beltZ,
    { shadow: false },
  );
  // The portal at the end, with rubber flaps.
  part(ctx.scene, geo.rbox(1.0, 1.7, 1.2, 0.08), mat(C.accent2, { rough: 0.4 }), beltX0 - 0.3, 0.85, beltZ);
  part(ctx.scene, geo.box(0.05, 0.8, 0.7), mat("#2b2d33", { rough: 0.9 }), beltX0 + 0.22, 0.85, beltZ, {
    shadow: false,
  });
  ctx.physics.box(
    (x0 + x1) / 2 - 0.6,
    1.3,
    (backZ + z + 0.4) / 2,
    (x1 - x0 + 2.6) / 2,
    1.3,
    (z + 0.4 - backZ) / 2 + 0.15,
  );

  const desks: THREE.Vector3[] = [];
  const n = 4;
  const deskM = mat("#ffffff", { rough: 0.45 });
  for (let i = 0; i < n; i++) {
    const x = x0 + 1.5 + (i * (x1 - x0 - 3)) / (n - 1);
    // The desk stops under the colored top (they used to share y = 1.0 and z-fought).
    part(ctx.scene, geo.rbox(1.7, 0.94, 0.7, 0.06), deskM, x, 0.47, z);
    part(ctx.scene, geo.box(1.72, 0.12, 0.72), mat(C.accent, { rough: 0.4 }), x, 0.94, z);
    part(ctx.scene, geo.rbox(0.5, 0.36, 0.06, 0.02), mat("#2f3640"), x + 0.35, 1.25, z - 0.12);
    // The bag scale in front of the desk, with a little display.
    part(ctx.scene, geo.box(0.8, 0.12, 0.6), mat("#9aa3ad", { rough: 0.4 }), x - 0.95, 0.06, z + 0.55);
    part(
      ctx.scene,
      geo.box(0.3, 0.14, 0.04),
      glows(mat("#1d3a2a", { emissive: "#5dff8a", emissiveIntensity: 0.4 }), 1),
      x - 0.95,
      1.08,
      z + 0.37,
      { shadow: false },
    );
    // The number above each desk.
    signPlane(ctx, String(i + 1), x, 1.85, backZ + 0.17, 0.4, 0.4, C.accent, "#ffffff");
    const skin = th.staff.skin[i % th.staff.skin.length];
    const hair = th.staff.hair[i % th.staff.hair.length];
    shopkeeper(ctx, x, FLOOR, z - 0.69, 0, {
      skin,
      hair,
      shirt: th.staff.uniform,
      hat: i % 2 ? "cap" : "none",
      hatColor: th.staff.cap,
    });
    desks.push(new THREE.Vector3(x, FLOOR, z + 1.05));
  }

  // Her suitcase: it hops onto the scale, then rides the belt away into the flaps.
  const bag = group(ctx.scene, 0, 0, 0);
  bag.userData.dynamic = true;
  bag.visible = false;
  part(bag, geo.rbox(0.5, 0.62, 0.3, 0.08), mat("#ff8fb8", { rough: 0.45 }), 0, 0.31, 0);
  part(bag, geo.torus(0.1, 0.025, Math.PI), mat("#3a4048"), 0, 0.64, 0, { shadow: false });
  for (const s of [-1, 1]) part(bag, geo.box(0.04, 0.6, 0.31), mat("#ffd166"), s * 0.12, 0.31, 0, { shadow: false });
  let bagT = -1;
  const bagFrom = new THREE.Vector3();
  ctx.updaters.push((dt) => {
    if (bagT < 0) return;
    bagT += dt;
    const sx = bagFrom.x - 0.95;
    const sz = z + 0.55;
    if (bagT < 0.5) {
      // Hop onto the scale.
      const k = bagT / 0.5;
      bag.position.set(
        THREE.MathUtils.lerp(bagFrom.x, sx, k),
        0.12 + Math.sin(k * Math.PI) * 0.6,
        THREE.MathUtils.lerp(bagFrom.z, sz, k),
      );
    } else if (bagT < 1.4) {
      bag.position.set(sx, 0.12, sz);
      bag.scale.y = 1 - Math.sin(Math.min(1, (bagT - 0.5) / 0.25) * Math.PI) * 0.15;
    } else if (bagT < 1.9) {
      // Up and over onto the belt.
      const k = (bagT - 1.4) / 0.5;
      bag.scale.y = 1;
      bag.position.set(sx, 0.12 + Math.sin(k * Math.PI) * 0.9 + k * 0.42, THREE.MathUtils.lerp(sz, beltZ, k));
    } else {
      bag.position.x -= dt * 1.6;
      bag.position.y = 0.54;
      if (bag.position.x < beltX0 + 0.2) {
        bag.visible = false;
        bagT = -1;
        ctx.sfx.noise(0.25, { vol: 0.05, freq: 400, q: 0.7, filter: "lowpass" });
      }
    }
  });

  let picking = false;
  for (const at of desks) {
    ctx.interactables.push({
      onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
      pos: () => at,
      radius: 1.2,
      icon: "🧳",
      label: t("act.checkIn"),
      enabled: () => !picking,
      act: () => {
        picking = true;
        ctx.sfx.tone(1046, 0.1, { type: "triangle", vol: 0.06 });
        void ctx.hud
          .pickWorld(flights.map((c) => ({ id: c.id, name: t(c.name), icon: c.icon, color: c.color, here: false })))
          .then((id) => {
            picking = false;
            const city = flights.find((c) => c.id === id);
            if (!city) return;
            booking.city = city;
            for (const f of booking.changed) f();
            ctx.hud.setPass({ icon: city.icon, name: t(city.name), color: city.color });
            ctx.hud.toast("🎫", t(city.name));
            // Ding-dong: the scale beeps and the printer whirs out her pass.
            ctx.sfx.tone(880, 0.1, { type: "square", vol: 0.04 });
            ctx.sfx.tone(1318, 0.18, { type: "triangle", vol: 0.06, delay: 0.12 });
            ctx.sfx.noise(0.5, { vol: 0.04, freq: 2400, q: 2, delay: 0.3 });
            if (bagT < 0) {
              bagFrom.set(at.x, 0, at.z + 0.4);
              bag.position.copy(bagFrom);
              bag.visible = true;
              bagT = 0;
            }
            for (let i = 0; i < 14; i++) {
              const a = (i / 14) * Math.PI * 2;
              ctx.fx.sparkle.spawn(
                new THREE.Vector3(at.x, 1.3, at.z - 0.6),
                new THREE.Vector3(Math.cos(a) * 1.5, 1.5 + Math.random(), Math.sin(a) * 1.5),
                { life: 0.8, size: 0.08, drag: 2, color: city.color },
              );
            }
          });
      },
    });
  }
}

/**
 * The departure gates upstairs: a big sign over each door with the city's picture and name. With
 * the right boarding pass the action button says "Fly!"; without one it asks for a ticket. The
 * gate she's booked for bobs and sparkles so she can find it.
 */
export function gates(ctx: GameCtx, th: AirportTheme, booking: Booking) {
  const C = th.colors;
  const flights = flightsFrom(th.id);
  const signs: { mesh: THREE.Object3D; city: CityDef; y: number; door: THREE.Vector3 }[] = [];
  GATES.forEach((gx, i) => {
    const city = flights[i];
    if (!city) return;
    const y = F2 + 3.5;
    const g = group(ctx.scene, gx, y, Z0 + 0.9);
    g.userData.dynamic = true;
    const tex = gateTexture(th, city, i + 1);
    const face = glows(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: "#ffffff",
        emissiveMap: tex,
        emissiveIntensity: 0.3,
        roughness: 0.5,
      }),
      0.8,
    );
    part(g, geo.rbox(3.4, 1.1, 0.14, 0.05), mat(C.signBg), 0, 0, 0);
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.95), face);
      p.position.z = s * 0.08;
      p.rotation.y = s > 0 ? 0 : Math.PI;
      g.add(p);
    }
    for (const s of [-1, 1])
      part(ctx.scene, geo.box(0.03, 3, 0.03), mat(C.frame), gx + s * 1.4, y + 2, Z0 + 0.9, { shadow: false });
    const door = new THREE.Vector3(gx, F2 + 0.06, Z0 + 0.9);
    signs.push({ mesh: g, city, y, door });
    ctx.interactables.push({
      onUse: { bread: null, tomato: null, squirtGun: null, snowball: null, thing: null },
      pos: () => door,
      radius: 1.5,
      get icon() {
        return booking.city === city ? "✈️" : "🎫";
      },
      get label() {
        return booking.city === city ? t("act.fly") : t("act.ticket");
      },
      enabled: () => true,
      act: () => {
        if (booking.city === city) {
          ctx.sfx.paChime();
          ctx.hud.setPass(null);
          ctx.travel({ to: city.airport, by: "plane" });
        } else {
          // No pass for this one: a gentle "hmm" and a hint to go and check in.
          ctx.sfx.tone(392, 0.12, { type: "triangle", vol: 0.05 });
          ctx.sfx.tone(330, 0.16, { type: "triangle", vol: 0.05, delay: 0.14 });
          ctx.hud.toast("🎫 → 🧳", t("act.checkIn"));
        }
      },
    });
  });
  let sparkT = 0;
  ctx.updaters.push((dt, time) => {
    sparkT -= dt;
    for (const s of signs) {
      const mine = booking.city === s.city;
      s.mesh.position.y = s.y + (mine ? Math.abs(Math.sin(time * 3)) * 0.18 : 0);
      s.mesh.rotation.z = mine ? Math.sin(time * 2.2) * 0.04 : 0;
      if (mine && sparkT <= 0) {
        ctx.fx.sparkle.spawn(
          new THREE.Vector3(s.door.x + (Math.random() - 0.5) * 2, s.door.y + 2.6, s.door.z),
          new THREE.Vector3((Math.random() - 0.5) * 1.2, -0.6, 0.6),
          { life: 1.2, size: 0.07, drag: 1, color: s.city.color },
        );
      }
    }
    if (sparkT <= 0) sparkT = 0.12;
  });
}

/** A gate sign: the gate number, the city's picture in its color, its name and a plane. */
function gateTexture(th: AirportTheme, city: CityDef, n: number) {
  const W = 512;
  const H = 152;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  g.fillStyle = th.colors.signBg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = th.colors.signFg;
  g.beginPath();
  g.roundRect(14, 22, 96, 108, 18);
  g.fill();
  g.fillStyle = th.colors.signBg;
  g.font = font(80);
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(n), 62, H / 2 + 4);
  g.fillStyle = city.color;
  g.beginPath();
  g.arc(178, H / 2, 56, 0, Math.PI * 2);
  g.fill();
  g.font = emoji(64);
  g.fillText(city.icon, 178, H / 2 + 4);
  g.fillStyle = "#ffffff";
  g.font = font(52);
  g.textAlign = "left";
  const name = th.signs ? translate(th.signs, city.name) : t(city.name);
  g.fillText(`✈ ${name}`, 250, H / 2 + 4, W - 262);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * The split-flap departure board on the back wall of the check-in hall: one row per flight (the
 * city's picture and name, a time and the gate). Every few seconds the rows flip (clack!) to the
 * next departure times; the row she's booked for turns gold.
 */
export function departureBoard(ctx: GameCtx, th: AirportTheme, booking: Booking, x: number) {
  const flights = flightsFrom(th.id);
  const W = 5.4;
  const RH = 0.62;
  const N = flights.length;
  const H = RH * (N + 1);
  const yc = 2.4;
  const z = ZB + 0.24;
  part(ctx.scene, geo.rbox(W + 0.3, H + 0.3, 0.3, 0.08), mat("#3a4350", { rough: 0.5 }), x, yc, ZB + 0.06);
  const rowTex = (draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 118;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    const redraw = () => {
      const g = c.getContext("2d")!;
      draw(g, c.width, c.height);
      tex.needsUpdate = true;
    };
    redraw();
    return { tex, redraw };
  };
  const plane = (tex: THREE.Texture, y: number) => {
    const m = glows(
      new THREE.MeshStandardMaterial({
        map: tex,
        emissive: "#ffffff",
        emissiveMap: tex,
        emissiveIntensity: 0.35,
        roughness: 0.5,
      }),
      0.9,
    );
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, RH * 0.96), m);
    mesh.position.set(x, y, z);
    mesh.userData.dynamic = true;
    ctx.scene.add(mesh);
    return mesh;
  };
  const head = rowTex((g, w, h) => {
    g.fillStyle = "#1d232c";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffd166";
    g.font = font(64);
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillText(`✈ ${signText(th, "sign.departures")}`, 40, h / 2 + 4);
  });
  plane(head.tex, yc + H / 2 - RH / 2);
  const times = ["9:05", "10:30", "11:45", "13:20", "14:50", "16:10", "17:35", "19:00"];
  let shift = 0;
  const rows = flights.map((city, i) => {
    const r = rowTex((g, w, h) => {
      const mine = booking.city === city;
      g.fillStyle = "#1d232c";
      g.fillRect(0, 0, w, h);
      g.fillStyle = mine ? "#6b5a1e" : "#2a313b";
      g.fillRect(16, 6, w - 32, h - 12);
      g.fillStyle = "#11161c";
      g.fillRect(16, h / 2 - 2, w - 32, 4);
      g.fillStyle = city.color;
      g.beginPath();
      g.arc(90, h / 2, 42, 0, Math.PI * 2);
      g.fill();
      g.font = emoji(50);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(city.icon, 90, h / 2 + 4);
      g.fillStyle = "#ffffff";
      g.font = font(58);
      g.textAlign = "left";
      g.fillText(th.signs ? translate(th.signs, city.name) : t(city.name), 160, h / 2 + 4, 480);
      g.fillStyle = "#ffd166";
      g.font = font(56);
      g.textAlign = "right";
      g.fillText(times[(i * 3 + shift) % times.length], w - 170, h / 2 + 4);
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.roundRect(w - 140, 16, 100, h - 32, 14);
      g.fill();
      g.fillStyle = "#1d232c";
      g.textAlign = "center";
      g.fillText(String(i + 1), w - 90, h / 2 + 4);
    });
    const mesh = plane(r.tex, yc + H / 2 - RH * (i + 1.5));
    return { mesh, redraw: r.redraw, flip: -1 };
  });
  booking.changed.push(() => rows.forEach((r) => r.redraw()));
  let timer = 3;
  ctx.updaters.push((dt) => {
    timer -= dt;
    if (timer <= 0) {
      timer = 7;
      rows.forEach((r, i) => (r.flip = -i * 0.12));
      const pp = ctx.playerPos;
      const vol = Math.max(0, 1 - Math.hypot(pp.x - x, pp.z - z, pp.y - yc) / 20);
      if (vol > 0) ctx.sfx.clack(vol);
    }
    for (const r of rows) {
      if (r.flip < -0.9) continue;
      r.flip += dt;
      if (r.flip < 0) continue;
      const p = Math.min(1, r.flip / 0.32);
      if (p >= 0.5 && r.flip - dt < 0.16) {
        if (r === rows[0]) shift++;
        r.redraw();
      }
      r.mesh.scale.y = Math.max(0.02, Math.abs(1 - 2 * p));
      if (p >= 1) {
        r.flip = -1;
        r.mesh.scale.y = 1;
      }
    }
  });
}
