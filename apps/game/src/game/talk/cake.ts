import { lines } from "./types";

/** Kaffeehaus with Omi (`game/quests/cake.ts`): she leads the way, orders, pays and carries the tray. */
export const CAKE = {
  "cake.ask": lines(
    {
      who: "omi",
      mood: "love",
      en: "I'm so happy you're here, {name}!",
      ja: "きて くれて うれしいな、 {name}！",
    },
    {
      who: "omi",
      mood: "ask",
      icon: "🍰",
      en: "Shall we go and eat *cake*?",
      ja: "*ケーキ*を たべに いこうか？",
    },
    {
      who: "omi",
      icon: "☕",
      en: "The *café* is on the square. Can you take me there?",
      ja: "ひろばの *カフェ*まで つれていって くれる？",
    },
    {
      who: "hero",
      mood: "happy",
      en: "Yes! Come with me, Omi!",
      ja: "うん！ ついてきて、 オミ！",
    },
  ),

  "cake.askAgain": lines({
    who: "omi",
    icon: "☕",
    en: "You lead the way to the *café*!",
    ja: "*カフェ*まで つれていってね！",
  }),

  /** They are at the café. */
  "cake.here": lines({
    who: "omi",
    mood: "happy",
    en: "Here we are! You know the way so well.",
    ja: "ついたね！ みちを よく しってるのね。",
  }),

  "cake.order": lines(
    {
      who: "omi",
      mood: "ask",
      icon: "☕",
      en: "Can you order? A *Melange* for me, please.",
      ja: "ちゅうもん できる？ わたしは *メランジェ*ね。",
    },
    {
      who: "omi",
      icon: "🍰",
      en: "And a *cake* for you. Any one you like!",
      ja: "あなたは すきな *ケーキ*を えらんでね！",
    },
  ),

  "cake.orderAgain": lines({
    who: "omi",
    icon: "🍰",
    en: "Tell the waiter what we want to *eat*!",
    ja: "おみせの ひとに *ちゅうもん* してね！",
  }),

  /** She ordered and paid. */
  "cake.paid": lines({
    who: "omi",
    mood: "wow",
    en: "You ordered and paid all by yourself!",
    ja: "ひとりで ちゅうもん して、 おかねも はらえたね！",
  }),

  "cake.tray": lines({
    who: "omi",
    mood: "ask",
    icon: "☕",
    en: "Can you carry the *tray* to our table?",
    ja: "*おぼん*を テーブルまで はこべるかな？",
  }),

  "cake.trayAgain": lines({
    who: "omi",
    icon: "☕",
    en: "Bring the *tray* to our table. Nice and slow!",
    ja: "*おぼん*を テーブルまで おねがい。 ゆっくりね！",
  }),

  /** The tray is on the table, and they sit down. */
  "cake.table": lines(
    {
      who: "omi",
      mood: "wow",
      en: "Wow! Not one drop!",
      ja: "わあ！ ひとつも こぼれてない！",
    },
    {
      who: "hero",
      mood: "love",
      en: "Mmm! Yummy *cake*!",
      ja: "ん〜！ *ケーキ* おいしい！",
    },
  ),

  "cake.picture": lines({
    who: "omi",
    mood: "ask",
    icon: "🤳",
    en: "Let's take a *picture*, you and me!",
    ja: "ふたりで *しゃしん*を とろう！",
  }),

  "cake.pictureAgain": lines({
    who: "omi",
    icon: "🤳",
    en: "A *picture* of you and me!",
    ja: "ふたりの *しゃしん*を とろうね！",
  }),

  "cake.done": lines(
    {
      who: "omi",
      mood: "love",
      en: "How lovely! It goes on my *wall*.",
      ja: "すてき！ うちの *かべ*に かざるね。",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Yay! Thank you, Omi!",
      ja: "やったー！ ありがとう、 オミ！",
    },
  ),

  "cake.thanks": lines({
    who: "omi",
    mood: "love",
    act: "wave",
    en: "That was the best cake ever, {name}!",
    ja: "いままでで いちばん おいしい ケーキだったね、 {name}！",
  }),
};
