import * as THREE from "three";
import { geo, glows, mat, part, group } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { NONE } from "../../items";
import { FLOOR, type Shell } from "./shell";
import { packProp, PLAIN, Spring, canvasTexture, later, play, press, steam } from "./bits";
import { t } from "../../../i18n";

/** Top of the counter. Lower than a real one: she's 1.1 m tall and should see what's on it. */
const CT = FLOOR + 0.75;
/** Front edge of the counter along the north wall, and where she stands to use things on it. */
const FRONT = -4.34;
const STAND = -3.78;

/** Shared coordinates in the kitchen, used by Baba's Dinner (`dinner.ts`). */
export const KITCHEN_SPOTS = {
  /** Open right burner of the stove (left burner holds the yellow kettle). */
  stovePot: new THREE.Vector3(-3.23, CT + 0.04, -4.62),
  /** Where Baba stands while cooking (clear of the kettle and toaster buttons). */
  babaCook: new THREE.Vector3(-2.95, FLOOR, -3.45),
  /** Center of the kitchen table top. */
  tableTop: new THREE.Vector3(-4.5, FLOOR + 0.645, -2.25),
  /** North chair (Baba's seat at dinner, facing south). */
  babaSeat: { pos: new THREE.Vector3(-4.5, FLOOR + 0.45, -2.87), yaw: 0 },
  /** East chair (Jiji's seat at dinner, facing west). */
  jijiSeat: { pos: new THREE.Vector3(-3.71, FLOOR + 0.45, -2.25), yaw: -Math.PI / 2 },
  /**
   * Her place at dinner, on the south chair. `stand` is where her body waits behind it. From here
   * Jiji is right beside her, so when she takes out her camera the chair scoots back to `photo`, off
   * the corner of the table: from there Baba, Jiji and the food fit in one picture, `view` being
   * where the camera looks first. It's far enough from the wall behind her that the camera isn't in
   * it when she holds it out for a selfie.
   */
  momoSeat: {
    yaw: Math.PI,
    stand: new THREE.Vector3(-4.5, FLOOR, -1.1),
    photo: {
      chair: new THREE.Vector3(-5.55, FLOOR, -1.25),
      yaw: 2.32,
      stand: new THREE.Vector3(-6.1, FLOOR, -1.55),
      view: { yaw: 2.32, pitch: -0.06, selfie: 0.5 },
    },
  },
  /** Wall spot on the east kitchen wall for the framed family dinner photo. */
  photoFrame: { pos: new THREE.Vector3(-2.07, FLOOR + 1.4, -2.25), yaw: -Math.PI / 2 },
};

/**
 * The kitchen: a fridge that opens (with pudding inside), a tap, a rice cooker that sings when the
 * rice is done, a kettle that whistles, a toaster that pops, and a table to sit at (and eat the
 * bread she brought home from the bakery).
 */
export function kitchen(ctx: GameCtx, shell: Shell) {
  const s = ctx.scene;
  // Counter along the north wall, from the fridge to the wall with the bathroom.
  const x0 = -6.0;
  const x1 = -2.12;
  const cx = (x0 + x1) / 2;
  const cz = (-4.94 + FRONT) / 2;
  part(s, geo.rbox(x1 - x0, CT - FLOOR - 0.04, 0.58, 0.03), mat("#f6efe2"), cx, (FLOOR + CT - 0.04) / 2, cz);
  part(s, geo.box(x1 - x0 + 0.04, 0.04, 0.62), mat("#d9cbb5", { rough: 0.4 }), cx, CT - 0.02, cz + 0.01);
  part(s, geo.box(x1 - x0 - 0.02, 0.08, 0.5), mat("#8a5a3c"), cx, FLOOR + 0.04, cz + 0.06, { shadow: false });
  for (let x = x0 + 0.48; x < x1; x += 0.96) {
    part(s, geo.box(0.012, CT - FLOOR - 0.2, 0.01), mat("#d8cdb9"), x, (FLOOR + CT) / 2 + 0.02, FRONT + 0.005, {
      shadow: false,
    });
    part(s, geo.rbox(0.14, 0.03, 0.03, 0.01), mat("#c49a6c"), x - 0.32, CT - 0.12, FRONT + 0.02, { shadow: false });
  }
  ctx.physics.box(cx, (FLOOR + CT) / 2, cz, (x1 - x0) / 2, (CT - FLOOR) / 2, 0.3);
  // Wall cabinets and a window over the sink.
  for (const [a, b] of [
    [x0, -5.75],
    [-4.75, -3.95],
    [-2.85, x1],
  ] as const) {
    const cab = new THREE.Mesh(geo.rbox(b - a - 0.04, 0.55, 0.32, 0.03), mat("#f6efe2"));
    cab.position.set((a + b) / 2, FLOOR + 1.85, -4.78);
    cab.castShadow = true;
    shell.mount(cab);
  }
  kitchenWindow(shell, -5.25, -4.92);
  // A calendar with a big flower, on the wall by the doorway.
  const cal = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 0.55),
    new THREE.MeshStandardMaterial({ map: calendarTexture(), roughness: 0.9 }),
  );
  cal.position.set(-6.93, FLOOR + 1.45, -2.0);
  cal.rotation.y = Math.PI / 2;
  shell.mount(cal);

  fridge(ctx, -6.45);
  tap(ctx, -5.25);
  riceCooker(ctx, -4.35);
  kettle(ctx, shell, -3.4);
  toaster(ctx, -2.55);
  return { table: table(ctx, -4.5, -2.25) };
}

function kitchenWindow(shell: Shell, x: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, FLOOR + 1.55, z);
  part(g, geo.box(0.9, 0.62, 0.05), mat("#8a5a3c"), 0, 0, 0, { shadow: false });
  part(
    g,
    geo.box(0.8, 0.52, 0.06),
    glows(mat("#cfeaff", { rough: 0.2, emissive: "#e6f6ff", emissiveIntensity: 0.55 }), 0.4),
    0,
    0,
    0,
    { shadow: false },
  );
  part(g, geo.box(0.03, 0.51, 0.07), mat("#8a5a3c"), 0, 0, 0, { shadow: false });
  // Gingham café curtain.
  part(g, geo.box(0.86, 0.2, 0.02), mat("#ff9a9a"), 0, -0.18, 0.05, { shadow: false });
  shell.mount(g);
}

/** Fridge with a door that swings open: the light comes on, cold mist spills out, food inside. */
function fridge(ctx: GameCtx, x: number) {
  const z = -4.58;
  const w = 0.8;
  const d = 0.68;
  const h = 1.75;
  const g = group(ctx.scene, x, FLOOR, z);
  const shell = mat("#cfe9df", { rough: 0.35 });
  // Back, sides, top and bottom as separate slabs, so it's hollow when the door opens.
  part(g, geo.box(w, h, 0.05), shell, 0, h / 2, -d / 2 + 0.025);
  for (const sx of [-1, 1]) part(g, geo.box(0.05, h, d), shell, (sx * (w - 0.05)) / 2, h / 2, 0);
  part(g, geo.box(w, 0.05, d), shell, 0, h - 0.025, 0);
  part(g, geo.box(w, 0.12, d), shell, 0, 0.06, 0);
  // Inside: a glowing back panel, shelves and food.
  const light = new THREE.MeshStandardMaterial({
    color: "#f4fbff",
    emissive: "#eef8ff",
    emissiveIntensity: 0.15,
    roughness: 0.5,
  });
  const back = part(g, geo.box(w - 0.1, h - 0.2, 0.01), light, 0, h / 2, -d / 2 + 0.06, { shadow: false });
  back.userData.dynamic = true;
  for (const y of [0.55, 1.0, 1.4])
    part(g, geo.box(w - 0.11, 0.015, d - 0.12), mat("#e6f2f6", { rough: 0.2 }), 0, y, 0, { shadow: false });
  // Milk carton, eggs, pudding cups, strawberries, juice.
  part(g, geo.box(0.1, 0.22, 0.1), mat("#ffffff"), -0.22, 0.67, -0.05, { shadow: false });
  part(g, geo.box(0.106, 0.06, 0.106), mat("#6fb4ff"), -0.22, 0.7, -0.05, { shadow: false });
  for (let i = 0; i < 4; i++)
    part(g, geo.sphere(0.03, 8, 6), mat("#fff2dc"), 0.05 + (i % 2) * 0.07, 1.05, -0.08 + Math.floor(i / 2) * 0.07, {
      sy: 1.25,
      shadow: false,
    });
  for (let i = 0; i < 2; i++) {
    part(g, geo.cyl(0.045, 0.035, 0.07, 10), mat("#ffd66b"), -0.2 + i * 0.12, 1.45, -0.02, { shadow: false });
    part(g, geo.cyl(0.046, 0.046, 0.015, 10), mat("#8a4b25"), -0.2 + i * 0.12, 1.49, -0.02, { shadow: false });
  }
  for (let i = 0; i < 5; i++)
    part(g, geo.sphere(0.022, 8, 6), mat("#ff4f64"), 0.12 + (i % 3) * 0.05, 1.45, -0.05 + Math.floor(i / 3) * 0.05, {
      shadow: false,
    });
  part(g, geo.cyl(0.035, 0.035, 0.2, 10), mat("#ff9f3a", { rough: 0.3 }), 0.2, 0.68, -0.08, { shadow: false });
  part(g, geo.cyl(0.035, 0.035, 0.2, 10), mat("#a8e05f", { rough: 0.3 }), 0.28, 0.68, 0.0, { shadow: false });
  ctx.physics.box(x, FLOOR + h / 2, z, w / 2, h / 2, d / 2);

  // The door hinges on its right edge (seen from the front) and swings out toward the room.
  const hinge = group(g, w / 2, 0, d / 2);
  hinge.userData.dynamic = true;
  part(hinge, geo.rbox(w, h - 0.02, 0.05, 0.03), shell, -w / 2, h / 2, 0.025);
  part(hinge, geo.box(0.03, 0.5, 0.04), mat("#e9f4ef", { rough: 0.3 }), -w + 0.08, h * 0.6, 0.06);
  part(hinge, geo.box(w - 0.04, 0.012, 0.01), mat("#b7d8cb"), -w / 2, h * 0.32, 0.052, { shadow: false });
  // Magnets and a drawing of a cat stuck on the door.
  const pic = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.2),
    new THREE.MeshStandardMaterial({ map: fridgeDrawing(), roughness: 0.9 }),
  );
  pic.position.set(-w / 2 - 0.05, h * 0.7, 0.053);
  hinge.add(pic);
  for (const [mx, my, c] of [
    [-0.18, 0.82, "#ff6b8b"],
    [-0.3, 0.5, "#ffd166"],
    [-0.56, 0.98, "#7aa6ff"],
  ] as const)
    part(hinge, geo.cyl(0.025, 0.025, 0.02, 10), mat(c, { rough: 0.4 }), mx, h * my, 0.06, {
      rx: Math.PI / 2,
      shadow: false,
    });

  let open = false;
  packProp(hinge, pic);
  let angle = 0;
  ctx.updaters.push((dt) => {
    const want = open ? 1.95 : 0;
    angle += (want - angle) * (1 - Math.exp(-dt * (open ? 7 : 10)));
    hinge.rotation.y = angle;
    light.emissiveIntensity = 0.15 + 0.85 * Math.min(1, angle / 1.2);
    if (open && Math.random() < dt * 14) {
      // Cold mist rolls out of the bottom and sinks.
      ctx.fx.dust.spawn(
        new THREE.Vector3(x + (Math.random() - 0.5) * 0.6, FLOOR + 0.2 + Math.random() * 0.4, z + d / 2 + 0.05),
        new THREE.Vector3((Math.random() - 0.5) * 0.2, -0.1, 0.25 + Math.random() * 0.2),
        { life: 1.2, size: 0.06 + Math.random() * 0.05, drag: 1.5, grav: 0.3, color: "#e8f6ff" },
      );
    }
  });
  press(ctx, new THREE.Vector3(x, FLOOR, STAND), "🧊", t("home.fridge"), () => {
    open = !open;
    if (open) {
      ctx.sfx.noise(0.12, { vol: 0.08, freq: 900, q: 1 });
      ctx.sfx.tone(523, 0.25, { vol: 0.05, type: "triangle", delay: 0.05 });
      ctx.sfx.tone(784, 0.35, { vol: 0.05, type: "triangle", delay: 0.15 });
    } else {
      ctx.sfx.noise(0.08, { vol: 0.12, freq: 300, filter: "lowpass", delay: 0.12 });
    }
  });
}

/** Kitchen tap: water runs for a few seconds, splashing in the sink. */
function tap(ctx: GameCtx, x: number) {
  const s = ctx.scene;
  const z = -4.66;
  part(s, geo.box(0.62, 0.012, 0.44), mat("#c9ced3", { rough: 0.25 }), x, CT + 0.002, z, { shadow: false });
  part(s, geo.box(0.52, 0.014, 0.34), mat("#8f979f", { rough: 0.25 }), x, CT + 0.004, z, { shadow: false });
  const steel = mat("#dfe4e8", { rough: 0.15 });
  part(s, geo.cyl(0.02, 0.025, 0.32, 10), steel, x, CT + 0.16, z - 0.19);
  part(s, geo.torus(0.07, 0.018, Math.PI), steel, x, CT + 0.32, z - 0.12, { ry: Math.PI / 2 });
  part(s, geo.rbox(0.03, 0.03, 0.12, 0.01), steel, x + 0.06, CT + 0.25, z - 0.19, { shadow: false });
  // A bowl and two cups drying next to it.
  part(s, geo.sphere(0.09, 14, 8), mat("#ffffff"), x + 0.45, CT + 0.06, z + 0.02, { sy: 0.55 });
  part(s, geo.cyl(0.04, 0.035, 0.09, 12), mat("#ff9fbd"), x - 0.42, CT + 0.045, z + 0.05);
  part(s, geo.cyl(0.04, 0.035, 0.09, 12), mat("#8fd0ff"), x - 0.42, CT + 0.045, z - 0.07);

  const water = new THREE.Mesh(
    geo.cyl(0.014, 0.018, 1, 8),
    new THREE.MeshStandardMaterial({ color: "#bfe6ff", roughness: 0.1, transparent: true, opacity: 0.75 }),
  );
  water.userData.dynamic = true;
  const top = CT + 0.3;
  water.position.set(x, top, z - 0.05);
  water.scale.y = 0.001;
  s.add(water);
  let run = 0;
  let flow = 0;
  ctx.updaters.push((dt, t) => {
    run -= dt;
    flow += ((run > 0 ? 1 : 0) - flow) * (1 - Math.exp(-dt * 12));
    const len = (top - CT) * flow;
    water.scale.y = Math.max(0.001, len);
    water.position.y = top - len / 2;
    water.scale.x = water.scale.z = 1 + Math.sin(t * 40) * 0.15;
    if (run > 0 && Math.random() < dt * 30) {
      const a = Math.random() * Math.PI * 2;
      ctx.fx.dust.spawn(
        new THREE.Vector3(x, CT + 0.02, z - 0.05),
        new THREE.Vector3(Math.cos(a) * 0.5, 0.6 + Math.random() * 0.6, Math.sin(a) * 0.5),
        {
          life: 0.35,
          size: 0.015 + Math.random() * 0.015,
          grav: 9,
          color: "#d6f0ff",
        },
      );
    }
  });
  press(ctx, new THREE.Vector3(x, FLOOR, STAND), "🚰", t("home.tap"), () => {
    if (run <= 0) ctx.sfx.noise(2.6, { vol: 0.06, freq: 1800, q: 0.6, loop: true, attack: 0.08 });
    ctx.sfx.tone(300, 0.08, { vol: 0.05, type: "triangle" });
    run = 2.6;
  });
}

/** Rice cooker: plays a little tune, pops its lid, and lets out a big puff of steam over the rice. */
function riceCooker(ctx: GameCtx, x: number) {
  const z = -4.62;
  const g = group(ctx.scene, x, CT, z);
  g.userData.dynamic = true;
  part(g, geo.cyl(0.16, 0.17, 0.2, 20), mat("#fbf7f0", { rough: 0.35 }), 0, 0.1, 0);
  part(g, geo.cyl(0.171, 0.171, 0.05, 20), mat("#ffb3c6", { rough: 0.4 }), 0, 0.06, 0);
  part(
    g,
    geo.rbox(0.1, 0.05, 0.02, 0.01),
    glows(mat("#9be59b", { emissive: "#9be59b", emissiveIntensity: 0.6 }), 1),
    0,
    0.12,
    0.165,
    { shadow: false },
  );
  // Rice inside (seen when the lid is up).
  part(g, geo.sphere(0.14, 16, 8), mat("#ffffff", { rough: 0.95 }), 0, 0.17, 0, { sy: 0.25 });
  const lid = group(g, 0, 0.2, -0.16);
  part(lid, geo.sphere(0.165, 20, 10), mat("#fbf7f0", { rough: 0.35 }), 0, 0, 0.16, { sy: 0.32 });
  part(lid, geo.rbox(0.06, 0.03, 0.04, 0.01), mat("#ffb3c6"), 0, 0.02, 0.32);
  const pop = new Spring(ctx, 120, 6);
  let open = 0;
  ctx.updaters.push((dt) => {
    open -= dt;
    lid.rotation.x = THREE.MathUtils.lerp(lid.rotation.x, open > 0 ? -1.4 : 0, 1 - Math.exp(-dt * 10));
    g.scale.set(1 - pop.x * 0.5, 1 + pop.x, 1 - pop.x * 0.5);
    if (open > 0 && Math.random() < dt * 8) steam(ctx, new THREE.Vector3(x, CT + 0.25, z), 1, 0.15);
  });
  press(ctx, new THREE.Vector3(x, FLOOR, STAND), "🍚", t("home.rice"), () => {
    if (open > 0) return;
    // A cheerful "it's ready" tune (made up), then the lid pops.
    play(
      ctx.sfx,
      [
        [3, 0, 1],
        [7, 1, 1],
        [10, 2, 1],
        [15, 3, 2],
        [12, 5, 1],
        [15, 6, 3],
      ],
      { beat: 0.14, type: "sine", vol: 0.08, octave: 1 },
    );
    later(ctx, 1.3, () => {
      open = 3.5;
      pop.kick(3);
      ctx.sfx.pop();
      steam(ctx, new THREE.Vector3(x, CT + 0.25, z), 10, 0.2);
    });
  });
}

/** Kettle on the stove: the flame comes on, then it whistles and puffs steam, then switches off. */
function kettle(ctx: GameCtx, shell: Shell, x: number) {
  const s = ctx.scene;
  const z = -4.62;
  part(s, geo.box(0.72, 0.03, 0.46), mat("#2f3238", { rough: 0.2 }), x, CT + 0.015, z, { shadow: false });
  for (const dx of [-0.17, 0.17])
    part(s, geo.torus(0.08, 0.012), mat("#55595f"), x + dx, CT + 0.035, z, { rx: Math.PI / 2, shadow: false });
  const flame = new THREE.Mesh(
    geo.torus(0.07, 0.02),
    new THREE.MeshBasicMaterial({ color: "#5aa8ff", transparent: true, opacity: 0.85 }),
  );
  flame.rotation.x = Math.PI / 2;
  flame.position.set(x - 0.17, CT + 0.05, z);
  flame.userData.dynamic = true;
  flame.visible = false;
  s.add(flame);
  // Range hood.
  const hood = new THREE.Mesh(geo.rbox(0.8, 0.3, 0.42, 0.04), mat("#e7e1d6", { rough: 0.4 }));
  hood.position.set(x, FLOOR + 1.85, -4.75);
  hood.castShadow = true;
  shell.mount(hood);
  // The kettle itself: a round yellow enamel kettle with a spout and handle.
  const k = group(s, x - 0.17, CT + 0.04, z);
  k.userData.dynamic = true;
  const enamel = mat("#f2c14e", { rough: 0.3 });
  part(k, geo.sphere(0.12, 16, 12), enamel, 0, 0.09, 0, { sy: 0.78 });
  part(k, geo.cyl(0.02, 0.035, 0.14, 8), enamel, 0.12, 0.13, 0, { rz: -0.9 });
  part(k, geo.torus(0.08, 0.012, Math.PI), mat("#3b3b3b"), 0, 0.17, 0, { rz: 0 });
  const lid = part(k, geo.sphere(0.045, 10, 6), mat("#3b3b3b"), 0, 0.185, 0, { sy: 0.6 });
  packProp(k, lid);
  const spout = new THREE.Vector3(x - 0.17 + 0.18, CT + 0.25, z);
  let t0 = -99;
  let now = 0;
  ctx.updaters.push((dt, t) => {
    now = t;
    const e = t - t0;
    const on = e < 5.5;
    flame.visible = on;
    if (on) flame.scale.setScalar(1 + Math.sin(t * 30) * 0.08);
    const boiling = e > 2.2 && e < 5.5;
    lid.position.y = 0.185 + (boiling ? Math.abs(Math.sin(t * 28)) * 0.012 : 0);
    k.rotation.z = boiling ? Math.sin(t * 34) * 0.03 : 0;
    if (boiling && Math.random() < dt * 22) {
      ctx.fx.dust.spawn(
        spout,
        new THREE.Vector3(0.5 + Math.random() * 0.2, 0.5 + Math.random() * 0.3, (Math.random() - 0.5) * 0.15),
        {
          life: 1.1,
          size: 0.04 + Math.random() * 0.04,
          drag: 1.2,
          color: "#ffffff",
        },
      );
    }
  });
  press(ctx, new THREE.Vector3(x, FLOOR, STAND), "🫖", t("home.kettle"), () => {
    if (now - t0 < 5.5) return;
    t0 = now;
    // Click-click-whoomp of the burner.
    ctx.sfx.tone(1800, 0.03, { vol: 0.05, type: "square" });
    ctx.sfx.tone(1800, 0.03, { vol: 0.05, type: "square", delay: 0.12 });
    ctx.sfx.noise(0.4, { vol: 0.08, freq: 400, filter: "lowpass", delay: 0.2 });
    // Whistle: two wobbling notes rising.
    for (let i = 0; i < 6; i++)
      ctx.sfx.tone(1500 + i * 60, 0.5, { vol: 0.035, delay: 2.2 + i * 0.5, slideTo: 1700 + i * 60 });
  });
}

/** A toaster: lever down, tick-tick-tick, POP! Two slices jump out and drop back in. */
function toaster(ctx: GameCtx, x: number) {
  const z = -4.6;
  const g = group(ctx.scene, x, CT, z);
  const body = mat("#e86a5c", { rough: 0.35 });
  part(g, geo.rbox(0.28, 0.2, 0.17, 0.05), body, 0, 0.1, 0);
  for (const dz of [-0.035, 0.035])
    part(g, geo.box(0.18, 0.012, 0.022), mat("#3b2b26"), 0, 0.201, dz, { shadow: false });
  const lever = part(g, geo.rbox(0.03, 0.03, 0.05, 0.01), mat("#3b3b3b"), 0.155, 0.16, 0);
  lever.userData.dynamic = true;
  const slices = [-0.035, 0.035].map((dz) => {
    const sl = group(ctx.scene, x, CT + 0.14, z + dz);
    sl.userData.dynamic = true;
    part(sl, geo.rbox(0.13, 0.13, 0.018, 0.02), mat("#d99a52", { rough: 0.8 }), 0, 0, 0);
    part(sl, geo.rbox(0.11, 0.11, 0.02, 0.02), mat("#f3d9a4", { rough: 0.9 }), 0, 0.005, 0);
    return { g: sl, y: 0, vy: 0, spin: 0 };
  });
  let state: "idle" | "down" | "air" = "idle";
  let timer = 0;
  ctx.updaters.push((dt) => {
    timer -= dt;
    if (state === "down") {
      lever.position.y = 0.06;
      for (const s of slices) s.y = -0.09;
      if (Math.random() < dt * 4) ctx.sfx.tone(2400, 0.02, { vol: 0.02, type: "square" });
      if (timer <= 0) {
        state = "air";
        ctx.sfx.pop();
        ctx.sfx.boing();
        for (const [i, s] of slices.entries()) {
          s.vy = 2.4 + i * 0.3;
          s.spin = (i ? -1 : 1) * 7;
        }
      }
    } else {
      lever.position.y += (0.16 - lever.position.y) * Math.min(1, dt * 12);
    }
    let resting = true;
    for (const s of slices) {
      if (state === "air") {
        s.vy -= 12 * dt;
        s.y += s.vy * dt;
        if (s.y < 0 && s.vy < 0) {
          s.y = 0;
          s.vy = 0;
          s.spin = 0;
        } else resting = false;
      }
      s.g.position.y = CT + 0.14 + s.y;
      s.g.rotation.z = s.y > 0.02 ? s.g.rotation.z + s.spin * dt : 0;
    }
    if (state === "air" && resting) state = "idle";
  });
  press(ctx, new THREE.Vector3(x, FLOOR, STAND), "🍞", t("home.toast"), () => {
    if (state !== "idle") return;
    state = "down";
    timer = 1.6;
    ctx.sfx.tone(200, 0.06, { vol: 0.08, type: "square" });
  });
}

/**
 * Kitchen table with three chairs. Sit down; with bread in hand, she sits and eats it all up.
 * Once dinner is served (`serve`), she stays seated for photos and her chair scoots back for them
 * (`KITCHEN_SPOTS.momoSeat`). `sit` sits her on it.
 */
function table(ctx: GameCtx, x: number, z: number) {
  const s = ctx.scene;
  const wood = mat("#c98a55");
  const top = FLOOR + 0.62;
  part(s, geo.rbox(1.1, 0.05, 0.75, 0.02), wood, x, top, z);
  for (const [dx, dz] of [
    [-0.48, -0.3],
    [0.48, -0.3],
    [-0.48, 0.3],
    [0.48, 0.3],
  ])
    part(s, geo.box(0.05, 0.6, 0.05), wood, x + dx, FLOOR + 0.3, z + dz);
  ctx.physics.box(x, FLOOR + 0.32, z, 0.55, 0.32, 0.38);
  // Placemats and a plate.
  part(s, geo.box(0.36, 0.006, 0.26), mat("#9fd3c7"), x, top + 0.028, z + 0.2, { shadow: false });
  part(s, geo.box(0.36, 0.006, 0.26), mat("#ffc2a8"), x, top + 0.028, z - 0.2, { shadow: false });
  part(s, geo.cyl(0.1, 0.08, 0.02, 16), mat("#ffffff", { rough: 0.3 }), x, top + 0.04, z + 0.2);
  // A croissant appears on her plate when she eats here.
  const bun = group(s, x, top + 0.07, z + 0.2);
  bun.userData.dynamic = true;
  part(bun, geo.torus(0.05, 0.03, Math.PI * 1.25), mat("#e3a04f", { rough: 0.7 }), 0, 0, 0, { rx: Math.PI / 2 });
  bun.visible = false;
  const chairs: [number, number, number][] = [
    [x, z + 0.68, Math.PI],
    [x, z - 0.68, 0],
    [x + 0.85, z, -Math.PI / 2],
  ];
  const [hers, herBody] = chairs.map(([cx, cz, yaw], i) => {
    const c = group(s, cx, FLOOR, cz, yaw);
    // Hers scoots back for photos.
    if (i === 0) c.userData.dynamic = true;
    part(c, geo.rbox(0.4, 0.05, 0.4, 0.02), wood, 0, 0.4, 0);
    for (const [dx, dz] of [
      [-0.17, -0.17],
      [0.17, -0.17],
      [-0.17, 0.17],
      [0.17, 0.17],
    ])
      part(c, geo.box(0.04, 0.4, 0.04), wood, dx, 0.2, dz);
    part(c, geo.rbox(0.4, 0.35, 0.04, 0.02), wood, 0, 0.62, -0.18);
    return [c, ctx.physics.box(cx, FLOOR + 0.2, cz, 0.2, 0.2, 0.2).parent()!] as const;
  })[0];
  const seat = new THREE.Vector3(x, FLOOR + 0.45, z + 0.62);
  /** Where she presses to sit: just behind the chair. */
  const at = new THREE.Vector3(x, FLOOR, z + 0.95);
  const place = KITCHEN_SPOTS.momoSeat;
  const home = hers.position.clone();
  let served = false;
  /** She's on this chair (at dinner). */
  let on = false;
  /** How far the chair is scooted back for a photo (0..1). It only moves with her on it. */
  let back = 0;
  const stand = new THREE.Vector3();
  /** Put the chair, her seat and the spot she stands up on where `back` says. */
  const scoot = () => {
    const { photo } = place;
    const k = THREE.MathUtils.smoothstep(back, 0, 1);
    const yaw = THREE.MathUtils.lerp(place.yaw, photo.yaw, k);
    const p = hers.position.lerpVectors(home, photo.chair, k);
    hers.rotation.y = yaw;
    herBody.setTranslation({ x: p.x, y: FLOOR + 0.2, z: p.z }, true);
    herBody.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    seat.set(p.x + Math.sin(yaw) * 0.06, FLOOR + 0.45, p.z + Math.cos(yaw) * 0.06);
    // Behind the chair.
    at.set(p.x - Math.sin(yaw) * 0.27, FLOOR, p.z - Math.cos(yaw) * 0.27);
    stand.lerpVectors(place.stand, photo.stand, k);
    ctx.movePlayer?.(stand.x, stand.y, stand.z);
    ctx.player?.().moveSeat(seat, yaw);
  };
  const sit = () => {
    if (!served) return ctx.sitPlayer?.(seat, place.yaw);
    on = true;
    ctx.sitPlayer?.(seat, hers.rotation.y, "sit", place.photo.view);
    scoot();
  };
  ctx.updaters.push((dt) => {
    on &&= !!ctx.isSeated?.();
    const want = ctx.firstPerson ? 1 : 0;
    if (!on || back === want) return;
    if (back === 0 || back === 1) {
      // Chair legs over the floorboards.
      ctx.sfx.noise(0.42, { vol: 0.07, freq: 420, q: 1.4, attack: 0.06 });
    }
    // As long as the camera takes to come up.
    back = THREE.MathUtils.clamp(back + (want ? dt : -dt) / 0.6, 0, 1);
    scoot();
  });
  /** Dinner is on the table: from now on she takes photos from her chair, scooting back for them. */
  const serve = () => {
    served = true;
  };
  let eating = 0;
  ctx.updaters.push((dt) => {
    if (eating <= 0) return;
    eating -= dt;
    if (Math.random() < dt * 6) {
      ctx.fx.dust.spawn(
        new THREE.Vector3(x, top + 0.1, z + 0.25),
        new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.8, (Math.random() - 0.5) * 0.6),
        {
          life: 0.5,
          size: 0.015,
          grav: 6,
          color: "#e3a04f",
        },
      );
    }
    if (eating <= 0) {
      bun.visible = false;
      ctx.fx.hearts.spawn(new THREE.Vector3(x, top + 0.6, z + 0.5), new THREE.Vector3(0, 0.8, 0), {
        life: 1.2,
        size: 0.12,
        color: "#ff7aa8",
      });
    }
  });
  press(ctx, at, "🪑", t("act.sit"), sit, {
    radius: 0.75,
    enabled: () => !ctx.isSeated?.(),
    onUse: {
      ...PLAIN,
      bread: () => {
        // Bread from the bakery goes on her plate, and she eats it at the table.
        sit();
        if (served) return; // The stew is in the way.
        ctx.hold(NONE);
        bun.visible = true;
        eating = 2.4;
        for (let i = 0; i < 3; i++) later(ctx, 0.3 + i * 0.7, () => ctx.sfx.yum());
      },
    },
  });
  return { sit, serve };
}

/** The kitchen table, for dinner. */
export type KitchenTable = ReturnType<typeof table>;

/** A child's drawing of a cat, stuck on the fridge. */
function fridgeDrawing() {
  return canvasTexture(128, 100, (g, w, h) => {
    g.fillStyle = "#fffdf6";
    g.fillRect(0, 0, w, h);
    g.lineWidth = 4;
    g.lineCap = "round";
    g.strokeStyle = "#ff8a3d";
    g.beginPath();
    g.arc(64, 58, 26, 0, Math.PI * 2);
    g.moveTo(42, 42);
    g.lineTo(46, 22);
    g.lineTo(56, 34);
    g.moveTo(86, 42);
    g.lineTo(82, 22);
    g.lineTo(72, 34);
    g.stroke();
    g.fillStyle = "#3b2b26";
    g.fillRect(54, 52, 5, 5);
    g.fillRect(70, 52, 5, 5);
    g.strokeStyle = "#ff6b8b";
    g.beginPath();
    g.arc(64, 64, 6, 0.2, Math.PI - 0.2);
    g.stroke();
    g.fillStyle = "#ffd166";
    g.beginPath();
    g.arc(18, 18, 10, 0, Math.PI * 2);
    g.fill();
  });
}

function calendarTexture() {
  return canvasTexture(128, 176, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffb3c6";
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      g.ellipse(
        64 + Math.cos((i / 5) * Math.PI * 2) * 18,
        44 + Math.sin((i / 5) * Math.PI * 2) * 18,
        13,
        13,
        0,
        0,
        Math.PI * 2,
      );
      g.fill();
    }
    g.fillStyle = "#ffd166";
    g.beginPath();
    g.arc(64, 44, 10, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#c9c2b7";
    for (let r = 0; r < 5; r++) for (let c = 0; c < 7; c++) g.fillRect(12 + c * 15, 90 + r * 15, 9, 9);
    g.fillStyle = "#ff6b6b";
    g.fillRect(12 + 6 * 15, 90, 9, 9);
  });
}
