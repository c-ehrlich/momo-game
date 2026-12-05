import * as THREE from "three";
import { geo, mat, part, group } from "../engine/kit";
import type { GameCtx, GiftInfo } from "./context";

/** Box colors and names for Japan's omiyage. Japan's gift ids are `gift-0` … `gift-5` (kept for old saves). */
export const OMIYAGE = [
  { name: "gift.manju", box: "#ff9fae", ribbon: "#ffffff" },
  { name: "gift.senbei", box: "#ffd166", ribbon: "#e0526b" },
  { name: "gift.tea", box: "#8fd3a0", ribbon: "#ffffff" },
  { name: "gift.cookies", box: "#7aa6ff", ribbon: "#ffd166" },
  { name: "gift.mango", box: "#ffb347", ribbon: "#3fa37a" },
  { name: "gift.dango", box: "#f6c6d8", ribbon: "#8fd3a0" },
] satisfies Omit<GiftInfo, "id">[];

/** A floating gift box that is collected by walking into it. */
export class Pickup {
  readonly root: THREE.Group;
  collected = false;
  private anim = 0;
  private sparkleT = 0;
  /** Where the gift floats. Moving it moves the gift (a gift riding a baggage carousel). */
  readonly base: THREE.Vector3;
  /** Seconds until it can be collected (a handed-out gift pops up first). */
  private wait = 0;
  private grow = 1;

  constructor(
    private ctx: GameCtx,
    pos: THREE.Vector3,
    readonly info: Omit<GiftInfo, "id"> & { id?: string },
    private onCollect: (p: Pickup) => void,
    o: { appear?: boolean } = {},
  ) {
    this.base = pos.clone();
    if (o.appear) {
      this.wait = 0.55;
      this.grow = 0;
      ctx.sfx.pop();
    }
    this.root = group(ctx.scene, pos.x, pos.y, pos.z);
    const box = group(this.root, 0, 0.55, 0);
    part(box, geo.rbox(0.36, 0.3, 0.36, 0.05), mat(info.box, { rough: 0.5 }));
    part(box, geo.rbox(0.4, 0.1, 0.4, 0.04), mat(info.box, { rough: 0.5 }), 0, 0.17, 0);
    const rib = mat(info.ribbon, { rough: 0.4 });
    part(box, geo.rbox(0.07, 0.33, 0.37, 0.02), rib);
    part(box, geo.rbox(0.37, 0.33, 0.07, 0.02), rib);
    for (const s of [1, -1])
      part(box, geo.sphere(0.07, 10, 8), rib, s * 0.06, 0.26, 0, { sx: 1.2, sy: 0.7, sz: 0.5, rz: s * 0.5 });
    // Soft glow disc on the ground so it's easy to spot.
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(0.5, 24),
      new THREE.MeshBasicMaterial({ color: "#fff3b0", transparent: true, opacity: 0.5, depthWrite: false }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.03;
    this.root.add(glow);
  }

  update(dt: number, t: number) {
    if (this.collected) {
      if (this.anim < 1) {
        this.anim = Math.min(1, this.anim + dt * 3);
        const s = this.anim < 0.3 ? 1 + this.anim * 1.5 : Math.max(0, 1.45 * (1 - (this.anim - 0.3) / 0.7));
        this.root.scale.setScalar(s);
        this.root.position.y = this.base.y + this.anim * 0.8;
        if (this.anim >= 1) this.root.visible = false;
      }
      return;
    }
    const box = this.root.children[0];
    box.rotation.y = t * 1.5;
    box.position.y = 0.55 + Math.sin(t * 2.5) * 0.08;
    this.root.position.copy(this.base);
    if (this.grow < 1) {
      this.grow = Math.min(1, this.grow + dt * 3.5);
      const g = this.grow;
      this.root.scale.setScalar(g < 0.7 ? (g / 0.7) * 1.25 : 1.25 - ((g - 0.7) / 0.3) * 0.25);
      this.root.position.y = this.base.y + Math.sin(g * Math.PI) * 0.5;
    }
    this.wait -= dt;
    if (this.wait > 0) return;

    this.sparkleT -= dt;
    if (this.sparkleT < 0) {
      this.sparkleT = 0.25;
      const a = Math.random() * Math.PI * 2;
      this.ctx.fx.sparkle.spawn(
        new THREE.Vector3(
          this.base.x + Math.cos(a) * 0.35,
          this.base.y + 0.4 + Math.random() * 0.4,
          this.base.z + Math.sin(a) * 0.35,
        ),
        new THREE.Vector3(0, 0.6, 0),
        { life: 0.8, size: 0.06, color: "#fff2a0" },
      );
    }

    const p = this.ctx.playerPos;
    const dx = p.x - this.base.x;
    const dz = p.z - this.base.z;
    const dy = p.y - this.base.y;
    if (dx * dx + dz * dz < 0.7 * 0.7 && dy > -0.6 && dy < 1.0) this.collect();
  }

  private collect() {
    this.collected = true;
    this.ctx.sfx.pickup();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      this.ctx.fx.sparkle.spawn(
        new THREE.Vector3(this.base.x, this.base.y + 0.6, this.base.z),
        new THREE.Vector3(Math.cos(a) * 2.5, 1.5 + Math.random() * 2, Math.sin(a) * 2.5),
        { life: 0.8, size: 0.1, grav: 4, drag: 2, color: i % 2 ? "#ffe680" : this.info.box },
      );
    }
    this.onCollect(this);
  }
}
