import * as THREE from "three";
import { damp } from "../../../engine/kit";
import type { GameCtx } from "../../context";
import { TRAM_LENGTH, fiaker as kitFiaker, kinematicBody, tram as kitTram } from "../../kits/vienna";
import {
  CURB,
  CURVE,
  FIAKER_IN,
  FIAKER_OUT,
  R_IN,
  R_OUT,
  SLAB,
  STOP,
  STOP_E,
  TRACK_IN,
  TRACK_OUT,
  type PathSpec,
} from "./plan";
import { subjectOn } from "../../snaps";
import { Boarding } from "../../boarding";
import type { AirportId } from "../index";

/**
 * The level's movers: the tram on its two tracks round the corner and the Fiaker between its stand
 * and the haze up the tram street. Both run on `Path`s from the plan, stop for her (and for each
 * other) on the way ahead, and are kinematic bodies built from the kit's colliders.
 */

/** A polyline sampled every `STEP` meters, for movers: position and heading by distance. */
const STEP = 0.5;
class Path {
  readonly pts: THREE.Vector2[] = [];
  constructor({ corners, arcs }: PathSpec) {
    const raw: THREE.Vector2[] = [];
    corners.forEach(([x, z], i) => {
      raw.push(new THREE.Vector2(x, z));
      for (const a of arcs.filter((q) => q.at === i)) {
        const n = Math.ceil((Math.abs(a.a1 - a.a0) * a.r) / 0.25);
        for (let k = 0; k <= n; k++) {
          const t = a.a0 + ((a.a1 - a.a0) * k) / n;
          raw.push(new THREE.Vector2(a.cx + Math.cos(t) * a.r, a.cz + Math.sin(t) * a.r));
        }
      }
    });
    // Resample evenly.
    this.pts.push(raw[0].clone());
    let carry = 0;
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1];
      const b = raw[i];
      const seg = a.distanceTo(b);
      let d = STEP - carry;
      while (d <= seg) {
        this.pts.push(a.clone().lerp(b, d / seg));
        d += STEP;
      }
      carry = seg - (d - STEP);
    }
  }
  get length() {
    return (this.pts.length - 1) * STEP;
  }
  at(s: number, out: THREE.Vector2) {
    const f = THREE.MathUtils.clamp(s / STEP, 0, this.pts.length - 1.001);
    const i = Math.floor(f);
    return out.copy(this.pts[i]).lerp(this.pts[i + 1], f - i);
  }
  /** Heading (three.js rotation.y, local +z forward) from a chord `span` long centered on `s`. */
  heading(s: number, span: number) {
    const a = this.at(s - span / 2, tmpA);
    const b = this.at(s + span / 2, tmpB);
    return Math.atan2(b.x - a.x, b.y - a.y);
  }
  /** Whether `p` is within `half` of the path anywhere between `s0` and `s1`. */
  near(p: THREE.Vector3, s0: number, s1: number, half: number) {
    const i0 = Math.max(0, Math.floor(s0 / STEP));
    const i1 = Math.min(this.pts.length - 1, Math.ceil(s1 / STEP));
    for (let i = i0; i <= i1; i++) {
      const q = this.pts[i];
      if ((q.x - p.x) ** 2 + (q.y - p.z) ** 2 < half * half) return true;
    }
    return false;
  }
}
const tmpA = new THREE.Vector2();
const tmpB = new THREE.Vector2();
const tmpP = new THREE.Vector2();

/** Where the movers are this frame, so they wait for each other (ground points, empty when hidden). */
export interface Traffic {
  tram: THREE.Vector3[];
  tramSouth: boolean;
  fiaker: THREE.Vector3[];
}

/**
 * The tram (#19): one red-and-cream car, alternating between the two tracks every 25 s or so.
 * Southbound it stops at the Prater stop, rounds the corner on the block-side track and stops at the
 * stop; northbound it rounds it on the outer track. It stops for her (and the Fiaker) on the track
 * ahead of it. Getting on at the stop takes her to `airport`: it waits while she stands at a door;
 * while she waits at the stop the next one comes southbound without stopping at the Prater; and
 * when she arrives by train it's still standing at the stop.
 */
export function tram(ctx: GameCtx, traffic: Traffic, airport: AirportId, label?: THREE.Object3D) {
  const LEN = TRAM_LENGTH;
  const W = 2.4;
  const group = kitTram("1");
  group.userData.dynamic = true;
  group.name = "tram";
  ctx.scene.add(group);
  for (const s of [-1, 1])
    subjectOn(ctx, "tram", group, Math.max(1.8, LEN / 4), new THREE.Vector3(0, 1.8, (s * LEN) / 4));
  if (label) {
    label.position.set(0, 5, 0);
    group.add(label);
  }
  const body = kinematicBody(ctx.physics, group);
  const south = new Path({
    corners: [
      [TRACK_IN, SLAB.z0 - 12],
      [TRACK_IN, CURVE.z],
      [CURVE.x, TRACK_IN],
      [SLAB.x0 - 14, TRACK_IN],
    ],
    arcs: [{ at: 1, cx: CURVE.x, cz: CURVE.z, r: R_IN, a0: 0, a1: Math.PI / 2 }],
  });
  const north = new Path({
    corners: [
      [SLAB.x0 - 14, TRACK_OUT],
      [CURVE.x, TRACK_OUT],
      [TRACK_OUT, CURVE.z],
      [TRACK_OUT, SLAB.z0 - 12],
    ],
    arcs: [{ at: 1, cx: CURVE.x, cz: CURVE.z, r: R_OUT, a0: Math.PI / 2, a1: 0 }],
  });
  // Where the southbound car stops, in order: its middle at the Prater stop, then at the stop's sign.
  const first = (f: (q: THREE.Vector2) => boolean) => {
    for (let s = 0; s < south.length; s += STEP) if (f(south.at(s, tmpP))) return s;
    return south.length;
  };
  const stops = [
    first((q) => q.y >= (STOP_E.z0 + STOP_E.z1) / 2),
    first((q) => q.y >= TRACK_IN - 0.01 && q.x <= (STOP.x0 + STOP.x1) / 2),
  ];
  const VMAX = 7;
  let path = south;
  let s = 30;
  let v = VMAX;
  let dwell = 0;
  let next = 0;
  let gap = 0;
  if (ctx.arriving) {
    // She just got off: it's standing at the stop.
    s = stops[1];
    next = stops.length;
    v = 0;
    dwell = 5;
  }
  const atStop = () => path === south && next === stops.length && dwell > 0;
  // Two doors on the stop side; it stops with its middle at the middle of the stop, heading west.
  const mid = (STOP.x0 + STOP.x1) / 2;
  const ride = new Boarding(ctx, {
    trip: { to: airport, by: "train" },
    doors: () => [-3, 3].map((dx) => new THREE.Vector3(mid + dx, 0, TRACK_IN - W / 2 - 0.65)),
    inward: 0,
    open: () => atStop() && v < 0.05,
    platform: { x0: STOP.x0, x1: STOP.x1, z0: STOP.z0, z1: TRACK_IN - W / 2 },
    onBoard: () => (dwell = Math.min(dwell, 1.2)),
    icon: "🚋",
  });
  const ends = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  ctx.updaters.push((dt) => {
    if (gap > 0) {
      gap -= dt;
      // She's waiting at the stop: the next one comes southbound, past the stop.
      if (ride.waiting() && path === south) path = north;
      group.visible = false;
      traffic.tram = [];
      if (gap <= 0) {
        path = path === south ? north : south;
        s = 0;
        v = VMAX;
        next = 0;
      }
      return;
    }
    let want = VMAX;
    // Stop for her, or the Fiaker, on the track just ahead.
    const blocked = (q: THREE.Vector3) => q.y < 1.2 && path.near(q, s + LEN / 2, s + LEN / 2 + 4.5, W / 2 + 0.7);
    if (ctx.company.some(blocked) || traffic.fiaker.some(blocked)) want = 0;
    if (path === south && next < stops.length) {
      const toStop = stops[next] - s;
      if (toStop <= 0) {
        // (No dwell at the Prater stop while she waits at hers.)
        dwell = next === 0 && ride.waiting() ? 0 : 6;
        next++;
      } else if (toStop < 16) want = Math.min(want, 0.6 + toStop * 0.45);
    }
    if (atStop() && ride.holding()) dwell = Math.max(dwell, 2);
    if (dwell > 0) {
      dwell -= dt;
      want = 0;
    }
    // Slower round the corner.
    const h0 = path.heading(s - 3, 2);
    const h1 = path.heading(s + 6, 2);
    if (Math.abs(Math.sin(h1 - h0)) > 0.2) want = Math.min(want, 3.5);
    v = damp(v, want, want < v ? 5 : 1.2, dt);
    s += v * dt;
    if (s > path.length) {
      gap = 4;
      return;
    }
    group.visible = true;
    const at = path.at(s, tmpP);
    const ry = path.heading(s, LEN * 0.6);
    group.position.set(at.x, 0.01, at.y);
    group.rotation.y = ry;
    body.sync();
    ends.forEach((e, i) => {
      const q = path.at(s + (i - 1) * (LEN / 2), tmpA);
      e.set(q.x, 0, q.y);
    });
    traffic.tram = ends;
    traffic.tramSouth = path === south;
  });
}

/**
 * The Fiaker (#23): two horses and a carriage waiting at their stand in the precinct. Now and then it
 * drives out past the porch and north up the tram street into the haze, and some time later comes
 * back the same way and turns round onto its stand. It stops for her, and for the tram, ahead of it,
 * and leaves (or comes back) while the tram is on the other track.
 */
export function fiaker(ctx: GameCtx, traffic: Traffic, label?: THREE.Object3D) {
  const out = new Path(FIAKER_OUT);
  const back = new Path(FIAKER_IN);
  const model = kitFiaker();
  model.userData.dynamic = true;
  model.name = "fiaker";
  ctx.scene.add(model);
  subjectOn(ctx, "horse", model, 2, new THREE.Vector3(0, 1.3, 0));
  if (label) {
    label.position.set(0, 3.4, 0);
    model.add(label);
  }
  const body = kinematicBody(ctx.physics, model);
  // The path's reference point is the middle: horses ahead of it, carriage behind.
  const HORSE = 1.7;
  const CARRIAGE = -1.4;
  const S0 = 1.5;
  const VMAX = 1.8;
  const pts = [new THREE.Vector3(), new THREE.Vector3()];
  let path = back;
  let s = back.length - 1.8;
  let v = 0;
  let wait = 10;
  let away = false;
  const place = () => {
    // The carriage follows the horses round the bends: aim along the chord between them.
    const a = path.at(s + CARRIAGE, tmpA);
    const b = path.at(s + HORSE, tmpB);
    const mid = path.at(s, tmpP);
    // On the road (the tram street) it drives a curb lower than on the paving.
    const y = mid.x > 42.3 ? 0 : CURB;
    model.position.set(mid.x, y, mid.y);
    model.rotation.y = Math.atan2(b.x - a.x, b.y - a.y);
    body.sync();
    for (const [i, off] of [
      [0, HORSE],
      [1, CARRIAGE],
    ] as const) {
      const q = path.at(s + off, tmpA);
      pts[i].set(q.x, y, q.y);
    }
  };
  place();
  traffic.fiaker = pts;
  ctx.updaters.push((dt) => {
    if (wait > 0) {
      // Leave the stand, or come back out of the haze, only while the tram is on the other track.
      // (Out goes north on the outer track, back comes south on the block-side one.)
      const clear = traffic.tram.length === 0 || traffic.tramSouth === !away;
      if (wait - dt > 0 || clear) wait -= dt;
      if (wait > 0) return;
      if (away) {
        path = back;
        s = S0;
        away = false;
        model.visible = true;
        traffic.fiaker = pts;
      } else {
        path = out;
        s = S0;
      }
      v = 0;
    }
    let want = VMAX;
    const ahead = s + HORSE + 1.1;
    const blocked = (q: THREE.Vector3) => path.near(q, ahead, ahead + 2.5, 1.4);
    if (ctx.company.some(blocked) || traffic.tram.some((q) => path.near(q, ahead, ahead + 3, 2))) want = 0;
    // Slow into the bends and onto the stand.
    if (path === back && path.length - 1.8 - s < 6) want = Math.min(want, 0.4 + (path.length - 1.8 - s) * 0.25);
    v = damp(v, want, want < v ? 6 : 0.8, dt);
    s += v * dt;
    if (path === out && s >= out.length - HORSE - 0.5) {
      // Gone into the haze up the tram street.
      away = true;
      wait = 20;
      model.visible = false;
      traffic.fiaker = [];
      model.position.set(0, -20, 0);
      body.sync();
      return;
    }
    if (path === back && s >= back.length - 1.8) {
      s = back.length - 1.8;
      wait = 25;
      v = 0;
    }
    place();
  });
}
