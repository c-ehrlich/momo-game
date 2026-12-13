import * as THREE from "three";

type P = {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  max: number;
  size: number;
  grav: number;
  drag: number;
  spin: number;
};

const dummy = new THREE.Object3D();

function uploadPrefix(attribute: THREE.InstancedBufferAttribute, count: number) {
  // A few updates can run between draws while a ride covers the scene.
  attribute.clearUpdateRanges();
  if (!count) return;
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/** Pooled instanced particles. Size eases in quickly, then shrinks to nothing. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private pool: P[] = [];
  private next = 0;
  private spawned = false;

  constructor(
    geom: THREE.BufferGeometry,
    material: THREE.Material,
    max: number,
    private billboard: THREE.Camera | null = null,
  ) {
    this.mesh = new THREE.InstancedMesh(geom, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    );
    for (let i = 0; i < max; i++) {
      this.pool.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(),
        life: 0,
        max: 1,
        size: 0,
        grav: 0,
        drag: 0,
        spin: 0,
      });
    }
  }

  spawn(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    o: { life?: number; size?: number; grav?: number; drag?: number; color?: THREE.ColorRepresentation } = {},
  ) {
    const i = this.next;
    this.next = (this.next + 1) % this.pool.length;
    const p = this.pool[i];
    p.pos.copy(pos);
    p.vel.copy(vel);
    p.max = p.life = o.life ?? 0.6;
    p.size = o.size ?? 0.1;
    p.grav = o.grav ?? 0;
    p.drag = o.drag ?? 0;
    p.spin = (Math.random() - 0.5) * 6;
    p.color.set(o.color ?? "#ffffff");
    this.spawned = true;
  }

  update(dt: number) {
    if (!this.spawned && this.mesh.count === 0) return;
    // Keep the ring's slot order, but draw only the live particles. Colors stay in
    // place between spawns until an expired particle shifts the following slots.
    let colorsChanged = this.spawned;
    this.spawned = false;
    let count = 0;
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        colorsChanged = true;
        continue;
      }
      p.vel.y -= p.grav * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.max;
      const s = p.size * Math.min(1, t * 6) * (1 - t * t);
      dummy.position.copy(p.pos);
      if (this.billboard) dummy.quaternion.copy(this.billboard.quaternion);
      else dummy.rotation.set(t * p.spin, t * p.spin * 0.7, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(count, dummy.matrix);
      if (colorsChanged) this.mesh.setColorAt(count, p.color);
      count++;
    }
    this.mesh.count = count;
    this.mesh.visible = count > 0;
    uploadPrefix(this.mesh.instanceMatrix, count);
    if (colorsChanged && this.mesh.instanceColor) uploadPrefix(this.mesh.instanceColor, count);
  }
}

export function heartGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(-0.15, -0.3, -0.6, -0.1, -0.5, 0.2);
  s.bezierCurveTo(-0.4, 0.5, -0.05, 0.5, 0, 0.25);
  s.bezierCurveTo(0.05, 0.5, 0.4, 0.5, 0.5, 0.2);
  s.bezierCurveTo(0.6, -0.1, 0.15, -0.3, 0, -0.5);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.15,
    bevelEnabled: true,
    bevelSize: 0.05,
    bevelThickness: 0.05,
    bevelSegments: 2,
  });
  g.center();
  return g;
}
