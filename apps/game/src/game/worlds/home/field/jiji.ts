import * as THREE from "three";
import { geo, mat, part, group } from "../../../../engine/kit";
import type { Layer } from "../../../../engine/anim/animator";
import type { GameCtx } from "../../../context";
import { buildPerson } from "../../../family/person";
import { personById } from "../../../family/specs";
import { CLIPS } from "../../../anim/clips";
import { FIELD_CLIPS } from "./clips";
import { Npc, type Flow } from "./flow";

const tmp = new THREE.Vector3();

/**
 * じいじ, working in his field. Left alone he hoes the soil at his spot (the hoe stays stuck in the
 * ground there while he's off doing something else). The games borrow him with `job()`: one at a
 * time, and he goes back to hoeing when it's done. He waves when she comes close.
 */
export class Jiji extends Npc {
  /** A game has him (`job`). */
  busy = false;
  private hoeLayer: Layer | null = null;
  private hoe: THREE.Group;
  private inHand = false;
  private waved = 0;

  constructor(
    private c: GameCtx,
    private flow: Flow,
    /** Where he hoes, facing `yaw`. */
    private home: { pos: THREE.Vector3; yaw: number },
    bounds: (p: THREE.Vector3) => void,
  ) {
    const person = personById("jiji")!;
    super(c, buildPerson(person.look, person.outfits[0]), home.pos, home.yaw, bounds);
    this.hoe = makeHoe(c.scene);
    this.park();
    c.updaters.push((dt) => this.update(dt));
    void this.idle();
  }

  /** The hoe in his hands, or stuck in the soil at his spot. */
  private park() {
    this.inHand = false;
    const { pos, yaw } = this.home;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    // Upside down: blade in the soil, handle up.
    this.hoe.position.set(pos.x + fx * 0.75, 1.0, pos.z + fz * 0.75);
    this.hoe.rotation.set(Math.PI - 0.12, yaw, 0);
  }

  private update(dt: number) {
    const p = this.player;
    if (this.inHand) {
      // The handle runs through his right hand; the blade end goes ahead of him.
      // Straight out ahead of him (in the plane of his swing, whatever his arms do sideways).
      p.avatar.armR.updateWorldMatrix(true, false);
      p.rig.hand("R", this.hoe.position);
      this.hoe.position.lerp(p.rig.hand("L", tmp), 0.5);
      p.avatar.body.getWorldQuaternion(this.hoe.quaternion);
      this.hoe.rotateX(p.avatar.armR.rotation.x + 2.41);
    }
    // A wave when she comes over, now and then.
    this.waved = Math.max(0, this.waved - dt);
    const d = Math.hypot(this.c.playerPos.x - p.pos.x, this.c.playerPos.z - p.pos.z);
    if (!this.busy && d < 3 && this.waved === 0) {
      this.waved = 25;
      void this.greet();
    }
  }

  private async greet() {
    if (this.busy) return;
    this.stopHoeing();
    await this.faceTo(this.c.playerPos);
    if (this.busy) return;
    this.player.play(CLIPS.wave, { loops: 1 });
    this.say(["👋", "😊"], 1.6);
    await this.flow.sleep(1.7);
    if (!this.busy) void this.idle();
  }

  /** Back to his spot, hoe in hand, and hoe away. */
  async idle() {
    await this.walkTo(this.home.pos, this.home.yaw);
    if (this.busy || this.hoeLayer) return;
    this.inHand = true;
    this.hoeLayer = this.player.play(FIELD_CLIPS.hoe, {
      loops: 1e6,
      onEvent: (e) => {
        if (e.name !== "chop") return;
        // Dust where the blade bites.
        const yaw = this.player.yaw;
        const at = new THREE.Vector3(this.pos.x + Math.sin(yaw) * 0.8, 0.05, this.pos.z + Math.cos(yaw) * 0.8);
        for (let i = 0; i < 5; i++)
          this.c.fx.dust.spawn(
            at.clone(),
            new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8),
            { life: 0.5, size: 0.04, grav: 4, color: "#9b7653" },
          );
        const d = Math.hypot(this.c.playerPos.x - this.pos.x, this.c.playerPos.z - this.pos.z);
        if (d < 8) this.c.sfx.noise(0.08, { vol: 0.05 * (1 - d / 8), freq: 500, filter: "lowpass" });
      },
    });
  }

  private stopHoeing() {
    this.hoeLayer?.stop(0.25);
    this.hoeLayer = null;
    if (this.inHand) this.park();
  }

  /** Hoe somewhere else for a few chops (digging holes for seeds). Resolves after `chops` chops. */
  async dig(at: THREE.Vector3, yaw: number, chops: number, onChop: (i: number) => void) {
    await this.walkTo(at, yaw);
    this.inHand = true;
    let n = 0;
    await new Promise<void>((done) => {
      const layer = this.player.play(FIELD_CLIPS.hoe, {
        loops: chops - 1,
        onEvent: (e) => {
          if (e.name !== "chop") return;
          onChop(n++);
          this.c.sfx.noise(0.08, { vol: 0.06, freq: 500, filter: "lowpass" });
        },
        onDone: () => done(),
      });
      void layer;
    });
  }

  /**
   * A game borrows him. Returns false (and runs nothing) if another game has him. When `fn` ends he
   * puts the hoe back and goes back to hoeing.
   */
  async job(fn: () => Promise<void>) {
    if (this.busy) return false;
    this.busy = true;
    this.stopHoeing();
    try {
      await fn();
    } finally {
      this.busy = false;
      this.park();
      this.free();
      void this.idle();
    }
    return true;
  }

  /** A longer scene takes him over until `giveBack()` (the giant turnip). */
  borrow() {
    this.busy = true;
    this.stopHoeing();
    this.free();
  }

  giveBack() {
    this.busy = false;
    this.waved = 25;
    this.player.pose = null;
    this.park();
    this.free();
    void this.idle();
  }

  /** A quick reaction that doesn't need him to walk anywhere (shaking his head at a green tomato). */
  async react(look: THREE.Vector3, play: () => void) {
    if (this.busy) return;
    this.busy = true;
    this.stopHoeing();
    await this.faceTo(look);
    play();
    await this.flow.sleep(1.4);
    this.busy = false;
    void this.idle();
  }
}

/** A Japanese hoe (kuwa): a wooden handle and a wide steel blade at right angles. Origin at the grip. */
function makeHoe(scene: THREE.Object3D) {
  const g = group(scene);
  g.userData.dynamic = true;
  // Handle along +y from the grip end; the blade at the far end, pointing back down at the soil.
  part(g, geo.cyl(0.018, 0.02, 1.15, 7), mat("#a57b4f", { rough: 0.7 }), 0, 0.45, 0);
  const head = group(g, 0, 1.0, 0);
  part(head, geo.box(0.05, 0.08, 0.06), mat("#6b4a33"), 0, 0, 0);
  part(head, geo.box(0.16, 0.24, 0.012), mat("#8e959c", { rough: 0.4 }), 0, -0.02, 0.1, { rx: 1.25 });
  return g;
}
