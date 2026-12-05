import * as THREE from "three";

type P = {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  grav: number;
  drag: number;
  spin: number;
};

const dummy = new THREE.Object3D();
const color = new THREE.Color();

/** Pooled instanced particles. Size eases in quickly, then shrinks to nothing. */
export class Particles {
  readonly mesh: THREE.InstancedMesh;
  private pool: P[] = [];
  private next = 0;

  constructor(
    geom: THREE.BufferGeometry,
    material: THREE.Material,
    max: number,
    private billboard: THREE.Camera | null = null,
  ) {
    this.mesh = new THREE.InstancedMesh(geom, material, max);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < max; i++) {
      this.pool.push({
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        life: 0,
        max: 1,
        size: 0,
        grav: 0,
        drag: 0,
        spin: 0,
      });
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
      this.mesh.setColorAt(i, color.set("#ffffff"));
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
    this.mesh.setColorAt(i, color.set(o.color ?? "#ffffff"));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number) {
    for (let i = 0; i < this.pool.length; i++) {
      const p = this.pool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vel.y -= p.grav * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      const t = 1 - p.life / p.max;
      const s = p.life <= 0 ? 0 : p.size * Math.min(1, t * 6) * (1 - t * t);
      dummy.position.copy(p.pos);
      if (this.billboard) dummy.quaternion.copy(this.billboard.quaternion);
      else dummy.rotation.set(t * p.spin, t * p.spin * 0.7, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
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
