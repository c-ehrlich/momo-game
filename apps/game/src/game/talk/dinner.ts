import { lines } from "./types";

/**
 * Baba's Dinner (`game/quests/dinner.ts`): Baba asks, reminds, thanks; Jiji comes in from the field.
 * Every line that asks for something has its `icon`.
 */
export const DINNER = {
  /** The first time she walks up to Baba in the kitchen. */
  "dinner.ask": lines(
    {
      who: "baba",
      mood: "happy",
      act: "wave",
      en: "Oh, {name}! Hello!",
      ja: "あら、 {name}！ いらっしゃい！",
    },
    {
      who: "baba",
      en: "I'm making *stew* for dinner.",
      ja: "ばんごはんの *シチュー*を つくってるの。",
    },
    {
      who: "baba",
      mood: "ask",
      icon: "🥐",
      en: "Can you get *bread* from the bakery?",
      ja: "パンやさんで *パン*を もらって きてくれる？",
    },
    {
      who: "baba",
      mood: "ask",
      icon: "🍅",
      en: "And a red *tomato* from Jiji's field!",
      ja: "それと、 じいじの はたけの あかい *トマト*も！",
    },
    {
      who: "hero",
      mood: "happy",
      en: "OK, Baba!",
      ja: "うん、 わかった！",
    },
  ),

  /** Still missing: the bread. */
  "dinner.needBread": lines({
    who: "baba",
    icon: "🥐",
    en: "I still need *bread* from the bakery.",
    ja: "パンやさんの *パン*が まだ ないの。",
  }),

  /** Still missing: the tomato. */
  "dinner.needTomato": lines({
    who: "baba",
    icon: "🍅",
    en: "I still need a red *tomato* from the field.",
    ja: "はたけの あかい *トマト*が まだ ないの。",
  }),

  "dinner.bread": lines({
    who: "baba",
    mood: "love",
    en: "Yummy *bread*! Thank you, {name}!",
    ja: "おいしそうな *パン*！ ありがとう、 {name}！",
  }),

  "dinner.tomato": lines({
    who: "baba",
    mood: "happy",
    en: "What a red *tomato*! In it goes!",
    ja: "まっかな *トマト*！ おなべに いれようね。",
  }),

  /** Both are in: now Jiji. */
  "dinner.jiji": lines(
    {
      who: "baba",
      en: "Dinner is almost ready.",
      ja: "もうすぐ できるよ。",
    },
    {
      who: "baba",
      mood: "ask",
      icon: "👴",
      en: "Can you bring *Jiji* in from the field?",
      ja: "はたけの *じいじ*を よんで きてくれる？",
    },
    {
      who: "hero",
      mood: "happy",
      en: "OK!",
      ja: "はーい！",
    },
  ),

  "dinner.jijiAgain": lines({
    who: "baba",
    icon: "👴",
    en: "Jiji is out in the field. Bring him here!",
    ja: "じいじは はたけに いるよ。 つれて きてね！",
  }),

  /** She asks Jiji to come (`🤝`) while Baba waits for him. */
  "dinner.fetch": lines(
    {
      who: "hero",
      act: "wave",
      en: "Jiji! Dinner time!",
      ja: "じいじ！ ごはんだよ！",
    },
    {
      who: "jiji",
      mood: "happy",
      act: "wave",
      en: "Dinner? Yay! Let's go!",
      ja: "ごはん？ やった！ いこう いこう！",
    },
  ),

  /** Jiji is at the table. */
  "dinner.served": lines(
    {
      who: "baba",
      mood: "happy",
      en: "Dinner is ready!",
      ja: "できたよ！",
    },
    {
      who: "jiji",
      mood: "love",
      en: "Mmm, it smells so good!",
      ja: "ん〜、 いい におい！",
    },
  ),

  "dinner.picture": lines({
    who: "baba",
    mood: "ask",
    icon: "📷",
    en: "{name}, can you take a *picture* of us?",
    ja: "{name}、 *しゃしん* とって くれる？",
  }),

  "dinner.pictureAgain": lines({
    who: "baba",
    icon: "📷",
    en: "Take a *picture* of us at the table!",
    ja: "テーブルの *しゃしん*を とってね！",
  }),

  /** The photo is on the wall: the end. */
  "dinner.done": lines(
    {
      who: "baba",
      mood: "love",
      en: "What a lovely picture! It goes on the wall.",
      ja: "すてきな しゃしん！ かべに かざろうね。",
    },
    {
      who: "jiji",
      mood: "happy",
      act: "cheer",
      en: "Thank you, {name}!",
      ja: "{name}、 ありがとう！",
    },
    {
      who: "hero",
      mood: "love",
      en: "Yummy!",
      ja: "いただきます！",
    },
  ),

  /** Talking to Baba after dinner. */
  "dinner.thanks": lines({
    who: "baba",
    mood: "love",
    act: "wave",
    en: "Thank you for helping, {name}!",
    ja: "てつだって くれて ありがとう、 {name}！",
  }),
};
