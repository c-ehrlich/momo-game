import { speak, type Syllable, type Voice } from "./voice";

export type Surface = "grass" | "asphalt" | "stone" | "wood" | "paddy" | "metal" | "tatami";

/** What a sound is for, each with its own volume. */
export type Bus = "music" | "effects" | "voices";

/** The mix: how loud everything is, and each kind of sound within it. The dev panel's Sound tab changes it. */
export const MIX: Record<Bus | "master", number> = { master: 0.7, music: 1, effects: 1, voices: 1 };
const BUSES = ["music", "effects", "voices"] as const;

type ToneOpts = {
  bus?: Bus;
  type?: OscillatorType;
  vol?: number;
  slideTo?: number;
  attack?: number;
  delay?: number;
};

type NoiseOpts = {
  bus?: Bus;
  vol?: number;
  freq?: number;
  q?: number;
  filter?: BiquadFilterType;
  delay?: number;
  slideTo?: number;
  /** Loop the noise buffer, for sounds longer than a second. */
  loop?: boolean;
  attack?: number;
};

/**
 * Every sound is synthesized, so there are no audio files to load yet.
 * iOS only allows audio after a user gesture, so call unlock() from a tap handler.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  private noiseBuf!: AudioBuffer;

  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      const bus = () => {
        const g = ctx.createGain();
        g.connect(this.master);
        return g;
      };
      this.buses = { music: bus(), effects: bus(), voices: bus() };
      this.master.gain.value = MIX.master;
      for (const b of BUSES) this.buses[b].gain.value = MIX[b];
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  /** `MIX` changed: use it. */
  mix() {
    const ctx = this.ctx;
    if (!ctx) return;
    this.master.gain.setTargetAtTime(MIX.master, ctx.currentTime, 0.015);
    for (const b of BUSES) this.buses[b].gain.setTargetAtTime(MIX[b], ctx.currentTime, 0.015);
  }

  /** Seconds on the audio clock (0 before the first tap). */
  get now() {
    return this.ctx?.currentTime ?? 0;
  }

  /** One synthesized note. Public so world modules can make one-off sounds. */
  tone(freq: number, dur: number, o: ToneOpts = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    const v = o.vol ?? 0.2;
    if (v <= 0) return;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.buses[o.bus ?? "effects"]);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  /** Filtered noise burst. Public so world modules can make one-off sounds. */
  noise(dur: number, o: NoiseOpts = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.filter ?? "bandpass";
    f.frequency.setValueAtTime(o.freq ?? 1000, t);
    if (o.slideTo) f.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    f.Q.value = o.q ?? 1;
    const g = ctx.createGain();
    if (o.attack) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol ?? 0.2, t + o.attack);
    } else g.gain.setValueAtTime(o.vol ?? 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.loop = o.loop ?? false;
    src
      .connect(f)
      .connect(g)
      .connect(this.buses[o.bus ?? "effects"]);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  /** One syllable of the made-up language people talk in (`voice.ts`). */
  speak(s: Syllable, v: Voice, bend = 0, vol = 1) {
    if (this.ctx) speak(this.ctx, this.buses.voices, this.noiseBuf, this.ctx.currentTime, s, v, bend, vol);
  }

  step(alt: boolean, surface: Surface = "grass") {
    switch (surface) {
      case "asphalt":
        this.noise(0.05, { vol: 0.1, freq: alt ? 2600 : 2200, q: 2 });
        break;
      case "stone":
        this.noise(0.04, { vol: 0.09, freq: alt ? 3200 : 2800, q: 3 });
        this.tone(alt ? 900 : 820, 0.04, { vol: 0.02 });
        break;
      case "wood":
        this.tone(alt ? 260 : 230, 0.07, { vol: 0.08, type: "triangle" });
        break;
      case "paddy":
        this.splash(0.5);
        break;
      case "tatami":
        // Soft socks on rush mats: a quiet brush.
        this.noise(0.07, { vol: 0.05, freq: alt ? 1600 : 1400, q: 0.6, filter: "lowpass" });
        break;
      case "metal":
        this.tone(alt ? 520 : 470, 0.06, { vol: 0.04, type: "triangle" });
        this.noise(0.04, { vol: 0.05, freq: 3600, q: 4 });
        break;
      default:
        this.noise(0.08, { vol: 0.08, freq: alt ? 1100 : 900, q: 0.8, filter: "lowpass" });
    }
  }
  splash(strength = 1) {
    this.noise(0.18, { vol: 0.12 * strength, freq: 1400, q: 0.7, slideTo: 600 });
    this.tone(500 + Math.random() * 300, 0.08, { vol: 0.03 * strength, slideTo: 1200 });
  }
  /** Level crossing bell: カンカン. */
  crossingBell(alt: boolean, vol: number) {
    const f = alt ? 760 : 680;
    this.tone(f, 0.3, { type: "square", vol: 0.05 * vol, attack: 0.002 });
    this.tone(f * 2.01, 0.2, { vol: 0.03 * vol, attack: 0.002 });
  }
  /** Wheels over rail joints: ガタンゴトン. */
  trainThump(vol: number) {
    for (const [i, d] of [0, 0.13, 0.62, 0.75].entries()) {
      this.noise(0.09, { vol: 0.16 * vol, freq: i < 2 ? 260 : 200, filter: "lowpass", delay: d });
    }
  }
  /** Station arrival chime. */
  chime() {
    this.tone(1046, 0.5, { vol: 0.1, type: "triangle" });
    this.tone(784, 0.8, { vol: 0.1, type: "triangle", delay: 0.4 });
  }
  /** A sleepy yawn: up, then a long slide down. */
  yawn() {
    this.tone(300, 0.35, { vol: 0.05, slideTo: 440, attack: 0.15 });
    this.tone(440, 0.7, { vol: 0.05, slideTo: 250, attack: 0.05, delay: 0.33 });
    this.tone(880, 0.6, { vol: 0.012, slideTo: 500, attack: 0.1, delay: 0.35 });
  }
  /** Good morning: three notes up. */
  morning() {
    for (const [i, f] of [523, 659, 784].entries())
      this.tone(f, 0.22, { vol: 0.07, type: "triangle", delay: i * 0.14 });
  }
  sit() {
    this.tone(330, 0.08, { vol: 0.08, slideTo: 260, type: "triangle" });
  }
  jump() {
    this.tone(380, 0.14, { type: "triangle", vol: 0.12, slideTo: 760 });
  }
  land(strength: number) {
    this.noise(0.1, { vol: 0.08 + 0.18 * strength, freq: 420, filter: "lowpass" });
  }
  pickup() {
    [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.22, { type: "triangle", vol: 0.13, delay: i * 0.07 }));
  }
  meow() {
    const p = 0.9 + Math.random() * 0.25;
    this.tone(620 * p, 0.09, { type: "triangle", vol: 0.08, slideTo: 980 * p });
    this.tone(980 * p, 0.32, { type: "triangle", vol: 0.08, slideTo: 520 * p, delay: 0.08 });
  }
  purr() {
    const ctx = this.ctx;
    if (!ctx) return;
    for (let i = 0; i < 10; i++) this.noise(0.09, { vol: 0.1, freq: 160, filter: "lowpass", delay: i * 0.12 });
  }
  flap() {
    for (let i = 0; i < 6; i++)
      this.noise(0.05, { vol: 0.07, freq: 700 + Math.random() * 400, q: 0.8, delay: i * 0.055 });
  }
  coo() {
    this.tone(330, 0.18, { vol: 0.05, slideTo: 290 });
    this.tone(300, 0.28, { vol: 0.05, slideTo: 250, delay: 0.2 });
  }
  /** A crow, far off and friendly: "kaa, kaa". */
  caw() {
    for (const d of [0, 0.32]) {
      this.tone(520, 0.2, { type: "sawtooth", vol: 0.025, slideTo: 380, delay: d });
      this.noise(0.16, { vol: 0.02, freq: 900, q: 2, delay: d });
    }
  }
  bell() {
    [1320, 1980, 2970, 3960].forEach((f, i) => this.tone(f, 1.6 - i * 0.3, { vol: 0.08 / (i + 1), attack: 0.002 }));
    this.tone(1340, 1.2, { vol: 0.03, delay: 0.25 });
  }
  /** The rubber stamp hitting the passport: KA-CHUNK! */
  stamp() {
    this.noise(0.04, { vol: 0.3, freq: 2600, q: 1.2 });
    this.noise(0.3, { vol: 0.45, freq: 320, filter: "lowpass" });
    this.tone(150, 0.32, { vol: 0.28, slideTo: 45 });
    this.tone(90, 0.18, { vol: 0.15, type: "triangle", slideTo: 50, delay: 0.02 });
  }

  // --- The passport ---

  /** A page turning: a papery swish. */
  pageFlip() {
    this.noise(0.32, { vol: 0.14, freq: 2400, slideTo: 700, q: 0.6, attack: 0.06 });
    this.noise(0.08, { vol: 0.08, freq: 500, filter: "lowpass", delay: 0.26 });
  }
  /** The cover swinging open. */
  bookOpen() {
    this.noise(0.4, { vol: 0.12, freq: 900, slideTo: 300, q: 0.5, attack: 0.08 });
    this.tone(523, 0.18, { type: "triangle", vol: 0.07, slideTo: 784 });
    this.noise(0.1, { vol: 0.12, freq: 260, filter: "lowpass", delay: 0.42 });
  }
  /** The stamp winding up before it comes down: wheee… */
  windup() {
    this.tone(260, 0.45, { type: "triangle", vol: 0.08, slideTo: 900, attack: 0.05 });
    this.tone(390, 0.45, { vol: 0.04, slideTo: 1350, attack: 0.05 });
  }
  /** One sparkly note; `step` climbs a pentatonic scale, so a row of them plays a little tune. */
  twinkle(step = 0) {
    const scale = [0, 2, 4, 7, 9];
    const semis = scale[step % 5] + 12 * Math.floor(step / 5);
    const f = 880 * Math.pow(2, semis / 12);
    this.tone(f, 0.35, { type: "triangle", vol: 0.08, attack: 0.003 });
    this.tone(f * 2, 0.25, { vol: 0.025, attack: 0.003, delay: 0.03 });
  }
  /** Ta-da! After a new stamp. */
  fanfare() {
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, { type: "square", vol: 0.04, delay: i * 0.1 }));
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", vol: 0.08, delay: i * 0.1 }));
    for (const f of [1046, 1318, 1568]) {
      this.tone(f, 0.9, { type: "triangle", vol: 0.07, delay: 0.32 });
      this.tone(f * 1.003, 0.9, { type: "square", vol: 0.015, delay: 0.32 });
    }
    [2093, 2637, 3136, 4186].forEach((f, i) => this.tone(f, 0.25, { vol: 0.025, delay: 0.42 + i * 0.07 }));
  }
  clunk() {
    this.noise(0.14, { vol: 0.25, freq: 700, filter: "lowpass" });
    this.tone(180, 0.14, { vol: 0.15, slideTo: 90, type: "square" });
  }
  boing() {
    this.tone(200, 0.18, { vol: 0.12, slideTo: 420 });
  }
  pop() {
    this.tone(900, 0.07, { vol: 0.1, slideTo: 1400 });
  }

  // --- Signature sounds of the other islands ---

  /** One putt of a small two-stroke engine (tuk-tuk, canal boat). Call every ~0.1 s while it runs. */
  engine(vol: number, pitch = 1) {
    if (vol <= 0.01) return;
    this.tone(78 * pitch, 0.07, { type: "square", vol: 0.035 * vol, slideTo: 60 * pitch });
    this.noise(0.06, { vol: 0.08 * vol, freq: 260 * pitch, filter: "lowpass" });
  }
  /** Tuk-tuk horn: pip pip! */
  horn() {
    for (const d of [0, 0.16]) this.tone(560, 0.11, { type: "square", vol: 0.05, delay: d });
  }
  /** Convenience store door chime: ding-dong! */
  dingDong() {
    this.tone(659, 0.9, { type: "triangle", vol: 0.12 });
    this.tone(1318, 0.5, { vol: 0.03 });
    this.tone(523, 1.2, { type: "triangle", vol: 0.12, delay: 0.42 });
    this.tone(1046, 0.6, { vol: 0.03, delay: 0.42 });
  }
  /** Tram bell: ding-ding! */
  tramBell(vol = 1) {
    for (const d of [0, 0.22]) {
      [1480, 2220, 3700].forEach((f, i) =>
        this.tone(f, 0.7 - i * 0.15, { vol: (0.07 * vol) / (i + 1), attack: 0.002, delay: d }),
      );
    }
  }
  /** Split-flap departure board: a burst of clacks. */
  clack(vol = 1) {
    for (let i = 0; i < 9; i++) {
      this.noise(0.025, {
        vol: 0.12 * vol,
        freq: 2400 + Math.random() * 1600,
        q: 3,
        delay: i * 0.045 + Math.random() * 0.01,
      });
      this.tone(900 + Math.random() * 300, 0.02, { vol: 0.02 * vol, delay: i * 0.045 });
    }
  }
  /** Gecko call: tuk-kae, tuk-kae. */
  gecko(vol = 1) {
    for (let i = 0; i < 3; i++) {
      const d = i * 0.42;
      this.tone(1300, 0.06, { type: "square", vol: 0.025 * vol, slideTo: 900, delay: d });
      this.tone(820, 0.12, { type: "triangle", vol: 0.05 * vol, slideTo: 560, delay: d + 0.11 });
    }
  }
  /** Small dog: wan! */
  bark() {
    const p = 0.9 + Math.random() * 0.2;
    this.tone(760 * p, 0.12, { type: "triangle", vol: 0.1, slideTo: 480 * p });
    this.noise(0.08, { vol: 0.05, freq: 1200 * p, q: 1.5 });
  }
  /** Swan honk. */
  honk() {
    this.tone(420, 0.22, { type: "sawtooth", vol: 0.03, slideTo: 360 });
    this.tone(840, 0.18, { vol: 0.02, slideTo: 700 });
  }
  /** Lizard tongue flick: blep. */
  blep() {
    this.tone(260, 0.08, { vol: 0.1, slideTo: 900 });
  }
  /** Jet engine spooling up and roaring away, `dur` seconds long. */
  jet(vol: number, dur = 5) {
    if (vol <= 0.01) return;
    this.noise(dur, { vol: 0.16 * vol, freq: 240, slideTo: 900, filter: "lowpass", loop: true, attack: 1.2 });
    this.tone(180, dur, { type: "sawtooth", vol: 0.012 * vol, slideTo: 420, attack: 1 });
  }
  /** Airport announcement chime. */
  paChime() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.7, { type: "triangle", vol: 0.08, delay: i * 0.22 }));
  }
  /** Travel whoosh. */
  whoosh() {
    this.noise(0.7, { vol: 0.2, freq: 400, slideTo: 2600, q: 0.8, attack: 0.25 });
  }
  /** Something tasty. */
  yum() {
    [660, 880, 990].forEach((f, i) =>
      this.tone(f, 0.12, { type: "triangle", vol: 0.08, delay: i * 0.09, slideTo: f * 1.2 }),
    );
  }

  // --- The festival ---

  /** The big drum: `don` a full hit, `ko` a light one, `ka` on its wooden rim. */
  taiko(hit: "don" | "ko" | "ka", vol = 1, bus: Bus = "effects") {
    if (vol <= 0) return;
    if (hit === "ka") return this.noise(0.035, { vol: 0.055 * vol, freq: 1900, q: 4, bus });
    if (hit === "ko") return this.tone(120, 0.2, { vol: 0.075 * vol, slideTo: 72, attack: 0.004, bus });
    this.tone(105, 0.34, { vol: 0.16 * vol, slideTo: 58, attack: 0.004, bus });
    this.noise(0.07, { vol: 0.05 * vol, freq: 420, filter: "lowpass", bus });
  }
  /** A firework going up, `dur` seconds long. */
  rocket(vol = 1, dur = 1.35) {
    this.tone(420, dur, { vol: 0.018 * vol, slideTo: 1250, attack: 0.25 });
  }
  /** A firework bursting far away: soft and round like a big drum, never a bang. `crackle`: gold rain after it. */
  firework(vol = 1, crackle = false) {
    this.noise(0.7, { vol: 0.17 * vol, freq: 190, slideTo: 70, filter: "lowpass", attack: 0.012 });
    this.tone(92, 0.5, { vol: 0.16 * vol, slideTo: 42, attack: 0.01 });
    this.noise(0.5, { vol: 0.02 * vol, freq: 2600, slideTo: 1200, q: 0.5, delay: 0.1, attack: 0.05 });
    if (!crackle) return;
    for (let i = 0; i < 16; i++)
      this.noise(0.025, { vol: 0.028 * vol * Math.random(), freq: 3800, q: 3, delay: 0.5 + Math.random() * 0.9 });
  }

  // --- The camera (photo mode) ---

  /** Pulling the camera out: a little rising zip and a soft beep (it turns on). */
  cameraUp() {
    this.noise(0.18, { vol: 0.07, freq: 900, slideTo: 2200, q: 1.2 });
    this.tone(1320, 0.08, { type: "triangle", vol: 0.07, delay: 0.2 });
    this.tone(1760, 0.1, { type: "triangle", vol: 0.06, delay: 0.29 });
  }
  /** Putting it away. */
  cameraDown() {
    this.tone(1320, 0.07, { type: "triangle", vol: 0.06 });
    this.tone(880, 0.1, { type: "triangle", vol: 0.06, delay: 0.08 });
    this.noise(0.16, { vol: 0.06, freq: 2000, slideTo: 800, q: 1.2, delay: 0.1 });
  }
  /** Shutter: click-clack, then the little motor winding the film on. */
  shutter() {
    this.noise(0.03, { vol: 0.35, freq: 3800, q: 1.4, filter: "bandpass" });
    this.tone(2400, 0.02, { type: "square", vol: 0.04 });
    this.noise(0.04, { vol: 0.28, freq: 2600, q: 1.2, delay: 0.085 });
    this.tone(160, 0.05, { type: "triangle", vol: 0.1, delay: 0.085, slideTo: 90 });
    this.noise(0.4, { vol: 0.05, freq: 1400, slideTo: 1900, q: 6, delay: 0.17, attack: 0.03 });
  }
  /** Flipping between looking out and a selfie. */
  flip() {
    this.noise(0.22, { vol: 0.1, freq: 600, slideTo: 2400, q: 0.9 });
    this.tone(700, 0.12, { vol: 0.06, slideTo: 1100, delay: 0.1 });
  }
}
