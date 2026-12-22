import * as THREE from "three";

const KEY = "momo.questMarker.v1";

/** The quest marker is on (a setting kept in this browser; on unless switched off). */
export function questMarkerOn() {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
}

export function setQuestMarkerOn(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    // Ignore: it just won't be remembered.
  }
}

/** Where the marker should be: a point in the world, and the sticker of what it's for. */
export interface MarkerTarget {
  pos: THREE.Vector3;
  picture: string;
  /** Meters from her to it on the ground (it fades out when she's right there). */
  dist: number;
}

/** Pixels kept clear along the edges of the screen: the notebook and 📷 at the top, the buttons at the bottom. */
const EDGE = { top: 110, bottom: 140, side: 64 };

const v = new THREE.Vector3();

/**
 * "Go here next": a sticker of what she's after that floats and bobs over the place (the quest
 * marker), or, when that place is off screen, waits at the edge of the screen with a little arrow
 * pointing the way. It's drawn in the HUD over the game, so walls don't hide it. `main.ts` decides
 * where it goes (`quests/route.ts`) and when it shows.
 */
export class QuestMarker {
  private el = document.createElement("div");
  private img = document.createElement("img");
  private arrow = document.createElement("div");
  private picture = "";
  private shown = false;
  private x = 0;
  private y = 0;
  private placed = false;

  constructor(private hudRoot: HTMLElement) {
    this.el.className = "qmark";
    this.img.className = "qmark-pic";
    this.img.alt = "";
    this.arrow.className = "qmark-arrow";
    const bob = document.createElement("div");
    bob.className = "qmark-bob";
    bob.append(this.img);
    this.el.append(this.arrow, bob);
    hudRoot.append(this.el);
  }

  /** Every frame: where it is (null hides it), seen by `camera` drawn on `canvas`. */
  update(target: MarkerTarget | null, camera: THREE.Camera, canvas: HTMLCanvasElement, dt: number) {
    const show = !!target && target.dist > 1.8;
    if (show !== this.shown) {
      this.shown = show;
      this.el.classList.toggle("on", show);
      if (show) this.placed = false;
    }
    if (!target || !show) return;
    if (target.picture !== this.picture) {
      this.picture = target.picture;
      this.img.src = target.picture;
    }
    const c = canvas.getBoundingClientRect();
    const h = this.hudRoot.getBoundingClientRect();
    const W = c.width;
    const H = c.height;
    // In the camera's space: x right, y up, looking down -z.
    v.copy(target.pos).applyMatrix4(camera.matrixWorldInverse);
    const ahead = v.z < -0.1;
    v.copy(target.pos).project(camera);
    let x = ((v.x + 1) / 2) * W;
    let y = ((1 - v.y) / 2) * H;
    const inside = ahead && x > EDGE.side && x < W - EDGE.side && y > EDGE.top && y < H - EDGE.bottom;
    let angle = 0;
    if (!inside) {
      // Off screen: on the edge, toward it. Behind her, the way to turn.
      v.copy(target.pos).applyMatrix4(camera.matrixWorldInverse);
      let dx = v.x;
      let dy = -v.y;
      if (!ahead) {
        if (Math.abs(dx) < 0.3) dx = dx < 0 ? -0.3 : 0.3;
        dy = Math.max(dy, Math.abs(dx) * 0.4);
      }
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      // Out from the middle of the clear area to its edge.
      const cx = W / 2;
      const cy = (EDGE.top + H - EDGE.bottom) / 2;
      const hw = W / 2 - EDGE.side;
      const hh = (H - EDGE.top - EDGE.bottom) / 2;
      const k = Math.min(hw / Math.max(1e-4, Math.abs(dx)), hh / Math.max(1e-4, Math.abs(dy)));
      x = cx + dx * k;
      y = cy + dy * k;
      angle = Math.atan2(dy, dx);
    }
    // Ease along the edge so it doesn't jump when the camera turns.
    const ease = this.placed ? 1 - Math.exp(-14 * dt) : 1;
    this.x += (x - this.x) * ease;
    this.y += (y - this.y) * ease;
    this.placed = true;
    this.el.classList.toggle("edge", !inside);
    this.el.style.transform = `translate(${this.x + c.left - h.left}px, ${this.y + c.top - h.top}px)`;
    this.arrow.style.transform = `rotate(${angle}rad)`;
  }

  hide() {
    this.shown = false;
    this.el.classList.remove("on");
  }
}
