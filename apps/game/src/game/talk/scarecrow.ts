import { lines } from "./types";

/**
 * Jiji's Scarecrow (`game/quests/scarecrow.ts`): Jiji asks, reminds and reacts to each part; Baba
 * hands over her old hat. Every line that asks for something has its `icon`.
 */
export const SCARECROW = {
  /** The first time she walks up to Jiji in his field. */
  "scarecrow.ask": lines(
    {
      who: "jiji",
      en: "Oh, {name}. Look at the *crows*!",
      ja: "おお、 {name}。 *カラス*を みてごらん。",
    },
    {
      who: "jiji",
      en: "They peck at my vegetables.",
      ja: "やさいを つついて しまうんだ。",
    },
    {
      who: "jiji",
      mood: "ask",
      icon: "🧑‍🌾",
      en: "Let's make a *scarecrow*!",
      ja: "いっしょに *かかし*を つくろう！",
    },
    {
      who: "jiji",
      icon: "👒👕",
      en: "We need a *hat* and a *shirt*.",
      ja: "*ぼうし*と *シャツ*が いるな。",
    },
    {
      who: "jiji",
      icon: "🌾🪣",
      en: "And *straw*, and a *bucket* for a head!",
      ja: "それと *わら*と、 あたまの *バケツ*！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "I'll find them!",
      ja: "さがして くるね！",
    },
  ),

  "scarecrow.needHat": lines({
    who: "jiji",
    icon: "👒",
    en: "Baba has an old *hat*.",
    ja: "ばあばが ふるい *ぼうし*を もってるよ。",
  }),

  "scarecrow.needShirt": lines({
    who: "jiji",
    icon: "👕",
    en: "My old *shirt* is on the washing line.",
    ja: "ものほしに ふるい *シャツ*が あるよ。",
  }),

  "scarecrow.needStraw": lines({
    who: "jiji",
    icon: "🌾",
    en: "There's *straw* by the rice fields in town.",
    ja: "まちの たんぼに *わら*が あるよ。",
  }),

  "scarecrow.needBucket": lines({
    who: "jiji",
    icon: "🪣",
    en: "There's an old *bucket* by my shed.",
    ja: "こやの よこに ふるい *バケツ*が あるよ。",
  }),

  /** Baba, when she comes for the hat. */
  "scarecrow.babaHat": lines(
    {
      who: "baba",
      mood: "wow",
      en: "A *scarecrow*? What fun!",
      ja: "*かかし*？ たのしそう！",
    },
    {
      who: "baba",
      mood: "happy",
      en: "Here, take my old *hat*.",
      ja: "はい、 ふるい *ぼうし*を どうぞ。",
    },
    {
      who: "hero",
      mood: "love",
      en: "Thank you, Baba!",
      ja: "ありがとう、 ばあば！",
    },
  ),

  "scarecrow.hat": lines({
    who: "jiji",
    mood: "happy",
    en: "Baba's *hat*! Just right!",
    ja: "ばあばの *ぼうし*！ ぴったりだ！",
  }),

  "scarecrow.shirt": lines({
    who: "jiji",
    mood: "happy",
    en: "My old *shirt*! Good job!",
    ja: "わしの *シャツ*！ よく みつけたね！",
  }),

  "scarecrow.straw": lines({
    who: "jiji",
    mood: "wow",
    en: "*Straw* from town! All by yourself!",
    ja: "まちの *わら*！ ひとりで いけたね！",
  }),

  "scarecrow.bucket": lines({
    who: "jiji",
    mood: "happy",
    en: "A *bucket* head! Ha ha!",
    ja: "*バケツ*の あたま！ はっはっは！",
  }),

  /** All four parts are in: now its face. */
  "scarecrow.face": lines(
    {
      who: "jiji",
      en: "Now he needs a face.",
      ja: "あとは かおだね。",
    },
    {
      who: "jiji",
      mood: "ask",
      icon: "😊",
      en: "{name}, you *pick* his face!",
      ja: "{name}が *かお*を きめて！",
    },
  ),

  "scarecrow.faceAgain": lines({
    who: "jiji",
    icon: "😊",
    en: "Which *face* do you like?",
    ja: "どの *かお*が いい？",
  }),

  /** He's up and the crows are gone. */
  "scarecrow.up": lines(
    {
      who: "jiji",
      mood: "wow",
      en: "Look! The *crows* flew away!",
      ja: "みて！ *カラス*が にげた！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Yay! We did it!",
      ja: "やった！ できたね！",
    },
  ),

  "scarecrow.picture": lines({
    who: "jiji",
    mood: "ask",
    icon: "📷",
    en: "Take a *picture* of us!",
    ja: "わしと かかしの *しゃしん*、 とって！",
  }),

  "scarecrow.pictureAgain": lines({
    who: "jiji",
    icon: "📷",
    en: "A *picture* of me and the scarecrow!",
    ja: "わしと かかしの *しゃしん*を とってね！",
  }),

  "scarecrow.done": lines(
    {
      who: "jiji",
      mood: "love",
      en: "What a good picture! Thank you, {name}!",
      ja: "いい しゃしんだ！ ありがとう、 {name}！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "He looks so cool!",
      ja: "かかし、 かっこいい！",
    },
  ),

  "scarecrow.thanks": lines({
    who: "jiji",
    mood: "happy",
    act: "wave",
    en: "No more crows! Thank you!",
    ja: "もう カラスは こないよ。 ありがとう！",
  }),
};
