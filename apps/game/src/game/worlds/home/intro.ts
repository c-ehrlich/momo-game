import * as THREE from "three";
import { geo, mat, part } from "../../../engine/kit";
import { t } from "../../../i18n";
import type { AvatarRig } from "../../anim/avatarRig";
import { CLIPS } from "../../anim/clips";
import type { GameCtx } from "../../context";
import { buildPerson } from "../../family/person";
import { personById } from "../../family/specs";
import { buildCamera } from "../../photo";
import type { Player } from "../../player";
import { INTRO_DONE, INTRO_LIVING, type LessonShot } from "../../story";
import { INTRO_SELFIE } from "../../quests/keepsake";
import { canvasTexture } from "./bits";
import { CAT_SPOT } from "./living";
import { BEDROOM, FLOOR, inRect } from "./shell";
import { Flow, Npc } from "./field/flow";

/** Where Mama waits, out of sight, and the doorway she comes in through (the bedroom's, from the living room). */
const OFFSTAGE = new THREE.Vector3(4.9, FLOOR, 1.6);
const DOORWAY = new THREE.Vector3(4.9, FLOOR, -0.85);
/** Where she goes afterwards: the living room, near the kotatsu and the napping cat. */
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
 * The first morning, a one-button-at-a-time onboarding for a 6–7 year old. Mama talks her through it
 * (`game/talk/home.ts`), but every step also works for someone who can't read yet:
 *
 * 1. She wakes up and Mama brings a wrapped present with her name on it. The big yellow action
 *    button (`🎁`) pops up so she learns tap-to-interact by unwrapping her gift.
 * 2. Her camera rises out of the box in sparkles and flies into the top-right `📷` button.
 * 3. Mama stays in the bedroom and crouches to her eye level for a two-photo lesson:
 *    - Open the camera (`📷`) → snap a photo of Mama (only the shutter is shown; a glowing Mama
 *      chip teaches the photo-wish framing cue).
 *    - Mama steps beside her shoulder → flip to selfie (`🤳`) → snap a selfie together (both cheer,
 *      and their selfie is framed on her bedroom wall for good).
 *    - Put the camera away (`✕`).
 * 4. Mama claps, walks to the bedroom doorway and waves her over to the living room (giving her a
 *    clear target for her very first joystick push, with a gentle idle slide hint if she pauses).
 * 5. Stepping into the living room pops in her top-left notebook, right beside the
 *    napping cat on the kotatsu (wish #1 on Konan's list).
 */
export function intro(ctx: GameCtx): { asleep?: () => void; then: () => void } | undefined {
  const { fx, sfx } = ctx;
  const flow = new Flow(ctx);
  const spawnMama = (at: THREE.Vector3, yaw: number) => {
    const mamaDef = personById("mama")!;
    return new Npc(ctx, buildPerson(mamaDef.look, mamaDef.outfits[0]), at, yaw, (v) => v);
  };

  /**
   * Once the bedroom camera lesson is done, watch for her first steps (clearing the joystick hint)
   * and for stepping into the living room (revealing the notebook and pointing out the cat).
   */
  const watchLivingRoom = async (mama: Npc) => {
    const me = ctx.player!();
    const start = me.pos.clone();
    ctx.story.setMoveHint(true);
    let moved = false;
    await flow.until(() => {
      if (!moved && Math.hypot(me.pos.x - start.x, me.pos.z - start.z) > 0.65) {
        moved = true;
        ctx.story.setMoveHint(false);
      }
      return !inRect(BEDROOM, me.pos.x, me.pos.z) || me.pos.z > -0.3;
    }, Infinity);
    ctx.story.setMoveHint(false);
    if (!ctx.story.has(INTRO_LIVING)) return;
    ctx.story.remove(INTRO_LIVING);
    void mama.faceTo(me.pos);
    // Look over at the cat while Mama talks about it.
    ctx.stageCamera?.({
      at: new THREE.Vector3(CAT_SPOT.x, CAT_SPOT.y, CAT_SPOT.z),
      yaw: Math.PI / 2,
      pitch: 0.75,
      zoom: 0.7,
      height: 0,
    });
    await ctx.talk("home.notebook", { cast: { mama: mama.player } });
    ctx.stageCamera?.(null);
    ctx.story.revealNotebook();
  };

  // Reloaded after the bedroom camera lesson, before stepping into the living room: Mama waits
  // by the kotatsu so stepping out still reveals the notebook cleanly.
  if (!ctx.story.intro) {
    if (!ctx.story.has(INTRO_LIVING)) return undefined;
    const mama = spawnMama(AFTER, Math.PI);
    return { then: () => void watchLivingRoom(mama) };
  }

  // Fresh save: build Mama and the camera when the day starts asleep on the futon.
  // The present is made when Mama brings it: her name on its tag is typed after the house is built.
  let mama!: Npc;
  let box!: ReturnType<typeof present>;
  let cam!: THREE.Group;
  const asleep = () => {
    ctx.story.cutscene(true);
    mama = spawnMama(OFFSTAGE, Math.PI);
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

  const heartsOver = (p: Player, n = 5) => {
    for (let i = 0; i < n; i++)
      fx.hearts.spawn(
        p.visualPos.clone().setY(p.visualPos.y + p.avatar.height + 0.1),
        new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.8 + Math.random() * 0.4, (Math.random() - 0.5) * 0.5),
        { life: 1.2, size: 0.08, grav: -0.2, drag: 1, color: "#ff7fa0" },
      );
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
    let mamaCrouch = 0;
    let mamaCrouchGoal = 0;
    const mamaLook = new THREE.Vector3();
    let mamaLookLens = false;
    let meHold = 0;
    let meLook = 0;
    let meSmile = 0;
    const lookAt = new THREE.Vector3();
    let lensPosOf: (() => THREE.Vector3) | null = null;
    const crouchTick = (dt: number) => {
      mamaCrouch += (mamaCrouchGoal - mamaCrouch) * (1 - Math.exp(-7 * dt));
    };
    ctx.updaters.push(crouchTick);

    mama.player.pose = (rig) => {
      holdAt(mama.player, boxPos, 0.32, 0.5);
      if (mamaHold > 0.001) hands(rig, mama.player, boxPos, BOX.w / 2 + 0.01, mamaHold);
      if (mamaCrouch > 0.001) rig.set("crouch", mamaCrouch);
      if (mamaLookLens && lensPosOf) rig.lookAt.copy(lensPosOf());
      else rig.lookAt.copy(mamaLook);
      rig.set("look", 1);
      rig.set("smile", 1);
    };
    mamaLook.copy(me.visualPos).setY(me.visualPos.y + me.avatar.height * 0.8);
    me.pose = (rig) => {
      rig.lookAt.copy(lookAt);
      rig.set("look", meLook);
      rig.set("smile", meSmile);
      if (meHold > 0) hands(rig, me, box.root.visible ? box.root.position : cam.position, BOX.w / 2 + 0.01, meHold);
    };
    mama.player.avatar.root.visible = true;
    box = present(ctx.story.name);
    ctx.scene.add(box.root);
    let giftBob = 0;
    const follow = (dt: number) => {
      giftBob += dt;
      box.root.position.copy(boxPos);
      box.root.position.y += Math.sin(giftBob * 3) * 0.008;
      box.root.rotation.y = mama.player.yaw;
    };
    ctx.updaters.push(follow);
    // The fusuma slides.
    sfx.noise(0.3, { vol: 0.06, freq: 700, q: 0.8, filter: "lowpass" });
    await mama.walkTo(DOORWAY, Math.PI);
    await mama.walkTo(spot, Math.PI);
    lookAt.copy(box.root.position);
    meLook = 1;
    const cast = { mama: mama.player };
    await ctx.talk("home.morning", { cast });
    sfx.chime();

    // Step 1: Teach the Action Button by letting her unwrap the present herself.
    await ctx.story.promptAction("🎁", t("home.open"));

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
    // Mama steps back to a comfy photo distance (~1.8 m) inside the bedroom.
    const photoSpot = new THREE.Vector3(meAt.x, FLOOR, meAt.z + 1.8);
    void mama.walkTo(photoSpot, Math.PI);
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
    await flow.sleep(0.7);

    // It's hers: the 📷 flies up into the corner, she cheers, and Mama stays to try it out together!
    const flyFrom = cam.position.clone();
    cam.visible = false;
    meHold = 0;
    meLook = 0;
    me.pose = null;
    me.play(CLIPS.cheer);
    burst(flyFrom, 24, ["#fff2a0", "#ffffff", "#ff9fb8"], 1.2);
    heartsOver(mama.player, 5);
    await ctx.story.revealCamera(flyFrom);
    await ctx.talk("home.camera", { cast });

    // --- Step 2: Guided camera lesson (open → photo of Mama → selfie with Mama → close) ---
    // Mama bends down gently so her face is nicely centered right when the camera opens.
    mamaCrouchGoal = 0.34;
    let opened = false;
    let flippedToSelfie = false;
    let closed = false;
    let gotMamaPhoto = false;
    let selfieShot: LessonShot | null = null;
    let checkTarget = false;
    const mamaHead = new THREE.Vector3();

    const lesson = ctx.story.cameraLesson({
      chipObject: mama.player.avatar.root,
      chipName: t("snap.mama"),
      chipIcon: "👩",
      target: () => {
        if (!checkTarget) return null;
        mama.player.avatar.headCenter.getWorldPosition(mamaHead);
        return { center: mamaHead, r: 0.45 };
      },
      onOpen: () => {
        opened = true;
      },
      onFlip: (view) => {
        if (view === "selfie") flippedToSelfie = true;
      },
      onShot: (shot) => {
        if (!gotMamaPhoto && shot.view === "eye") {
          if (shot.hit) {
            gotMamaPhoto = true;
          } else {
            // Friendly, no-fail nudge: Mama waves and gently guides the viewfinder back to her.
            sfx.chime();
            void ctx.talk("home.missed", { cast });
            const toMama = Math.atan2(mama.pos.x - me.pos.x, mama.pos.z - me.pos.z);
            lesson.aimEye(toMama, 0.02);
          }
        } else if (gotMamaPhoto && !selfieShot && shot.view === "selfie") {
          if (shot.hit) {
            selfieShot = shot;
          } else {
            sfx.chime();
            void ctx.talk("home.closer", { cast });
            lesson.aimSelfieYaw(0);
          }
        }
      },
      onClose: () => {
        closed = true;
      },
    });
    lensPosOf = () => lesson.lensPos;

    // 2a. Open the camera (only 📷 is clickable, bouncing with 👆).
    me.direct(null);
    me.yaw = 0;
    lesson.setStep("open");
    let openWait = 0;
    await flow.until(() => {
      if (opened) return true;
      openWait += 1 / 60;
      if (openWait > 5.5) {
        openWait = 0;
        mama.player.play(CLIPS.wave);
        mama.say(["📷"], 2.0);
      }
      return false;
    }, Infinity);

    // 2b. Photo #1: Take a photo of Mama.
    ctx.stageCamera?.(null);
    mamaLookLens = true;
    checkTarget = true;
    lesson.setStep("shoot");
    await flow.until(() => gotMamaPhoto, Infinity);
    checkTarget = false;
    heartsOver(mama.player, 6);
    // Let the first print develop and fly into the roll before moving on.
    await flow.sleep(2.6);
    await ctx.talk("home.photo", { cast });

    // 2c. Mama walks beside Momo's shoulder, then prompt her to flip to selfie mode (🤳).
    // Gently center eye view toward +Z so flipping to selfie frames both of them over open tatami.
    lesson.aimEye(0, 0.02);
    mamaCrouchGoal = 0;
    mamaLookLens = false;
    const selfieSpot = new THREE.Vector3(meAt.x - 0.48, FLOOR, meAt.z - 0.22);
    await mama.walkTo(selfieSpot, 0.14);
    mamaCrouchGoal = 0.38;
    mamaLookLens = true;
    await ctx.talk("home.flip", { cast });
    lesson.setStep("flip");
    await flow.until(() => flippedToSelfie, Infinity);
    await flow.sleep(0.6);
    await ctx.talk("home.cheese", { cast });

    // 2d. Photo #2: Take a selfie together!
    checkTarget = true;
    lesson.setStep("selfie");
    await flow.until(() => selfieShot !== null, Infinity);
    checkTarget = false;
    mama.player.play(CLIPS.cheer);
    heartsOver(mama.player, 7);
    // Frame their very first selfie on her bedroom wall right away.
    ctx.story.setKeepsake(INTRO_SELFIE, selfieShot!.id, selfieShot!.canvas);
    await flow.sleep(2.6);
    await ctx.talk("home.selfie", { cast });

    // 2e. Close the camera (✕ pulses with 👆; she can also peek at her roll/album first).
    lesson.setStep("close");
    await flow.until(() => closed, Infinity);

    // Lesson done! Save progress and hand full control back to her.
    lesson.end();
    ctx.updaters.splice(ctx.updaters.indexOf(crouchTick), 1);
    mama.player.pose = null;
    mamaCrouchGoal = 0;
    await ctx.story.add(INTRO_DONE);
    await ctx.story.add(INTRO_LIVING);
    // The camera comes down out of her hands first.
    await flow.sleep(0.6);
    heartsOver(mama.player, 5);
    await ctx.talk("home.come", { cast });
    ctx.story.cutscene(false);

    // Mama claps, then walks to the bedroom doorway and waves her over to the living room!
    void watchLivingRoom(mama);
    await mama.walkTo(DOORWAY, Math.PI);
    mama.player.play(CLIPS.wave);
    mama.say(["👋"], 1.8);
    await flow.sleep(1.3);
    await mama.walkTo(AFTER, -Math.PI / 2);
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
