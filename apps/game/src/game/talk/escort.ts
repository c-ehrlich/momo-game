import { lines } from "./types";

/**
 * Someone picks her up the first time she lands in a city (`game/escort.ts`): at the airport's
 * welcome doors (`meet`), getting off the train in the city (`city`), and where they were taking
 * her (`home`). Vienna's city part is Omi's Postcard (`postcard.ts`).
 */
export const ESCORT = {
  // --- Bangkok: Papa ---
  "escort.bangkok.meet": lines(
    {
      who: "papa",
      mood: "love",
      act: "wave",
      en: "{name}! Over here!",
      ja: "{name}！ こっち だよ！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Papa! I flew here!",
      ja: "パパ！ ひこうきで きたよ！",
    },
    {
      who: "papa",
      mood: "happy",
      en: "All the way to *Bangkok*! Wow!",
      ja: "*バンコク*まで よく きたね！",
    },
    {
      who: "papa",
      icon: "🚆",
      en: "Come with me. We take the *train*!",
      ja: "いっしょに *でんしゃ*に のろう！",
    },
  ),
  "escort.bangkok.city": lines(
    {
      who: "papa",
      mood: "happy",
      en: "Here we are! Hot, isn't it?",
      ja: "ついたよ！ あついね〜！",
    },
    {
      who: "papa",
      icon: "🏠",
      en: "Now let's go to *my home*. Follow me!",
      ja: "*パパの うち*に いこう。 ついて きて！",
    },
  ),
  "escort.bangkok.home": lines(
    {
      who: "papa",
      mood: "love",
      en: "This is my home. And it's *your* home, too, {name}!",
      ja: "ここが パパの うち。 {name}の *うち*でも あるよ！",
    },
    {
      who: "hero",
      mood: "wow",
      en: "Wow! We are so *high up*!",
      ja: "わあ！ とっても *たかい*！",
    },
    {
      who: "papa",
      icon: "👀",
      en: "Look around! You can see the *trains* from here.",
      ja: "みて ごらん！ *でんしゃ*が みえるよ。",
    },
  ),

  // --- Vienna: Tobi (Papa waits at the tram stop) ---
  "escort.vienna.meet": lines(
    {
      who: "tobi",
      mood: "love",
      act: "wave",
      en: "{name}! Hello, hello!",
      ja: "{name}！ やあ、 やあ！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Uncle Tobi!",
      ja: "トビ おじさん！",
    },
    {
      who: "tobi",
      mood: "happy",
      en: "Welcome to *Vienna*! Brr, it's cold here!",
      ja: "*ウィーン*へ ようこそ！ さむいでしょ！",
    },
    {
      who: "tobi",
      icon: "🚆",
      en: "Your papa is waiting. Let's take the *train*!",
      ja: "パパが まってるよ。 *でんしゃ*に のろう！",
    },
  ),

  // --- Konan: Mama, the first time she flies home ---
  "escort.japan.meet": lines(
    {
      who: "mama",
      mood: "love",
      act: "wave",
      en: "{name}! Welcome back!",
      ja: "{name}！ おかえり！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "cheer",
      en: "Mama! I'm back!",
      ja: "ママ！ ただいま！",
    },
    {
      who: "mama",
      icon: "🚆",
      en: "Baba and Jiji are waiting. Let's take the *train* home!",
      ja: "ばあばと じいじが まってるよ。 *でんしゃ*で かえろう！",
    },
  ),
  "escort.japan.city": lines({
    who: "mama",
    mood: "happy",
    icon: "🏠",
    en: "Back in Konan! Come, let's walk *home*.",
    ja: "こうなんに ついたよ！ *おうち*まで あるこう。",
  }),
  "escort.japan.home": lines(
    {
      who: "baba",
      mood: "love",
      act: "cheer",
      en: "{name}! Welcome home!",
      ja: "{name}！ おかえり！",
    },
    {
      who: "hero",
      mood: "happy",
      act: "wave",
      en: "Baba! Jiji! I'm home!",
      ja: "ばあば！ じいじ！ ただいま！",
    },
    {
      who: "jiji",
      mood: "wow",
      en: "You went so far! On a big *plane*!",
      ja: "とおくまで いったんだね！ *ひこうき*で！",
    },
    {
      who: "baba",
      mood: "love",
      en: "We missed you, {name}.",
      ja: "あいたかったよ、 {name}。",
    },
  ),
};
