import "./talk.css";
import type { Sfx } from "../../engine/audio";
import { syllables, type Syllable, type Vowel } from "../../engine/voice";
import { CLIPS } from "../../game/anim/clips";
import { heroName } from "../../game/hero";
import { setMouth } from "../../game/mouth";
import type { Player } from "../../game/player";
import { SPEAKERS, speakerName } from "../../game/talk/speakers";
import { onTalksChanged } from "../../game/talk";
import type { Line, Mood, SpeakerId } from "../../game/talk/types";
import { locale } from "../../i18n";
import { FACE_OF, type Face, type Portrait, type Portraits } from "./portraits";
import { cloud, MOTIFS, type Aim } from "./shapes";

/** What the dev panel's Talk tab can change: how people sound, how fast they talk. */
export const TALK = {
  /** `babble`: the made-up language. `beeps`: one plain note per syllable. */
  voice: "babble" as "babble" | "beeps" | "off",
  speed: 1,
};

/** Seconds between letters. Kana are whole syllables, so they come slower. */
const LATIN = 0.042;
const KANA = 0.088;
/** Extra seconds after a letter, so sentences have rhythm. */
const PAUSES: Record<string, number> = { ",": 0.16, "、": 0.16, "…": 0.35 };
for (const c of ".!?。！？") PAUSES[c] = 0.26;
/** Ignore taps this soon after a line starts (a double tap would skip it unseen). */
const TAP_GUARD = 0.25;
/** Point at the bubble when she hasn't tapped for this long. */
const HINT_AFTER = 4;

/** The tail may lap over long hair, but stays this far from the mouth (in portrait widths), off the face. */
const CLEAR = 0.26;

const SIGNS: Record<Mood, string> = { calm: "", happy: "♪", wow: "!", love: "♥", ask: "?" };

const SVG = "http://www.w3.org/2000/svg";

interface Letter {
  el: HTMLElement;
  /** When it appears, in seconds from the start of the line. */
  at: number;
  sound: Syllable | null;
  /** Semitones from the speaker's note. */
  bend: number;
}

interface Running {
  /** Read again for every line, so an edited script shows at once. */
  lines: () => readonly Line[];
  index: number;
  params: Record<string, string | number>;
  cast: Partial<Record<SpeakerId, Player>>;
  done: () => void;
}

/**
 * The talk box: a speech bubble along the bottom with the speaker's portrait beside it. Letters pop
 * in one by one while the portrait (and the speaker in the world) moves its mouth to them. A tap
 * anywhere, or Space, Enter or E, finishes the line, then goes to the next one.
 */
export class TalkBox {
  /** Called when a conversation starts and ends (the controls pause meanwhile). */
  onActive: (on: boolean) => void = () => {};

  private root = el("div", "talk");
  private row = el("div", "talk-row", this.root);
  private bubble = el("div", "talk-bubble", this.row);
  private svg = document.createElementNS(SVG, "svg");
  private name = el("div", "talk-name", this.bubble);
  private icon = el("div", "talk-icon", this.bubble);
  private text = el("div", "talk-text", this.bubble);
  private next = el("div", "talk-next", this.bubble);
  private face = el("div", "talk-face", this.row);
  private canvas = el("canvas", "", this.face);
  private sign = el("div", "talk-sign", this.face);

  private run: Running | null = null;
  private who: SpeakerId | null = null;
  private letters: Letter[] = [];
  private shown = 0;
  private clock = 0;
  /** When the last letter appeared (null while still talking). */
  private readyAt: number | null = null;
  private portrait: Portrait | null = null;
  private drawn: HTMLCanvasElement | null = null;
  private vowel: Vowel | null = null;
  private mouthShut = 0;
  private blinkIn = 2;
  /** A little spring: the portrait hops on every syllable. */
  private hop = 0;
  private hopV = 0;

  constructor(
    hudRoot: HTMLElement,
    private sfx: Sfx,
    private portraits: Portraits,
  ) {
    this.root.setAttribute("aria-live", "polite");
    this.svg.setAttribute("class", "talk-shape");
    this.bubble.prepend(this.svg);
    this.next.innerHTML = `<svg viewBox="0 0 24 20"><path d="M4.500 3h15c2.200 0 3.400 2.300 2.100 4l-7.500 9.500c-1.100 1.300-3.100 1.300-4.200 0L2.400 7C1.100 5.300 2.300 3 4.500 3Z"/></svg>`;
    hudRoot.append(this.root);
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.tap();
    });
    // Capture phase: while someone talks, no key reaches the game or the camera.
    window.addEventListener(
      "keydown",
      (e) => {
        if (!this.run || e.metaKey || e.ctrlKey || e.altKey) return;
        if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]")) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.repeat) return;
        if (e.code === "Space" || e.code === "Enter" || e.code === "KeyE") this.tap();
        else if (e.code === "Escape") this.finish();
      },
      true,
    );
    new ResizeObserver(() => this.draw()).observe(this.bubble);
    onTalksChanged(() => this.refresh());
  }

  get active() {
    return this.run !== null;
  }

  /** Get the portraits of a conversation ready while nothing much is going on. */
  prepare(lines: readonly Line[]) {
    const seen = new Set<string>();
    for (const l of lines) {
      const mood = l.mood ?? "calm";
      if (seen.has(`${l.who}/${mood}`)) continue;
      seen.add(`${l.who}/${mood}`);
      this.portraits.want(l.who, mood);
    }
  }

  /** Plays a conversation, resolving after its last line. Replaces one that's still going. */
  play(
    lines: () => readonly Line[],
    o: { params?: Record<string, string | number>; cast?: Running["cast"]; from?: number } = {},
  ): Promise<void> {
    if (this.run) this.finish();
    return new Promise((done) => {
      this.run = { lines, index: o.from ?? 0, params: o.params ?? {}, cast: o.cast ?? {}, done };
      this.who = null;
      this.prepare(lines().slice(o.from ?? 0));
      this.onActive(true);
      this.show();
      this.root.classList.add("show");
    });
  }

  /** Drop the conversation without finishing it (its level is going). `play`'s promise never resolves. */
  abort() {
    if (this.run) this.close();
  }

  /** Forget the portraits: another level, with its own look, is coming. */
  clear() {
    this.portraits.clear();
  }

  /** Show the current line from its start (again, after its text or the look changed). */
  refresh() {
    if (this.run) this.show();
  }

  private finish() {
    const done = this.run?.done;
    this.close();
    done?.();
  }

  private close() {
    this.shape(null);
    this.run = null;
    this.root.classList.remove("show");
    this.onActive(false);
  }

  private tap() {
    const r = this.run;
    if (!r || this.clock < TAP_GUARD) return;
    if (this.readyAt === null) {
      // Say the rest at once.
      for (const l of this.letters) l.el.classList.add("on");
      this.shown = this.letters.length;
      this.ready();
      return;
    }
    this.sfx.pop();
    r.index++;
    if (r.index < r.lines().length) this.show();
    else this.finish();
  }

  private ready() {
    this.readyAt = this.clock;
    this.root.classList.add("ready");
  }

  private show() {
    const r = this.run!;
    const line = r.lines()[r.index];
    if (!line) return this.finish();
    this.shape(null);
    const s = SPEAKERS[line.who];
    const mood = line.mood ?? "calm";

    const { root } = this;
    root.dataset.side = line.who === "hero" ? "right" : "left";
    root.dataset.mood = mood;
    for (const [k, v] of Object.entries(s.colors)) root.style.setProperty(`--${k}`, v);
    root.classList.remove("ready", "hint");
    this.name.textContent = speakerName(line.who);
    this.icon.textContent = line.icon ?? "";
    this.sign.textContent = SIGNS[mood];

    this.portrait = this.portraits.get(line.who, mood);
    this.drawFace("rest");
    this.write(line[locale()], line.who, r.params);
    this.clock = 0;
    this.shown = 0;
    this.readyAt = null;
    this.draw();

    // Someone else speaks up: their portrait comes in from their side. The same one: a nod.
    restart(this.face, line.who === this.who ? "nod" : "enter");
    restart(this.bubble, line.who === this.who ? "nod" : "enter");
    restart(this.icon, "in");
    restart(this.sign, "in");
    this.who = line.who;
    const p = r.cast[line.who];
    p?.bounce(-1.6);
    if (line.act) p?.play(CLIPS[line.act]);
  }

  /** Lay out the whole line, letters hidden, so nothing moves while they appear. */
  private write(source: string, who: SpeakerId, params: Record<string, string | number>) {
    const all: Record<string, string | number> = { name: heroName(), ...params };
    // The stars go before the values go in, so a name with a star in it stays as it is.
    const parts = source.split("*").map((x) => x.replace(/\{(\w+)\}/g, (m, k: string) => String(all[k] ?? m)));
    const chars: { c: string; strong: boolean }[] = parts.flatMap((part, i) =>
      [...part].map((c) => ({ c, strong: i % 2 === 1 })),
    );
    const sounds = syllables(chars.map((x) => x.c));
    const plain = parts.join("");
    const asks = /[?？]\s*$/.test(plain);
    const lilt = SPEAKERS[who].voice.lilt;

    this.text.replaceChildren();
    this.text.setAttribute("aria-label", plain);
    this.letters = [];
    let at = 0.12;
    let word: HTMLElement | null = null;
    chars.forEach(({ c, strong }, i) => {
      if (c === " ") {
        word = null;
        // 、 and 。 bring their own room: only a place to break the line.
        this.text.append(/[、。！？]/.test(chars[i - 1]?.c ?? "") ? document.createElement("wbr") : " ");
        at += LATIN;
        return;
      }
      word ??= el("span", "talk-word", this.text);
      const e = el("span", strong ? "talk-letter strong" : "talk-letter", word);
      e.textContent = c;
      e.style.setProperty("--i", String(i));
      const k = i / chars.length;
      // Wander around the speaker's note, sink toward the end of a statement and rise into a question.
      const bend =
        Math.sin(i * 1.7 + c.codePointAt(0)!) * 0.5 * lilt +
        (asks ? Math.max(0, k - 0.65) * 14 : (0.4 - k) * 2.5) +
        (strong ? 2 : 0);
      this.letters.push({ el: e, at, sound: sounds[i], bend });
      // Dots in a row ("...") share one pause.
      const pause = chars[i + 1]?.c === c ? 0 : (PAUSES[c] ?? 0);
      at += (c.codePointAt(0)! < 0x2e80 ? LATIN : KANA) + pause;
    });
  }

  /** Every frame. */
  update(dt: number) {
    this.portraits.update();
    const r = this.run;
    if (!r) return;
    this.clock += dt;

    while (this.readyAt === null && this.shown < this.letters.length) {
      const l = this.letters[this.shown];
      if (l.at / TALK.speed > this.clock) break;
      l.el.classList.add("on");
      this.shown++;
      if (l.sound) this.say(l.sound, l.bend);
      if (this.shown === this.letters.length) this.ready();
    }

    if (this.readyAt !== null && this.clock - this.readyAt > HINT_AFTER) this.root.classList.add("hint");

    // The mouth closes shortly after each syllable, and she blinks now and then between them.
    if (this.vowel && this.clock > this.mouthShut) this.shape(null);
    this.blinkIn -= dt;
    if (this.blinkIn < 0) this.blinkIn = 1.8 + Math.random() * 2.5;
    this.drawFace(this.vowel ? FACE_OF[this.vowel] : this.blinkIn < 0.12 ? "blink" : "rest");

    this.hopV += (-this.hop * 320 - this.hopV * 17) * dt;
    this.hop += this.hopV * dt;
    this.canvas.style.transform = `translateY(${(-this.hop * 100).toFixed(2)}%) scale(${(1 - this.hop * 0.5).toFixed(3)}, ${(1 + this.hop * 0.5).toFixed(3)})`;
  }

  private say(s: Syllable, bend: number) {
    this.shape(s.vowel);
    this.mouthShut = this.clock + 0.09;
    this.hopV += 0.42;
    const { voice } = SPEAKERS[this.who!];
    if (TALK.voice === "babble") this.sfx.speak(s, voice, bend);
    else if (TALK.voice === "beeps")
      this.sfx.tone(voice.pitch * 2 * 2 ** (bend / 12), 0.06, { type: "triangle", vol: 0.07 });
  }

  /** The speaker's mouth, in the portrait and in the world. */
  private shape(v: Vowel | null) {
    this.vowel = v;
    const p = this.who && this.run?.cast[this.who];
    if (p) setMouth(p.avatar, v);
  }

  private drawFace(f: Face) {
    const pic = this.portrait?.pics[f];
    if (!pic || pic === this.drawn) return;
    this.drawn = pic;
    // Setting the size also clears it.
    this.canvas.width = pic.width;
    this.canvas.height = pic.height;
    this.canvas.getContext("2d")!.drawImage(pic, 0, 0);
  }

  /** Where the tail points: the portrait's mouth, seen from the bubble (mirrored when it's on the right). */
  private aimAt(): Aim {
    const { portrait, bubble, face, canvas } = this;
    if (!portrait) return { mouth: [0, 0], stop: 0 };
    // Offsets, not `getBoundingClientRect`: the hops and entrances don't move the tail.
    const flip = this.root.dataset.side === "right";
    const left = face.offsetLeft + canvas.offsetLeft - bubble.offsetLeft;
    const top = face.offsetTop + canvas.offsetTop - bubble.offsetTop;
    const x = (u: number) => {
      const at = left + u * canvas.offsetWidth;
      return flip ? bubble.offsetWidth - at : at;
    };
    const mouth = x(portrait.mouth[0]);
    // It never goes past the edge of the head, except over long hair, up to the cheek.
    const stop = Math.min(x(portrait.edge), mouth + CLEAR * canvas.offsetWidth);
    return { mouth: [mouth, top + portrait.mouth[1] * canvas.offsetHeight], stop };
  }

  /** The bubble's outline, fitted to its box. */
  private draw() {
    if (!this.run) return;
    const [w, h] = [this.bubble.offsetWidth, this.bubble.offsetHeight];
    if (!w || !h) return;
    const d = cloud(w, h, this.aimAt());
    const s = SPEAKERS[this.run.lines()[this.run.index]?.who ?? "hero"];
    this.svg.innerHTML = `<defs><pattern id="talk-print" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(-8)">${MOTIFS[s.motif]}</pattern></defs>
      <path class="shade" d="${d}"/><path class="paper" d="${d}"/><path class="print" d="${d}"/>`;
  }
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls: string,
  parent?: HTMLElement,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  parent?.append(e);
  return e;
}

/** Play a one-shot CSS animation class again (`enter` and `nod` replace each other). */
function restart(e: HTMLElement, cls: string) {
  e.classList.remove("enter", "nod", "in");
  void e.offsetWidth;
  e.classList.add(cls);
}
