import * as THREE from "three";
import { geo, mat } from "../../engine/kit";

/**
 * The 3D passport: a stiff front cover on a hinge, paper sheets that bend as they turn, a block of
 * pages and the back cover. The spine runs along y at x = 0; closed, everything lies on the right
 * (x from 0 to W) facing +z. Turning a sheet rotates it about the spine onto the left side.
 *
 * A sheet's front is the right-hand page before it turns; its back is the left-hand page after.
 * Page p is on sheet floor(p / 2): even pages on the front, odd pages on the back. Page 0 is her ID.
 */

export const W = 1;
export const H = 1.42;
const SEG = 30;
const GAP = 0.004;
const COVER_T = 0.026;
const BLOCK_T = 0.03;
/** From the camera side, slightly left: shades pages as they bend. */
const LIGHT = new THREE.Vector2(-0.35, 0.94).normalize();

export class Sheet {
  /** 0 = lying on the right, π = turned over onto the left. */
  theta = 0;
  readonly front: THREE.Mesh;
  readonly back: THREE.Mesh;
  /** Bent shape along the page (distance from the spine → x, z), for placing things on it. */
  readonly X = new Float32Array(SEG + 1);
  readonly Z = new Float32Array(SEG + 1);
  z0 = 0;
  private pos: THREE.BufferAttribute;
  private colF: THREE.BufferAttribute;
  private colB: THREE.BufferAttribute;

  constructor(front: THREE.Texture, back: THREE.Texture) {
    const n = (SEG + 1) * 2;
    this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colF = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.colB = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
    const uvF: number[] = [];
    const uvB: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG;
      uvF.push(s, 0, s, 1);
      // Seen from the other side, the page's left edge is its far edge.
      uvB.push(1 - s, 0, 1 - s, 1);
      if (i < SEG) idx.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
    }
    const make = (uv: number[], col: THREE.BufferAttribute, map: THREE.Texture, side: THREE.Side) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(idx);
      g.setAttribute("position", this.pos);
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setAttribute("color", col);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, side, vertexColors: true, toneMapped: false }));
      m.frustumCulled = false;
      return m;
    };
    this.front = make(uvF, this.colF, front, THREE.FrontSide);
    this.back = make(uvB, this.colB, back, THREE.BackSide);
  }

  /** Bend the sheet for its current angle. `gutter` = how much pages curve up at the spine (0 closed, 1 open). */
  pose(gutter: number) {
    const th = this.theta;
    const c = Math.cos(th);
    // The free edge leads while it lifts and trails as it falls, like a page turned by its corner.
    const lead = 0.62 * Math.sin(2 * th);
    const p = this.pos.array as Float32Array;
    const cf = this.colF.array as Float32Array;
    const cb = this.colB.array as Float32Array;
    let x = 0;
    let z = 0;
    let prevA = 0;
    for (let i = 0; i <= SEG; i++) {
      const s = i / SEG;
      const a = th + 0.24 * gutter * Math.pow(1 - s, 4) * c + lead * Math.pow(s, 1.3);
      if (i > 0) {
        const am = (a + prevA) / 2;
        x += (Math.cos(am) * W) / SEG;
        z += (Math.sin(am) * W) / SEG;
      }
      prevA = a;
      this.X[i] = x;
      this.Z[i] = z;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        p[o] = x;
        p[o + 1] = k === 0 ? -H / 2 : H / 2;
        p[o + 2] = z + this.z0;
      }
      // Fake light: the normal of the bent page against a light from the camera, darker in the gutter.
      const nx = -Math.sin(a);
      const nz = Math.cos(a);
      const d = nx * LIGHT.x + nz * LIGHT.y;
      const gut = 1 - 0.28 * gutter * Math.exp(-s / 0.05);
      const bf = (0.72 + 0.28 * Math.max(0, d)) * gut;
      const bb = (0.72 + 0.28 * Math.max(0, -d)) * gut;
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        cf[o] = cf[o + 1] = bf;
        cf[o + 2] = bf * 0.985;
        cb[o] = cb[o + 1] = bb;
        cb[o + 2] = bb * 0.985;
      }
    }
    this.pos.needsUpdate = true;
    this.colF.needsUpdate = true;
    this.colB.needsUpdate = true;
  }

  /** A point on the posed sheet at distance `s` (0…W) from the spine, in book space. */
  at(s: number, y: number, out: THREE.Vector3) {
    const f = THREE.MathUtils.clamp(s / W, 0, 1) * SEG;
    const i = Math.min(SEG - 1, Math.floor(f));
    const t = f - i;
    return out.set(
      this.X[i] + (this.X[i + 1] - this.X[i]) * t,
      y,
      this.Z[i] + (this.Z[i + 1] - this.Z[i]) * t + this.z0,
    );
  }

  dispose() {
    for (const m of [this.front, this.back]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}

export interface BookTextures {
  cover: { art: THREE.Texture; metal: THREE.Texture; rough: THREE.Texture };
  insideCover: THREE.Texture;
  /** Every page, in order (an even count). */
  pages: THREE.Texture[];
}

export class Book {
  /** Moves, spins and squashes the whole book. */
  readonly root = new THREE.Group();
  /** Book space (spine at x = 0). Slides left as it opens so the open spread is centered. */
  readonly inner = new THREE.Group();
  readonly sheets: Sheet[] = [];
  /** Front cover angle: 0 closed, π open. */
  coverTheta = 0;
  private coverPivot = new THREE.Group();
  private owned: (THREE.Material | THREE.BufferGeometry)[] = [];

  constructor(t: BookTextures) {
    this.root.add(this.inner);
    const leather = mat("#a62c46", { rough: 0.7 });
    const cw = W + 0.035;
    const ch = H + 0.045;

    // Back cover and the block of pages on top of it.
    const backCover = new THREE.Mesh(geo.rbox(cw, ch, COVER_T, 0.012), leather);
    backCover.position.set(cw / 2 - 0.005, 0, -COVER_T / 2);
    const blockMat = new THREE.MeshStandardMaterial({ color: "#f6eedc", roughness: 1 });
    this.owned.push(blockMat);
    const block = new THREE.Mesh(geo.box(W - 0.006, H - 0.006, BLOCK_T), blockMat);
    block.position.set(W / 2, 0, BLOCK_T / 2);
    this.inner.add(backCover, block);

    for (let i = 0; i < t.pages.length; i += 2) {
      const s = new Sheet(t.pages[i], t.pages[i + 1]);
      this.sheets.push(s);
      this.inner.add(s.front, s.back);
    }

    // Front cover: leather board, foil art outside, doodles inside.
    this.inner.add(this.coverPivot);
    const board = new THREE.Mesh(geo.rbox(cw, ch, COVER_T, 0.012), leather);
    board.position.set(cw / 2 - 0.005, 0, COVER_T / 2);
    const faceGeo = new THREE.PlaneGeometry(cw - 0.012, ch - 0.012);
    const outside = new THREE.MeshStandardMaterial({
      map: t.cover.art,
      metalnessMap: t.cover.metal,
      roughnessMap: t.cover.rough,
      metalness: 1,
      roughness: 1,
    });
    const inside = new THREE.MeshBasicMaterial({ map: t.insideCover, toneMapped: false });
    this.owned.push(faceGeo, outside, inside);
    const out = new THREE.Mesh(faceGeo, outside);
    out.position.set(cw / 2 - 0.005, 0, COVER_T + 0.0008);
    const ins = new THREE.Mesh(faceGeo, inside);
    ins.position.set(cw / 2 - 0.005, 0, -0.0008);
    ins.rotation.y = Math.PI;
    this.coverPivot.add(board, out, ins);
  }

  /** How open the book is (0 closed … 1 open), from the cover. */
  get openness() {
    return THREE.MathUtils.clamp(this.coverTheta / Math.PI, 0, 1);
  }

  /** Pose the cover and every sheet for their current angles. */
  update() {
    const n = this.sheets.length;
    const open = this.openness;
    const ease = (k: number) => k * k * (3 - 2 * k);
    this.sheets.forEach((s, i) => {
      // Stacked: on the right the first sheet is on top; on the left the last one turned is.
      const zR = BLOCK_T + (n - i) * GAP;
      const zL = COVER_T + (i + 1) * GAP;
      s.z0 = THREE.MathUtils.lerp(zR, zL, ease(THREE.MathUtils.clamp(s.theta / Math.PI, 0, 1)));
      s.pose(open);
    });
    const k = THREE.MathUtils.clamp(this.coverTheta / Math.PI, 0, 1);
    this.coverPivot.position.z = THREE.MathUtils.lerp(BLOCK_T + (n + 1) * GAP + 0.002, COVER_T, ease(k));
    this.coverPivot.rotation.y = -this.coverTheta;
  }

  /** How many sheets must be turned to see page `p`. */
  static turnsFor(p: number) {
    return Math.ceil(p / 2);
  }

  /**
   * A point on page `p` (u, v from its top-left, as on the canvas), in book space. Pages on the left
   * are mirrored: their u runs from the far edge to the spine.
   */
  pagePoint(p: number, u: number, v: number, out = new THREE.Vector3()) {
    const s = this.sheets[Math.floor(p / 2)];
    const front = p % 2 === 0;
    return s.at((front ? u : 1 - u) * W, (0.5 - v) * H, out);
  }

  dispose() {
    for (const s of this.sheets) s.dispose();
    for (const o of this.owned) o.dispose();
  }
}
