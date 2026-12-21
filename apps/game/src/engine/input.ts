import * as THREE from "three";

const JOY_RADIUS = 60;
const DEAD_ZONE = 0.12;

/**
 * Touch: floating joystick on the left part of the screen, drag anywhere else to turn the camera.
 * Desktop: WASD / arrows to move (Shift to walk), Space to jump, E / Enter to act, drag to look.
 */
/** Don't steal keys while someone types into a text field (the dev panel has some). */
function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return (
    !!el && (el.isContentEditable || el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")
  );
}

export class Input {
  /** x = right, y = forward. Length 0..1. */
  readonly move = new THREE.Vector2();
  /** Pixels dragged since the last frame. */
  readonly look = new THREE.Vector2();
  jumpHeld = false;
  enabled = false;
  /** Fired on a quick tap on the 3D canvas (used to nudge an onboarding button if she taps the world). */
  onSurfaceTap: (() => void) | null = null;

  private jumpQueued = false;
  private actionQueued = false;
  private keys = new Set<string>();
  private joyId: number | null = null;
  private joyOrigin = new THREE.Vector2();
  private joyVec = new THREE.Vector2();
  private lookId: number | null = null;
  private lookLast = new THREE.Vector2();
  private tapId: number | null = null;
  private tapStart = new THREE.Vector2();
  private tapMoved = false;
  private moveHint = false;
  private moveHintShown = false;
  private moveHintTimer = 0;

  private joyWrap: HTMLElement;
  private joyBase: HTMLElement;
  private joyKnob: HTMLElement;
  private joyHand: HTMLElement;

  constructor(surface: HTMLElement, hudRoot: HTMLElement) {
    this.joyWrap = document.createElement("div");
    this.joyWrap.className = "joy-idle";
    this.joyBase = document.createElement("div");
    this.joyBase.className = "joy-base";
    this.joyKnob = document.createElement("div");
    this.joyKnob.className = "joy-knob";
    this.joyHand = document.createElement("div");
    this.joyHand.className = "joy-hand";
    this.joyHand.textContent = "👆";
    this.joyWrap.append(this.joyBase, this.joyKnob, this.joyHand);
    hudRoot.append(this.joyWrap);
    this.resetJoystickVisual();
    window.addEventListener("resize", () => this.resetJoystickVisual());

    surface.addEventListener("pointerdown", this.onDown);
    surface.addEventListener("pointermove", this.onMove);
    surface.addEventListener("pointerup", this.onUp);
    surface.addEventListener("pointercancel", this.onUp);
    window.addEventListener("keydown", (e) => {
      if (e.repeat || isTyping(e.target)) return;
      this.keys.add(e.code);
      if (e.code === "Space") this.pressJump(true);
      if (e.code === "KeyE" || e.code === "Enter") this.pressAction();
    });
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.pressJump(false);
    });
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.jumpHeld = false;
    });
    // iOS: stop pinch-zoom and double-tap zoom.
    document.addEventListener("gesturestart", (e) => e.preventDefault());
    document.addEventListener("dblclick", (e) => e.preventDefault());
  }

  /**
   * Gentle idle hint on the touch joystick right after the bedroom intro: after a few seconds of
   * standing still, the resting knob slides softly to show "touch and drag" until she walks.
   */
  setMoveHint(on: boolean) {
    if (this.moveHint === on) return;
    this.moveHint = on;
    this.moveHintShown = false;
    clearTimeout(this.moveHintTimer);
    this.joyWrap.classList.remove("joy-hint", "joy-nudge");
    if (on) {
      this.moveHintTimer = window.setTimeout(() => {
        if (this.moveHint && this.joyId === null) {
          this.moveHintShown = true;
          this.joyWrap.classList.add("joy-hint");
        }
      }, 3200);
    }
  }

  /** Pulse the resting joystick if she taps the floor instead of sliding it while learning to move. */
  nudgeJoystick() {
    if (!this.moveHint || this.joyId !== null) return;
    this.moveHintShown = true;
    this.joyWrap.classList.add("joy-hint");
    this.joyWrap.classList.remove("joy-nudge");
    void this.joyWrap.offsetWidth;
    this.joyWrap.classList.add("joy-nudge");
  }

  /** Drop any walking, looking or button press carried into or out of an activity. */
  reset() {
    this.keys.clear();
    this.move.set(0, 0);
    this.look.set(0, 0);
    this.lookId = null;
    this.joyId = null;
    this.tapId = null;
    this.joyVec.set(0, 0);
    this.jumpHeld = this.jumpQueued = this.actionQueued = false;
    this.resetJoystickVisual();
  }

  pressJump(down: boolean) {
    if (down && !this.jumpHeld) this.jumpQueued = true;
    this.jumpHeld = down;
  }

  pressAction() {
    this.actionQueued = true;
  }

  /** Call once per frame. Returns one-shot presses and clears them. */
  consume() {
    const out = { jump: this.enabled && this.jumpQueued, action: this.enabled && this.actionQueued };
    this.jumpQueued = false;
    this.actionQueued = false;
    this.updateMove();
    return out;
  }

  endFrame() {
    this.look.set(0, 0);
  }

  private updateMove() {
    const k = this.keys;
    let x = 0;
    let y = 0;
    if (k.has("KeyW") || k.has("ArrowUp")) y += 1;
    if (k.has("KeyS") || k.has("ArrowDown")) y -= 1;
    if (k.has("KeyD") || k.has("ArrowRight")) x += 1;
    if (k.has("KeyA") || k.has("ArrowLeft")) x -= 1;
    if (x !== 0 || y !== 0) {
      this.move
        .set(x, y)
        .normalize()
        .multiplyScalar(k.has("ShiftLeft") || k.has("ShiftRight") ? 0.45 : 1);
    } else if (this.joyId !== null) {
      const len = this.joyVec.length();
      const m = THREE.MathUtils.clamp((len - DEAD_ZONE) / (1 - DEAD_ZONE), 0, 1);
      if (m <= 0) this.move.set(0, 0);
      else this.move.copy(this.joyVec).multiplyScalar(m / len);
    } else {
      this.move.set(0, 0);
    }
    if (!this.enabled) this.move.set(0, 0);
  }

  private onDown = (e: PointerEvent) => {
    const touchLike = e.pointerType !== "mouse";
    if (this.tapId === null) {
      this.tapId = e.pointerId;
      this.tapStart.set(e.clientX, e.clientY);
      this.tapMoved = false;
    }
    if (touchLike && this.joyId === null && e.clientX < window.innerWidth * 0.45) {
      this.joyId = e.pointerId;
      this.joyOrigin.set(e.clientX, e.clientY);
      this.joyVec.set(0, 0);
      this.joyWrap.className = "";
      this.placeJoystick(e.clientX, e.clientY, e.clientX, e.clientY);
    } else if (this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast.set(e.clientX, e.clientY);
    } else return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  private onMove = (e: PointerEvent) => {
    if (e.pointerId === this.tapId && !this.tapMoved) {
      if (Math.hypot(e.clientX - this.tapStart.x, e.clientY - this.tapStart.y) > 12) this.tapMoved = true;
    }
    if (e.pointerId === this.joyId) {
      const dx = e.clientX - this.joyOrigin.x;
      const dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy);
      // Let the base trail behind the thumb so it never "runs out" of stick.
      if (len > JOY_RADIUS) {
        const s = (len - JOY_RADIUS) / len;
        this.joyOrigin.x += dx * s;
        this.joyOrigin.y += dy * s;
      }
      const cx = e.clientX - this.joyOrigin.x;
      const cy = e.clientY - this.joyOrigin.y;
      this.joyVec.set(cx / JOY_RADIUS, -cy / JOY_RADIUS);
      this.placeJoystick(this.joyOrigin.x, this.joyOrigin.y, e.clientX, e.clientY);
    } else if (e.pointerId === this.lookId) {
      this.look.x += e.clientX - this.lookLast.x;
      this.look.y += e.clientY - this.lookLast.y;
      this.lookLast.set(e.clientX, e.clientY);
    }
  };

  private onUp = (e: PointerEvent) => {
    if (e.pointerId === this.tapId) {
      const wasTap = !this.tapMoved;
      this.tapId = null;
      if (wasTap) {
        this.nudgeJoystick();
        this.onSurfaceTap?.();
      }
    }
    if (e.pointerId === this.joyId) {
      this.joyId = null;
      this.joyVec.set(0, 0);
      this.resetJoystickVisual();
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  };

  private placeJoystick(bx: number, by: number, kx: number, ky: number) {
    this.joyBase.style.left = `${bx}px`;
    this.joyBase.style.top = `${by}px`;
    this.joyKnob.style.left = `${kx}px`;
    this.joyKnob.style.top = `${ky}px`;
    this.joyHand.style.left = `${kx}px`;
    this.joyHand.style.top = `${ky}px`;
  }

  private resetJoystickVisual() {
    if (this.joyId !== null) return;
    this.joyWrap.className = this.moveHint && this.moveHintShown ? "joy-idle joy-hint" : "joy-idle";
    // The resting spot comes from the stylesheet, which moves it in on phones.
    const css = getComputedStyle(document.documentElement);
    const x = parseFloat(css.getPropertyValue("--joy-rest-x")) || 130;
    const y = window.innerHeight - (parseFloat(css.getPropertyValue("--joy-rest-y")) || 130);
    this.placeJoystick(x, y, x, y);
    // Hide the resting joystick on devices without touch.
    this.joyWrap.style.display = matchMedia("(pointer: coarse)").matches ? "" : "none";
  }
}
