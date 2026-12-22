import * as THREE from "three";
import { geo, mat, part } from "../engine/kit";
import type { FollowCamera } from "../engine/camera";
import type { Sfx } from "../engine/audio";
import type { Player } from "./player";
import type { AvatarRig } from "./anim/avatarRig";
import type { FrameRect } from "./snaps";

/** Looking out through the camera at her eyes, or holding it out at arm's length, facing her. */
export type PhotoView = "eye" | "selfie";

/** Seconds to raise the camera to her eye (and to put it away). */
const RAISE = 0.6;
/**
 * The angle the long side of a 3:2 picture covers, in degrees: about a 28 mm lens, and a wider one
 * for selfies. It's the same on every screen, and whichever way round she holds the camera.
 */
const LENS: Record<PhotoView, number> = { eye: 65, selfie: 80 };
/** From the long side of a 3:2 picture to its diagonal. */
const DIAGONAL = Math.hypot(3, 2) / 3;
/** She walks slower while looking through the camera. */
const WALK = 0.5;
/**
 * Selfie: how far the camera is from her face (for Momo; her head is half a meter wide), how far
 * round to her right it sits, and how far her arm may grow. Her hand isn't at the lens: it sits
 * `SELFIE_HAND` in front of it and just below the bottom of the picture, so the arm reaches out of
 * the frame like in a real selfie and never comes close enough to the lens to fill it.
 */
const SELFIE_DIST = 1.03;
const SELFIE_ASIDE = 0.38;
const SELFIE_STRETCH = 7;
const SELFIE_HAND = 0.24;
const SELFIE_PITCH = 0.14;
const LOOK_SPEED = 0.005;
const PITCH_SPEED = 0.004;
/** Selfie: she cheers for this long after the shutter, and the photo is taken this far into it. */
const CHEER = 1.1;
const CHEER_SHOT = 0.2;

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = THREE.MathUtils.smoothstep;
const ease = (x: number) => x * x * (3 - 2 * x);
const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

/**
 * The camera mode. She pulls a little camera out and holds it up to her eye: the game camera flies
 * into her head and becomes first person (the stick walks, dragging looks around). The selfie view
 * puts the camera at the end of her right arm, facing her, so a bit of the arm reaches out of the
 * picture; dragging (or the stick) swings it around her. `main.ts` calls `steer` before the player
 * moves, `update` after it, and `place` after the follow camera, which this overrides while it's up.
 * The viewfinder UI (`ui/viewfinder.ts`) is separate.
 */
export class PhotoMode {
  view: PhotoView = "eye";
  /** Called at the moment the picture is taken (after the selfie cheer has started). */
  onShot: (() => void) | null = null;
  /** Keep her standing on her mark while looking through the camera (used during the bedroom lesson). */
  lockMove = false;

  /** 0 = put away, 1 = up (hands first, then the camera view follows). */
  private b = 0;
  private want = 0;
  private player: Player | null = null;
  private walk = 1;
  /** Eye view: where she looks (facing (sin yaw, cos yaw)), pitch up. */
  private yaw = 0;
  private pitch = 0;
  /** Optional gentle auto-aim target in eye view or selfie view (cleared on arrival or as soon as she drags). */
  private guideYaw: number | null = null;
  private guidePitch = 0.02;
  private guideSelfieYaw: number | null = null;
  /** Selfie: the direction from her face to the camera. */
  private sYaw = 0;
  private sPitch = SELFIE_PITCH;
  private eyeH = 0.86;
  private k = 1;
  private dt = 0;
  private reachR = new THREE.Vector3();
  private reachL = new THREE.Vector3();
  private reachSet = false;
  /** Selfie: where the lens is (eased toward the spot the drag picks). */
  private lens = new THREE.Vector3();
  private lensSet = false;
  private cheerT = CHEER;
  private shotT = -1;
  /** The picture on the screen (NDC, see `place`). */
  private pic: FrameRect = { x0: -1, x1: 1, y0: -1, y1: 1 };
  private baseFov = 50;
  private baseNear = 0.1;
  private fromPos = new THREE.Vector3();
  private fromQ = new THREE.Quaternion();
  private toQ = new THREE.Quaternion();
  /** A stand-in camera: its `lookAt` points -Z at the target, like the real one. */
  private aim = new THREE.PerspectiveCamera();
  private model: THREE.Group;

  constructor(
    private camera: THREE.PerspectiveCamera,
    private follow: FollowCamera,
    scene: THREE.Scene,
    private sfx: Sfx,
  ) {
    this.model = buildCamera();
    this.model.visible = false;
    scene.add(this.model);
  }

  /** Up, going up, or on the way down. */
  get active() {
    return this.want > 0 || this.b > 0;
  }

  /** All the way up: the shutter works and the viewfinder shows. */
  get ready() {
    return this.want === 1 && this.b >= 1;
  }

  /** Current camera yaw (eye direction, or selfie orbit direction). */
  get currentYaw() {
    return this.view === "eye" ? this.yaw : this.sYaw;
  }

  /** Where the photo lens is in the world (for Mama to look straight into the selfie lens). */
  get lensPos() {
    return this.view === "selfie" && this.lensSet ? this.lens : this.camera.position;
  }

  /** Gently ease the eye-view aim toward `(yaw, pitch)` (cancelled as soon as she drags). */
  aimEye(yaw: number, pitch = 0.02) {
    this.guideYaw = yaw;
    this.guidePitch = pitch;
  }

  /** Gently ease the selfie orbit yaw back toward `yaw` (cancelled as soon as she drags). */
  aimSelfieYaw(yaw: number) {
    this.guideSelfieYaw = yaw;
  }

  /** Pull the camera out. */
  open(player: Player) {
    if (this.active) return;
    // From most seats she gets up; from one with a view she takes the photo sitting (`Player.sit`).
    const seat = player.photoSeat;
    if (!seat) player.stand();
    this.player = player;
    this.view = "eye";
    const a = player.avatar;
    this.k = a.height / 1.1;
    a.root.updateWorldMatrix(true, true);
    this.eyeH = a.headCenter.getWorldPosition(tmp).y - a.root.position.y;
    if (!(this.eyeH > 0.3)) this.eyeH = a.height * 0.78;
    this.yaw = seat?.view.yaw ?? player.yaw;
    this.pitch = seat?.view.pitch ?? 0.02;
    this.guideYaw = null;
    this.guideSelfieYaw = null;
    this.reachSet = false;
    this.lensSet = false;
    this.cheerT = CHEER;
    this.shotT = -1;
    this.walk = player.speedScale;
    player.speedScale = this.walk * WALK;
    player.pose = this.pose;
    player.hand.root.visible = false;
    this.baseFov = this.camera.fov;
    this.baseNear = this.camera.near;
    this.want = 1;
    this.sfx.cameraUp();
  }

  /** Put it away: the view flies back out behind her. */
  close() {
    if (this.want === 0) return;
    this.want = 0;
    const p = this.player;
    if (p) {
      // Behind her, looking where she looked, so the way out is a smooth pull back.
      this.follow.yaw = p.yaw + Math.PI;
      this.follow.snap(p.visualPos);
    }
    this.sfx.cameraDown();
  }

  /** Gone at once (a level change, the passport). */
  abort() {
    if (!this.active) return;
    this.want = 0;
    this.b = 0;
    this.cleanup();
  }

  /** Eye view ⇄ selfie. The viewfinder hides the cut with a blink. */
  flip() {
    if (!this.ready) return;
    const p = this.player!;
    const seat = p.photoSeat;
    if (this.view === "eye") {
      this.view = "selfie";
      // The camera turns round in front of her: she now faces where she was looking. On a seat with a
      // view she turns her back to it, so it's behind her in the picture.
      this.sYaw = seat ? seat.view.yaw + Math.PI : this.yaw;
      this.sPitch = seat?.view.selfie ?? SELFIE_PITCH;
      p.yaw = this.sYaw + SELFIE_ASIDE;
      this.lensSet = false;
    } else {
      this.view = "eye";
      this.yaw = seat?.view.yaw ?? this.sYaw;
      this.pitch = seat?.view.pitch ?? 0.02;
      p.yaw = this.yaw;
    }
    this.cheerT = CHEER;
    this.shotT = -1;
    this.sfx.flip();
  }

  /** Press the shutter. In a selfie she cheers first and the picture catches her mid-cheer. */
  shoot() {
    if (!this.ready || this.shotT >= 0) return false;
    if (this.view === "selfie") {
      this.cheerT = 0;
      this.shotT = CHEER_SHOT;
      this.player?.bounce(3);
    } else {
      this.shotT = 0;
    }
    return true;
  }

  /** What the stick does to her: walk in the eye view, nothing in a selfie (the stick swings the camera). */
  move(stick: THREE.Vector2, still: THREE.Vector2) {
    return this.ready && this.view === "eye" && !this.lockMove ? stick : still;
  }

  /** The yaw her walking is relative to (the follow camera's convention: it looks along -sin, -cos). */
  get moveYaw() {
    return this.yaw + Math.PI;
  }

  /** Dragging looks around (eye) or swings the camera around her (selfie). Before the player moves. */
  steer(dt: number, look: THREE.Vector2, stick: THREE.Vector2) {
    if (!this.ready) return;
    if (this.view === "eye") {
      if (look.lengthSq() > 0.25) this.guideYaw = null;
      this.yaw -= look.x * LOOK_SPEED;
      this.pitch = clamp(this.pitch - look.y * PITCH_SPEED, -0.9, 1.0);
      if (this.guideYaw !== null) {
        const dy = wrap(this.guideYaw - this.yaw);
        const dp = this.guidePitch - this.pitch;
        const r = 1 - Math.exp(-5 * dt);
        this.yaw += dy * r;
        this.pitch += dp * r;
        if (Math.abs(dy) < 0.02 && Math.abs(dp) < 0.02) this.guideYaw = null;
      }
    } else {
      if (look.lengthSq() > 0.25 || stick.lengthSq() > 0.04) this.guideSelfieYaw = null;
      this.sYaw -= look.x * LOOK_SPEED * 1.2 + stick.x * dt * 1.8;
      this.sPitch = clamp(this.sPitch + look.y * PITCH_SPEED + stick.y * dt * 1.2, -0.2, 0.85);
      if (this.guideSelfieYaw !== null) {
        const dy = wrap(this.guideSelfieYaw - this.sYaw);
        const r = 1 - Math.exp(-5 * dt);
        this.sYaw += dy * r;
        this.sPitch += (SELFIE_PITCH - this.sPitch) * r;
        if (Math.abs(dy) < 0.02) this.guideSelfieYaw = null;
      }
    }
  }

  /** Raise or lower; after the player has moved. */
  update(dt: number) {
    this.dt = dt;
    if (!this.active) return;
    const was = this.b;
    this.b = clamp(this.b + (this.want ? dt : -dt) / RAISE, 0, 1);
    if (was > 0 && this.b === 0 && this.want === 0) {
      this.cleanup();
      return;
    }
    this.cheerT += dt;
    if (this.shotT >= 0) {
      this.shotT -= dt;
      if (this.shotT < 0) {
        this.shotT = -1;
        this.sfx.shutter();
        this.onShot?.();
      }
    }
  }

  /**
   * Puts the game camera where the photo camera is (blending from the follow camera). After the
   * follow camera. `pic` is where the picture is on the screen (`Viewfinder.frameRect`).
   */
  place(pic: FrameRect) {
    this.pic = pic;
    const p = this.player;
    if (!this.active || !p) return;
    const a = p.avatar;
    const cam = this.camera;
    // Hands come up first, then the view follows them in.
    const k = ease(smooth(this.b, 0.15, 1));
    this.fromPos.copy(cam.position);
    this.fromQ.copy(cam.quaternion);

    // Her model, not her body: sitting, she's on the seat and her body waits beside it.
    const face = tmp.copy(a.root.position);
    face.y += this.eyeH;
    const aim = this.aim;
    if (this.view === "eye") {
      const cp = Math.cos(this.pitch);
      const dir = tmp2.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
      aim.position.copy(face).addScaledVector(dir, 0.08 * this.k);
      aim.lookAt(tmp2.multiplyScalar(10).add(aim.position));
    } else {
      this.aimSelfie(face);
    }
    this.toQ.copy(aim.quaternion);

    cam.position.lerpVectors(this.fromPos, aim.position, k);
    cam.quaternion.slerpQuaternions(this.fromQ, this.toQ, k);
    const fov = lerp(this.baseFov, 2 * THREE.MathUtils.radToDeg(Math.atan(this.screenTan())), k);
    const near = k > 0.5 ? 0.03 : this.baseNear;
    // Shift the lens so the middle of the picture is the middle of the viewfinder, not the screen.
    const w = cam.aspect;
    const ox = (-(pic.x0 + pic.x1) * k * w) / 4;
    const oy = ((pic.y0 + pic.y1) * k) / 4;
    const v = cam.view;
    if (cam.fov !== fov || cam.near !== near || v?.fullWidth !== w || v.offsetX !== ox || v.offsetY !== oy) {
      cam.fov = fov;
      cam.near = near;
      // In units of the screen's height; this also updates the projection.
      cam.setViewOffset(w, 1, ox, oy, w, 1);
    }

    // Looking through it, she's behind the lens (and the camera with her).
    const visible = this.view === "selfie" || k < 0.75;
    a.root.visible = visible;
    const arm = smooth(this.b, 0, 0.45);
    const m = this.model;
    m.visible = visible && arm > 0.02;
    if (m.visible) {
      m.scale.setScalar(this.k ** 0.5);
      if (this.view === "eye") {
        // Between her hands, lens out.
        p.rig.hand("R", m.position);
        m.position.add(p.rig.hand("L", tmp2)).multiplyScalar(0.5);
        m.lookAt(m.position.x + Math.sin(this.yaw), m.position.y, m.position.z + Math.cos(this.yaw));
      } else {
        // In her hand, below the picture.
        p.rig.hand("R", m.position);
        m.lookAt(face);
      }
    }
  }

  /**
   * Her pose, every frame from `Player.animate` (between clips and the rig solve). Raising: both
   * hands bring the camera up in front of her face. Selfie: the right arm reaches out to the camera
   * (it grows as far as it takes), she looks into it and smiles, and cheers when the shutter goes.
   */
  private pose = (rig: AvatarRig) => {
    const p = this.player;
    if (!p) return;
    const a = p.avatar;
    const arm = smooth(this.b, 0, 0.45);
    const k = this.k;
    const face = tmp.copy(a.root.position);
    face.y += this.eyeH;
    const r = 1 - Math.exp(-14 * this.dt);

    if (this.view === "eye") {
      p.yaw = this.bodyYaw(p, this.yaw);
      a.root.rotation.y = p.yaw;
      if (arm <= 0.001) return;
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      // Her right is (-cos, sin) when she faces (sin, cos).
      const at = (side: number, out: THREE.Vector3) =>
        out.set(
          face.x + fx * 0.2 * k - fz * side * 0.07 * k,
          face.y - 0.05 * k,
          face.z + fz * 0.2 * k + fx * side * 0.07 * k,
        );
      const tR = at(1, tmp2);
      if (!this.reachSet) this.reachR.copy(tR);
      else this.reachR.lerp(tR, r);
      const tL = at(-1, tmp2);
      if (!this.reachSet) this.reachL.copy(tL);
      else this.reachL.lerp(tL, r);
      this.reachSet = true;
      rig.reach.R.target.copy(this.reachR);
      rig.reach.L.target.copy(this.reachL);
      rig.set("reachR", arm);
      rig.set("reachL", arm);
      return;
    }

    // Selfie: she turns to the camera, which is a little to her right.
    const want = this.sYaw + SELFIE_ASIDE;
    p.yaw += wrap(want - p.yaw) * r;
    p.yaw = this.bodyYaw(p, p.yaw);
    a.root.rotation.y = p.yaw;
    const cp = Math.cos(this.sPitch);
    const dist = SELFIE_DIST * k ** 0.7 * lerp(0.35, 1, arm);
    const t = tmp2
      .set(Math.sin(this.sYaw) * cp, Math.sin(this.sPitch), Math.cos(this.sYaw) * cp)
      .multiplyScalar(dist)
      .add(face);
    this.lens.lerp(t, this.lensSet ? r : 1);
    this.lensSet = true;
    // Her hand: in front of the lens, just under the bottom edge of the screen (so it isn't in the
    // dimmed part around the picture either) and toward her side of the picture (her right is the
    // picture's left), with room for the hand itself.
    const aim = this.aimSelfie(face);
    aim.updateMatrixWorld();
    const d = SELFIE_HAND * k;
    const { x0, x1, y0, y1 } = this.pic;
    const h = d * this.screenTan();
    const side = 0.75 * h * this.camera.aspect * ((x1 - x0) / 2);
    const hand = aim.localToWorld(tmp2.set(-side, -(h * (1 + (y0 + y1) / 2) + 0.1 * k), -d));
    this.reachR.lerp(hand, this.reachSet ? r : 1);
    this.reachSet = true;
    aimArm(rig, a.armR, "armR", this.reachR, arm);
    rig.lookAt.copy(this.lens);
    rig.set("look", arm);

    const c = this.cheerT;
    const cheer = smooth(c, 0, 0.15) * (1 - smooth(c, CHEER - 0.4, CHEER));
    rig.set("smile", arm * (0.45 + 0.55 * cheer));
    if (cheer > 0.001) {
      // Free arm up in the air.
      rig.set("armL.rz", lerp(rig.get("armL.rz"), 2.5, cheer));
      rig.set("armL.rx", lerp(rig.get("armL.rx"), -0.25, cheer));
      rig.set("head.rz", rig.get("head.rz") + 0.18 * cheer);
    }
  };

  /** Which way her body faces while she looks along `yaw`: on a seat, she turns back to the front as the camera goes down. */
  private bodyYaw(p: Player, yaw: number) {
    const seat = p.photoSeat;
    return seat && this.want === 0 ? seat.yaw + wrap(yaw - seat.yaw) * ease(this.b) : yaw;
  }

  /**
   * The slope from the middle of the screen to its top edge that gives the picture its lens. Goes by
   * the picture's diagonal, which changes smoothly while the frame turns.
   */
  private screenTan() {
    const { x0, x1, y0, y1 } = this.pic;
    const diagonal = Math.hypot(((x1 - x0) / 2) * this.camera.aspect, (y1 - y0) / 2);
    return (Math.tan(THREE.MathUtils.degToRad(LENS[this.view] / 2)) * DIAGONAL) / Math.max(0.05, diagonal);
  }

  /** Selfie: the stand-in camera at the lens, aimed a little above her face so she sits low in the picture with the place behind her. */
  private aimSelfie(face: THREE.Vector3) {
    const aim = this.aim;
    aim.position.copy(this.lens);
    aim.lookAt(face.x, face.y + 0.1 * this.k, face.z);
    aim.rotateZ(-0.06);
    return aim;
  }

  private cleanup() {
    const p = this.player;
    if (p) {
      p.yaw = p.photoSeat?.yaw ?? p.yaw;
      p.pose = null;
      p.speedScale = this.walk;
      p.hand.root.visible = true;
      p.avatar.root.visible = true;
      p.avatar.armR.rotation.y = 0;
      p.avatar.armR.scale.y = 1;
    }
    this.player = null;
    this.model.visible = false;
    this.view = "eye";
    const cam = this.camera;
    cam.fov = this.baseFov;
    cam.near = this.baseNear;
    cam.clearViewOffset();
  }
}

/** Point an arm at a world position and grow it to get there (like the rig's reach, without bending the body). */
function aimArm(rig: AvatarRig, arm: THREE.Object3D, name: string, target: THREE.Vector3, w: number) {
  if (w <= 0.001) return;
  const body = rig.avatar.body;
  body.updateWorldMatrix(true, false);
  const d = body.worldToLocal(tmp.copy(target)).sub(arm.position);
  const dist = Math.max(1e-4, d.length());
  d.multiplyScalar(1 / dist);
  // The arm hangs along -Y; with rotation order XYZ these two angles point it along `d`.
  rig.set(`${name}.rx`, rig.get(`${name}.rx`) + wrap(Math.atan2(-d.z, -d.y) - rig.get(`${name}.rx`)) * w);
  rig.set(`${name}.rz`, lerp(rig.get(`${name}.rz`), Math.asin(clamp(d.x, -1, 1)), w));
  rig.set(`${name}.sy`, lerp(1, clamp(dist / rig.arm, 0.8, SELFIE_STRETCH), w));
}

function wrap(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Her little pink camera (about 13 cm wide), lens toward +Z. The intro's present has one inside. */
export function buildCamera() {
  const g = new THREE.Group();
  g.userData.dynamic = true;
  const body = mat("#ff9fb8", { rough: 0.45 });
  const dark = mat("#3a3140", { rough: 0.25 });
  const white = mat("#fffaf0", { rough: 0.4 });
  part(g, geo.rbox(0.13, 0.085, 0.05, 0.018), body);
  part(g, geo.cyl(0.03, 0.033, 0.03, 18), white, 0, 0, 0.035, { rx: Math.PI / 2 });
  part(g, geo.cyl(0.022, 0.022, 0.012, 18), dark, 0, 0, 0.052, { rx: Math.PI / 2 });
  part(g, geo.box(0.026, 0.016, 0.006), white, 0.042, 0.026, 0.026);
  part(g, geo.cyl(0.011, 0.011, 0.012, 10), white, -0.04, 0.047, 0);
  for (const m of g.children) m.castShadow = false;
  return g;
}
