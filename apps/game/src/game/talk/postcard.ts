import { lines } from "./types";

/**
 * Omi's Postcard (`game/quests/postcard.ts`): Papa and Tobi meet her at the tram stop and walk along
 * behind her. On the way it's she who says what she found and what's next, so finding the way is hers.
 */
export const POSTCARD = {
  /** Off the tram, to both of them. */
  "postcard.hello": lines(
    {
      who: "papa",
      mood: "love",
      act: "wave",
      en: "{name}! You're here!",
      ja: "{name}！ よく きたね！",
    },
    {
      who: "tobi",
      mood: "happy",
      act: "wave",
      en: "Hi, {name}! Welcome to *Vienna*!",
      ja: "やあ、 {name}！ *ウィーン*へ ようこそ！",
    },
  ),
  /** Off the tram with Tobi, who picked her up at the airport (`game/escort.ts`): only Papa is new. */
  "postcard.brought": lines(
    {
      who: "tobi",
      mood: "happy",
      act: "wave",
      en: "Look who I found!",
      ja: "ほら、 だれが きたかな？",
    },
    {
      who: "papa",
      mood: "love",
      act: "cheer",
      en: "{name}! You're here!",
      ja: "{name}！ よく きたね！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "wave",
      en: "Papa!",
      ja: "パパ！",
    },
  ),
  "postcard.ask": lines(
    {
      who: "papa",
      icon: "💌",
      en: "Look, a *postcard* from Omi!",
      ja: "ほら、 オミからの *えはがき*だよ！",
    },
    {
      who: "tobi",
      icon: "👀",
      en: "Find the three *pictures*, and you find Omi's door!",
      ja: "みっつの *え*を みつけると、 オミの うちに つくよ！",
    },
    {
      who: "papa",
      mood: "ask",
      icon: "⛲",
      en: "First, the *fountain*. Can you find it?",
      ja: "まずは *みずのみば*。 みつけられるかな？",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "I can do it! Follow me!",
      ja: "まかせて！ ついて きて！",
    },
  ),

  /** Talking to Papa again on the way. */
  "postcard.look": lines({
    who: "papa",
    icon: "💌",
    en: "Follow the *pictures* on the postcard. You can do it!",
    ja: "えはがきの *え*の とおりに いってごらん。 できるよ！",
  }),

  "postcard.fountain": lines({
    who: "hero",
    mood: "wow",
    en: "I found the *fountain*!",
    ja: "*みずのみば*、 みーつけた！",
  }),

  "postcard.toArch": lines({
    who: "hero",
    icon: "🌉",
    en: "Next is the big *arch*.",
    ja: "つぎは おおきな *アーチ*だ。",
  }),

  "postcard.arch": lines({
    who: "hero",
    mood: "wow",
    en: "There's the *arch*!",
    ja: "*アーチ*が あった！",
  }),

  "postcard.toDoor": lines({
    who: "hero",
    icon: "🦁",
    en: "Now a green *door* with lions!",
    ja: "つぎは *ライオン*の みどりの ドア！",
  }),

  /** She rang, and Omi opens. */
  "postcard.open": lines(
    {
      who: "omi",
      mood: "wow",
      act: "cheer",
      en: "{name}! You found me!",
      ja: "{name}！ みつけて くれたのね！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "wave",
      en: "Hi, Omi! I found the way!",
      ja: "オミ！ みち、 わかったよ！",
    },
    {
      who: "omi",
      mood: "love",
      en: "All through the city! *Well done*!",
      ja: "まちの なかを ここまで！ *すごい*！",
    },
  ),

  "postcard.done": lines({
    who: "omi",
    mood: "happy",
    icon: "🏠",
    en: "Come in! It's nice and *warm*.",
    ja: "さあ、 はいって！ なかは *あったかい*よ。",
  }),

  /** Talking to Papa in the courtyard afterwards. */
  "postcard.thanks": lines({
    who: "papa",
    mood: "happy",
    act: "wave",
    en: "You know the way now, {name}. Great!",
    ja: "もう みちが わかるね、 {name}。 すごいぞ！",
  }),
};
