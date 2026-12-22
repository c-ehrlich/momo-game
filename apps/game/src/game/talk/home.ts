import { lines } from "./types";

/** What is said at home. The first morning (`worlds/home/intro.ts`) plays these in order. */
export const HOME = {
  /** Mama comes in with the present behind the wake-up. */
  "home.morning": lines(
    {
      who: "mama",
      mood: "happy",
      icon: "☀️",
      act: "wave",
      en: "Good morning, {name}!",
      ja: "{name}、 おはよう！",
    },
    {
      who: "hero",
      icon: "🥱",
      en: "Mmm… Good morning, Mama.",
      ja: "ん〜… ママ、 おはよう。",
    },
    {
      who: "mama",
      mood: "love",
      icon: "🎁",
      en: "I have a *present* for you!",
      ja: "きょうは *プレゼント*が あるの！",
    },
  ),

  /** The camera is out of its box. */
  "home.camera": lines(
    {
      who: "hero",
      mood: "wow",
      icon: "📷",
      en: "Wow! My very own *camera*!",
      ja: "わあ！ わたしの *カメラ*だ！",
    },
    {
      who: "hero",
      mood: "love",
      icon: "💕",
      en: "Thank you, Mama!",
      ja: "ママ、 ありがとう！",
    },
    {
      who: "mama",
      mood: "ask",
      icon: "👩",
      act: "wave",
      en: "Let's try it! Can you take a picture of *me*?",
      ja: "つかって みよう！ *ママ*を とって くれる？",
    },
  ),

  /** Mama wasn't in the picture. */
  "home.missed": lines({
    who: "mama",
    mood: "happy",
    icon: "👋",
    act: "wave",
    en: "Over here, {name}! I'm over here!",
    ja: "{name}、 こっち こっち！",
  }),

  /** She has a picture of Mama. */
  "home.photo": lines(
    {
      who: "mama",
      mood: "wow",
      icon: "✨",
      act: "cheer",
      en: "Wow, what a lovely picture!",
      ja: "わあ、 じょうずに とれたね！",
    },
    {
      who: "mama",
      mood: "love",
      icon: "🤳",
      en: "Now let's take one *together*!",
      ja: "こんどは *いっしょに* とろう！",
    },
  ),

  /** Mama is beside her: the selfie button is next. */
  "home.flip": lines({
    who: "mama",
    mood: "happy",
    icon: "🤳",
    en: "First, turn the camera *around*!",
    ja: "カメラを *くるっと* まわして みよう！",
  }),

  "home.cheese": lines({
    who: "mama",
    mood: "love",
    icon: "🧀",
    en: "Ready? Say *cheeeese*!",
    ja: "いくよ？ はい、 *チーズ*！",
  }),

  /** The selfie missed Mama. */
  "home.closer": lines({
    who: "mama",
    mood: "happy",
    icon: "🤗",
    en: "Come closer! Let's try again!",
    ja: "もっと くっついて！ もう いっかい！",
  }),

  /** The selfie is taken, and hangs on her wall. */
  "home.selfie": lines(
    {
      who: "mama",
      mood: "love",
      icon: "🖼️",
      en: "I love it! Let's hang it on your wall.",
      ja: "すてき！ おへやに かざろうね。",
    },
    {
      who: "mama",
      icon: "📷",
      en: "You can put your camera away now.",
      ja: "カメラを しまって みよう。",
    },
  ),

  /** On to the living room. */
  "home.come": lines({
    who: "mama",
    mood: "happy",
    icon: "🐾",
    act: "wave",
    en: "Come with me! Someone *fluffy* is waiting.",
    ja: "こっちに おいで！ *ふわふわ*の こが まってるよ。",
  }),

  /** In the living room, just before her notebook appears. */
  "home.notebook": lines(
    {
      who: "mama",
      mood: "happy",
      icon: "🐱",
      act: "wave",
      en: "Look, a sleepy *kitty*!",
      ja: "みて、 *ねこちゃん*が ねんね してる！",
    },
    {
      who: "mama",
      mood: "love",
      icon: "📒",
      en: "Your *notebook* shows what to take pictures of. Have fun!",
      ja: "とりたい ものは *ノート*に かいて あるよ。 いっぱい とってね！",
    },
  ),
} as const;
