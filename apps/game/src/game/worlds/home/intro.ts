import * as THREE from "three";
import { geo, mat, part } from "../../../engine/kit";
import type { AvatarRig } from "../../anim/avatarRig";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { buildCamera } from "../../photo";
import type { Player } from "../../player";
import { CAMERA } from "../../story";
import { canvasTexture } from "./bits";
import { FLOOR } from "./shell";
import { Flow, Npc } from "./field/flow";

/** Where Mama waits, out of sight, and the doorway she comes in through (the bedroom's, from the living room). */
const OFFSTAGE = new THREE.Vector3(4.9, FLOOR, 1.6);
const DOORWAY = new THREE.Vector3(4.9, FLOOR, -0.85);
/** Where she goes afterwards: the living room, by the kotatsu. */
const AFTER = new THREE.Vector3(3.3, FLOOR, 0.9);
/** The present: a box this big (meters), wrapped in pink with a yellow ribbon. */
const BOX = { w: 0.3, h: 0.22, d: 0.24 };
/**
 * The close-up when the camera comes out: how far in front of her it floats, how far to her right
 * (away from the view, so it doesn't hide her face) and how high against her head, where the view swings to (added to her yaw), its pitch and zoom (of the house's usual
 * distance), and how long it holds.
 */
const CLOSE = { ahead: 0.42, side: 0.13, up: -0.17, yaw: 0.7, pitch: 0.12, zoom: 0.24, hold: 2.8 };
const lerp = THREE.MathUtils.lerp;
const ease = (x: number) => x * x * (3 - 2 * x);
const outBack = (x: number) => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;

/**
 * The first morning: she wakes up, and Mama comes into her bedroom with a present. She holds it out,
 * Momo takes it, the lid pops off and her very own camera floats up out of it in a burst of
 * sparkles. It flies up into the corner of the screen, where the 📷 button appears, and Mama goes
 * to the living room.
 *
 * Built by the house only while she has no camera (`story.ts`). Returns what to run once she's out
 * of bed (`BuiltWorld.wake.then`). The cutscene starts right away, so she stays put through the
 * wake-up too.
 */
export function intro(ctx: GameCtx): { asleep: () => void; then: () => void } | undefined {
  if (ctx.story.has(CAMERA)) return undefined;
  const { fx, sfx } = ctx;
  const flow = new Flow(ctx);
  // Made once the day starts with her asleep (not if she comes in through the door without a camera).
  // The present is made when Mama brings it: her name on its tag is typed after the house is built.
  let mama!: Npc;
  let box!: ReturnType<typeof present>;
  let cam!: THREE.Group;
  const asleep = () => {
    ctx.story.cutscene(true);
    const mamaDef = personById("mama")!;
    mama = new Npc(ctx, buildPerson(mamaDef.look, mamaDef.outfits[0]), OFFSTAGE, Math.PI, (v) => v);
    mama.player.avatar.root.visible = false;
    cam = buildCamera();
    cam.visible = false;
    ctx.scene.add(cam);
  };

  /** Where each of them holds the box: in front, about at the middle of them. */
  const holdAt = (p: Player, out: THREE.Vector3, ahead: number, up: number) => {
    const a = p.avatar;
    return out.set(
      p.visualPos.x + Math.sin(p.yaw) * ahead,
      p.visualPos.y + a.height * up,
      p.visualPos.z + Math.cos(p.yaw) * ahead,
    );
  };
  /** Both hands on the box's sides (or the camera's), `w` = how much. */
  const hands = (rig: AvatarRig, p: Player, at: THREE.Vector3, half: number, w: number) => {
    const rx = -Math.cos(p.yaw);
    const rz = Math.sin(p.yaw);
    rig.reach.R.target.set(at.x + rx * half, at.y, at.z + rz * half);
    rig.reach.L.target.set(at.x - rx * half, at.y, at.z - rz * half);
    rig.set("reachR", w);
    rig.set("reachL", w);
  };

  /** Seconds of game time, `f(k)` with k from 0 to 1 each frame. */
  const tween = (seconds: number, f: (k: number) => void) => {
    let t = 0;
    return new Promise<void>((done) => {
      const tick = (dt: number) => {
        t = Math.min(seconds, t + dt);
        f(t / seconds);
        if (t >= seconds) {
          ctx.updaters.splice(ctx.updaters.indexOf(tick), 1);
          done();
        }
      };
      ctx.updaters.push(tick);
    });
  };

  const burst = (at: THREE.Vector3, n: number, colors: string[], speed = 1.6) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = 0.6 + Math.random() * 1.4;
      fx.sparkle.spawn(
        at.clone(),
        new THREE.Vector3(Math.cos(a) * speed * Math.random(), up * speed, Math.sin(a) * speed * Math.random()),
        {
          life: 0.8 + Math.random() * 0.5,
          size: 0.025 + Math.random() * 0.03,
          grav: 3,
          drag: 2,
          color: colors[i % colors.length],
        },
      );
    }
  };

  const play = async () => {
    const me = ctx.player!();
    const meAt = me.pos.clone();
    // She turns to the door; Mama stands a little under a meter in front of her.
    me.direct({ yaw: 0 });
    const spot = new THREE.Vector3(meAt.x, FLOOR, meAt.z + 0.95);
    // From the side, a little toward her front: her face, and Mama in profile.
    const mid = new THREE.Vector3(meAt.x, FLOOR, meAt.z + 0.4);
    const wide = { at: mid, yaw: 1.25, pitch: 0.3, zoom: 0.7 };
    ctx.stageCamera?.(wide);

    // Mama, with the present.
    const boxPos = new THREE.Vector3();
    let mamaHold = 1;
    let meHold = 0;
    let meLook = 0;
    let meSmile = 0;
    const lookAt = new THREE.Vector3();
    mama.player.pose = (rig) => {
      holdAt(mama.player, boxPos, 0.32, 0.5);
      hands(rig, mama.player, boxPos, BOX.w / 2 + 0.01, mamaHold);
      rig.lookAt.copy(me.visualPos).setY(me.visualPos.y + me.avatar.height * 0.8);
      rig.set("look", 1);
      rig.set("smile", 1);
    };
    me.pose = (rig) => {
      rig.lookAt.copy(lookAt);
      rig.set("look", meLook);
      rig.set("smile", meSmile);
      if (meHold > 0) hands(rig, me, box.root.visible ? box.root.position : cam.position, BOX.w / 2 + 0.01, meHold);
    };
    mama.player.avatar.root.visible = true;
    box = present(ctx.story.name);
    ctx.scene.add(box.root);
    const follow = () => {
      box.root.position.copy(boxPos);
      box.root.rotation.y = mama.player.yaw;
    };
    ctx.updaters.push(follow);
    // The fusuma slides.
    sfx.noise(0.3, { vol: 0.06, freq: 700, q: 0.8, filter: "lowpass" });
    await mama.walkTo(DOORWAY, Math.PI);
    await mama.walkTo(spot, Math.PI);
    lookAt.copy(box.root.position);
    meLook = 1;
    mama.say(["🎁", "💕"], 1.6);
    sfx.chime();
    await flow.sleep(1.4);

    // She holds it out, and Momo takes it.
    ctx.updaters.splice(ctx.updaters.indexOf(follow), 1);
    const from = box.root.position.clone();
    const to = holdAt(me, new THREE.Vector3(), 0.3, 0.5);
    await tween(0.8, (k) => {
      const e = ease(k);
      box.root.position.lerpVectors(from, to, e);
      box.root.position.y += Math.sin(k * Math.PI) * 0.06;
      lookAt.copy(box.root.position);
      meHold = ease(Math.min(1, k * 1.6));
      mamaHold = 1 - ease(Math.max(0, k - 0.4) / 0.6);
    });
    mamaHold = 0;
    sfx.pop();
    // Mama steps back to watch (and out of the close-up).
    void mama.walkTo(spot.clone().setZ(spot.z + 0.45), Math.PI);
    me.bounce(-5);
    await flow.sleep(0.5);
    // A happy little shake, then the lid pops.
    await tween(0.6, (k) => {
      box.root.rotation.z = Math.sin(k * Math.PI * 6) * 0.12 * (1 - k);
    });
    box.root.rotation.z = 0;
    const lidFrom = box.lid.position.clone();
    const top = box.root.position.clone().setY(box.root.position.y + BOX.h / 2);
    burst(top, 40, ["#fff2a0", "#ff9fb8", "#ffffff", "#9fe0ff"]);
    sfx.boing();
    sfx.twinkle(6);
    // Close-up: the view swoops in low on her face and the camera floating up in front of her, from
    // her front and a little to the side, so both read on a small screen.
    const fwd = new THREE.Vector3(Math.sin(me.yaw), 0, Math.cos(me.yaw));
    const head = me.avatar.headCenter.getWorldPosition(new THREE.Vector3());
    const right = new THREE.Vector3(-Math.cos(me.yaw), 0, Math.sin(me.yaw));
    const camTo = new THREE.Vector3(me.visualPos.x, 0, me.visualPos.z)
      .addScaledVector(fwd, CLOSE.ahead)
      .addScaledVector(right, CLOSE.side);
    camTo.y = Math.max(head.y + CLOSE.up, top.y + 0.17);
    const viewYaw = me.yaw + CLOSE.yaw;
    ctx.stageCamera?.({
      at: head.clone().lerp(camTo, 0.5),
      yaw: viewYaw,
      pitch: CLOSE.pitch,
      zoom: CLOSE.zoom,
      height: 0,
    });
    cam.visible = true;
    cam.position.copy(top);
    cam.rotation.set(0, viewYaw, 0);
    cam.scale.setScalar(0.01);
    await tween(1.3, (k) => {
      // The lid flies up and off to the side, spinning, and drops out of sight.
      box.lid.position.set(
        lidFrom.x + k * 0.25,
        lidFrom.y + Math.sin(Math.min(k * 1.4, 1) * Math.PI) * 0.35 - k * k * 0.3,
        lidFrom.z,
      );
      box.lid.rotation.z = -k * 5;
      box.lid.visible = k < 0.75;
      // The camera rises out of the box, turning round to show itself off (ending lens to the view).
      const e = outBack(Math.min(1, k * 1.2));
      cam.position.lerpVectors(top, camTo, ease(k));
      cam.scale.setScalar(Math.max(0.01, e * 2));
      cam.rotation.y = viewYaw + (1 - ease(k)) * Math.PI * 2;
      lookAt.copy(cam.position);
      meSmile = ease(k);
      if (Math.random() < 0.5) burst(cam.position, 1, ["#fff6b0", "#ffffff"], 0.4);
    });
    // A few seconds to look at it: it bobs and sways, she beams and hops, hearts pop over her head.
    const hop = (n: number) => {
      me.bounce(-5);
      sfx.tone(784 + n * 120, 0.1, { vol: 0.06, type: "triangle" });
      sfx.tone(1175 + n * 180, 0.14, { vol: 0.05, type: "triangle", delay: 0.08 });
      const over = head.clone().setY(head.y + 0.3);
      for (let i = 0; i < 3; i++)
        fx.hearts.spawn(
          over.clone(),
          new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 0.3, (Math.random() - 0.5) * 0.5),
          { life: 1.1, size: 0.06, grav: -0.2, drag: 1, color: "#ff7fa0" },
        );
    };
    const hops = [0.25, 1.1, 1.95];
    let hopped = 0;
    await tween(CLOSE.hold, (k) => {
      const t = k * CLOSE.hold;
      while (hopped < hops.length && t >= hops[hopped]) hop(hopped++);
      cam.position.copy(camTo).setY(camTo.y + Math.sin(t * 2.6) * 0.025);
      cam.rotation.set(0, viewYaw + Math.sin(t * 1.7) * 0.3, Math.sin(t * 2.2) * 0.08);
      // In the middle she turns to us, beaming (look what I got!), then back to it.
      const toUs =
        ease(THREE.MathUtils.clamp((t - 0.9) / 0.3, 0, 1)) * ease(THREE.MathUtils.clamp((2.2 - t) / 0.3, 0, 1));
      lookAt.lerpVectors(cam.position, ctx.camPos, toUs);
      if (Math.random() < 0.2) burst(cam.position, 1, ["#fff6b0", "#ffffff"], 0.4);
    });
    cam.rotation.z = 0;
    ctx.stageCamera?.(wide);
    // The box puffs away; she takes the camera in both hands.
    const boxAt = box.root.position.clone();
    for (let i = 0; i < 6; i++)
      fx.dust.spawn(
        boxAt.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.2, 0, (Math.random() - 0.5) * 0.2)),
        new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5, (Math.random() - 0.5) * 0.6),
        { life: 0.5, size: 0.07, grav: 0, drag: 3, color: "#ffd1dc" },
      );
    box.root.visible = false;
    const camFrom = cam.position.clone();
    const camHand = holdAt(me, new THREE.Vector3(), 0.28, 0.62);
    const turnFrom = cam.rotation.y;
    await tween(0.6, (k) => {
      cam.position.lerpVectors(camFrom, camHand, ease(k));
      // Lens forward, the way she'd hold it.
      cam.rotation.y = lerp(turnFrom, me.yaw, ease(k));
      cam.scale.setScalar(lerp(2, 1.5, ease(k)));
      lookAt.copy(cam.position);
    });
    sfx.tone(988, 0.12, { vol: 0.07, type: "triangle" });
    sfx.tone(1319, 0.2, { vol: 0.07, type: "triangle", delay: 0.1 });
    await flow.sleep(0.9);

    // It's hers: it flies up into the corner, where the 📷 button appears, and she cheers.
    const flyFrom = cam.position.clone();
    cam.visible = false;
    meHold = 0;
    meLook = 0;
    const given = ctx.story.add(CAMERA, flyFrom);
    me.play(CLIPS.cheer);
    burst(flyFrom, 24, ["#fff2a0", "#ffffff", "#ff9fb8"], 1.2);
    for (let i = 0; i < 5; i++)
      fx.hearts.spawn(
        mama.player.visualPos.clone().setY(mama.player.visualPos.y + mama.player.avatar.height + 0.1),
        new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5),
        { life: 1.2, size: 0.08, grav: -0.2, drag: 1, color: "#ff7fa0" },
      );
    mama.say(["👏", "💕"], 1.8);
    await given;
    await flow.sleep(0.4);

    // Back to her. Mama goes to the living room.
    mama.player.pose = null;
    me.pose = null;
    me.direct(null);
    ctx.stageCamera?.(null);
    ctx.story.cutscene(false);
    void mama.walkTo(DOORWAY, 0).then(() => mama.walkTo(AFTER, -Math.PI / 2));
  };

  return { asleep, then: () => void play() };
}

/** The wrapped present: a pink box with a yellow ribbon, a bow on the lid, and a tag with her name. */
function present(name: string) {
  const root = new THREE.Group();
  root.userData.dynamic = true;
  const paper = mat("#ff9fb8", { rough: 0.6 });
  const ribbon = mat("#ffd84d", { rough: 0.4 });
  const { w, h, d } = BOX;
  const base = part(root, geo.box(w, h * 0.8, d), paper, 0, -h * 0.1, 0);
  part(base, geo.box(w + 0.004, h * 0.8 + 0.004, 0.04), ribbon, 0, 0, 0, { shadow: false });
  part(base, geo.box(0.04, h * 0.8 + 0.004, d + 0.004), ribbon, 0, 0, 0, { shadow: false });
  const lid = new THREE.Group();
  lid.position.y = h * 0.3 + 0.025;
  root.add(lid);
  part(lid, geo.box(w + 0.02, 0.05, d + 0.02), paper);
  part(lid, geo.box(w + 0.024, 0.054, 0.04), ribbon, 0, 0, 0, { shadow: false });
  part(lid, geo.box(0.04, 0.054, d + 0.024), ribbon, 0, 0, 0, { shadow: false });
  // The bow: two loops and a knot.
  for (const s of [-1, 1])
    part(lid, geo.sphere(0.045, 10, 8), ribbon, s * 0.045, 0.05, 0, { sx: 1.2, sy: 0.7, sz: 0.5, rz: s * 0.5 });
  part(lid, geo.sphere(0.022, 8, 6), ribbon, 0, 0.045, 0);
  // Her name on a little tag hanging off the ribbon, toward her.
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, 0.06),
    new THREE.MeshStandardMaterial({
      map: canvasTexture(256, 128, (g, cw, ch) => {
        g.fillStyle = "#fffaf0";
        g.beginPath();
        g.roundRect(4, 4, cw - 8, ch - 8, 22);
        g.fill();
        g.fillStyle = "#e8466f";
        g.font = `600 ${Math.round(ch * 0.5)}px "Klee One", "Zen Maru Gothic", sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(name, cw / 2, ch / 2 + 4, cw - 30);
      }),
      roughness: 0.8,
      side: THREE.DoubleSide,
    }),
  );
  // On the box's left side: held out to her (turned round), that's the side the camera sees.
  tag.position.set(-w / 2 - 0.006, -h * 0.05, 0.05);
  tag.rotation.set(0, -Math.PI / 2, -0.15);
  root.add(tag);
  return { root, lid };
}
