export type Surface = "grass" | "asphalt" | "stone" | "wood" | "paddy";

type ToneOpts = {
  type?: OscillatorType;
  vol?: number;
  slideTo?: number;
  attack?: number;
  delay?: number;
};

type NoiseOpts = {
  vol?: number;
  freq?: number;
  q?: number;
  filter?: BiquadFilterType;
  delay?: number;
  slideTo?: number;
};

/**
 * Every sound is synthesized, so there are no audio files to load yet.
 * iOS only allows audio after a user gesture, so call unlock() from a tap handler.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuf!: AudioBuffer;

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = 0.7;
      this.master.connect(ctx.destination);
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  private tone(freq: number, dur: number, o: ToneOpts = {}) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime + (o.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type ?? "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t + dur);
    const v = o.vol ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(dur: number, o: NoiseOpts = {}) {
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
    g.gain.setValueAtTime(o.vol ?? 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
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
    for (let i = 0; i < 6; i++) this.noise(0.05, { vol: 0.07, freq: 700 + Math.random() * 400, q: 0.8, delay: i * 0.055 });
  }
  coo() {
    this.tone(330, 0.18, { vol: 0.05, slideTo: 290 });
    this.tone(300, 0.28, { vol: 0.05, slideTo: 250, delay: 0.2 });
  }
  bell() {
    [1320, 1980, 2970, 3960].forEach((f, i) => this.tone(f, 1.6 - i * 0.3, { vol: 0.08 / (i + 1), attack: 0.002 }));
    this.tone(1340, 1.2, { vol: 0.03, delay: 0.25 });
  }
  stamp() {
    this.noise(0.18, { vol: 0.35, freq: 280, filter: "lowpass" });
    this.tone(140, 0.2, { vol: 0.2, slideTo: 60 });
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
}
