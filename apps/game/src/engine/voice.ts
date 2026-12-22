/**
 * The made-up language everyone talks in: one little sung syllable per syllable of the text, so it
 * follows the words (and the language) without being any. Nothing here knows about dialogue; the
 * talk box (`ui/talk/box.ts`) splits a line with `syllables` and plays them as its letters appear.
 */

export type Vowel = "a" | "i" | "u" | "e" | "o" | "n";
/** How a syllable starts: nothing, a hiss (s, h), a click (t, k, p), a soft stop (b, d, g), a hum (m, n) or a glide (r, w, y). */
type Onset = "" | "hiss" | "click" | "soft" | "hum" | "glide";
export interface Syllable {
  on: Onset;
  vowel: Vowel;
}

/** What makes one person sound like themselves. */
export interface Voice {
  /** The note they talk around, in Hz. */
  pitch: number;
  /** Size of the mouth: above 1 is small and childlike, below 1 big and deep. */
  tract: number;
  /** How far up and down they wander while talking, in semitones. */
  lilt: number;
}

/** The two loudest resonances of each vowel (Hz, for a grown woman); this is all it takes to tell them apart. */
const FORMANTS: Record<Vowel, [number, number]> = {
  a: [850, 1400],
  i: [320, 2500],
  u: [370, 1200],
  e: [530, 2050],
  o: [520, 950],
  n: [270, 1100],
};

/**
 * One syllable at `at` on the audio clock. `bend` shifts it in semitones. Takes any `BaseAudioContext`,
 * so a line can be rendered offline too.
 */
export function speak(
  ctx: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  at: number,
  s: Syllable,
  v: Voice,
  bend = 0,
  vol = 1,
) {
  const dur = s.vowel === "n" ? 0.09 : 0.115;
  const f = v.pitch * 2 ** (bend / 12);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(0.42 * vol, at + (s.on === "hum" || s.on === "glide" ? 0.03 : 0.012));
  env.gain.setValueAtTime(0.42 * vol, at + dur * 0.55);
  env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  env.connect(out);

  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(f * 0.94, at);
  osc.frequency.linearRampToValueAtTime(f * 1.03, at + dur * 0.4);
  osc.frequency.linearRampToValueAtTime(f * 0.98, at + dur);

  const [f1, f2] = FORMANTS[s.vowel].map((x) => x * v.tract);
  const from = s.on === "hum" ? 0.45 : s.on === "glide" ? 0.6 : s.on === "soft" ? 0.7 : 1;
  for (const [freq, q, gain] of [
    [f1, 5, 0.5],
    [f2, 8, 0.28],
  ]) {
    const band = ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = q;
    band.frequency.setValueAtTime(freq * from, at);
    band.frequency.exponentialRampToValueAtTime(freq, at + 0.035);
    const g = ctx.createGain();
    g.gain.value = gain;
    osc.connect(band).connect(g).connect(env);
  }
  // A soft sine underneath keeps it round instead of buzzy.
  const body = ctx.createOscillator();
  body.frequency.setValueAtTime(f, at);
  const bodyGain = ctx.createGain();
  bodyGain.gain.value = 0.16;
  body.connect(bodyGain).connect(env);
  for (const o of [osc, body]) {
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  if (s.on === "hiss" || s.on === "click") {
    const len = s.on === "hiss" ? 0.05 : 0.016;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = s.on === "hiss" ? 5200 : 2600;
    hp.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.045 * vol, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    src.connect(hp).connect(g).connect(out);
    src.start(at, Math.random() * 0.5);
    src.stop(at + len + 0.01);
  }
}

const VOWELS: Vowel[] = ["a", "i", "u", "e", "o"];
const KANA = new Map<string, Syllable>();
for (const [on, rows] of [
  ["", ["あいうえお", "ぁぃぅぇぉ"]],
  ["click", ["かきくけこ", "たちつてと", "ぱぴぷぺぽ"]],
  ["hiss", ["さしすせそ", "はひふへほ"]],
  ["soft", ["がぎぐげご", "ざじずぜぞ", "だぢづでど", "ばびぶべぼ"]],
  ["hum", ["なにぬねの", "まみむめも"]],
  ["glide", ["らりるれろ", "や　ゆ　よ", "ゃ　ゅ　ょ", "わ　　　を"]],
] as [Onset, string[]][])
  for (const row of rows) [...row].forEach((k, i) => KANA.set(k, { on, vowel: VOWELS[i] }));
KANA.set("ん", { on: "hum", vowel: "n" });

const CONSONANT: Record<string, Onset> = {};
for (const [on, letters] of [
  ["hiss", "sfhxz"],
  ["click", "tkpcq"],
  ["soft", "bdgjv"],
  ["hum", "mn"],
  ["glide", "rlwy"],
] as const)
  for (const c of letters) CONSONANT[c] = on;

const isLatin = (c: string) => /^[a-z]$/.test(c);
/** Lower case without accents; katakana as hiragana. */
const plain = (c: string) => {
  const code = c.charCodeAt(0);
  if (code >= 0x30a1 && code <= 0x30f6) return String.fromCharCode(code - 0x60);
  // Don't take kana's voicing marks apart: が must not become か.
  return code < 0x250 ? c.normalize("NFD")[0].toLowerCase() : c;
};

/**
 * Which letters make a sound, and which: one entry per letter of `chars` (null: silent). Kana are
 * read as they are, one each; Latin words make one sound per group of vowels, spelled roughly.
 */
export function syllables(chars: readonly string[]): (Syllable | null)[] {
  const cs = chars.map(plain);
  const out: (Syllable | null)[] = cs.map(() => null);
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    const kana = KANA.get(c);
    if (kana) {
      const small = "ゃゅょ".includes(c);
      // きゃ is one sound: the start of き with the vowel of ゃ.
      if (small && i > 0 && out[i - 1]) {
        out[i - 1] = { on: out[i - 1]!.on, vowel: kana.vowel };
      } else out[i] = kana;
    } else if (c === "ー" || c === "〜") {
      const before = out
        .slice(0, i)
        .reverse()
        .find((s) => s);
      if (before) out[i] = { on: "", vowel: before.vowel };
    } else if (isLatin(c)) {
      let end = i;
      while (end < cs.length && isLatin(cs[end])) end++;
      latinWord(cs, i, end, out);
      i = end - 1;
    } else if (/^[\p{L}\p{N}]$/u.test(c)) {
      // Any other script (a name in kanji, say): some vowel, always the same one for the same letter.
      out[i] = { on: "", vowel: VOWELS[c.codePointAt(0)! % 5] };
    }
  }
  return out;
}

function latinWord(cs: readonly string[], from: number, to: number, out: (Syllable | null)[]) {
  const vowelAt = (i: number) => "aeiou".includes(cs[i]) || (cs[i] === "y" && i > from);
  let any = false;
  for (let i = from; i < to; i++) {
    if (!vowelAt(i)) continue;
    let end = i;
    while (end < to && vowelAt(end)) end++;
    const group = cs.slice(i, end).join("");
    // The silent e of "take".
    const silent = any && group === "e" && end === to && !vowelAt(i - 1);
    if (!silent) {
      const vowel: Vowel =
        group === "oo" || group === "ou"
          ? "u"
          : group.startsWith("ee") || group.startsWith("ea") || group[0] === "y"
            ? "i"
            : (group[0] as Vowel);
      out[i] = { on: i > from ? CONSONANT[cs[i - 1]] : "", vowel };
      any = true;
    }
    i = end;
  }
  // "Mm", "Shh".
  if (!any) out[from] = { on: "hum", vowel: "n" };
}
