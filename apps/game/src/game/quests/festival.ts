import { defineQuest } from "./types";

/** Who she'd like in the picture at the end: any of them will do. */
export const FESTIVAL_CREW = ["papa", "mama", "omi", "baba", "jiji", "tobi"] as const;

const LANE = (spot: string) => ({ level: "japan", spot }) as const;

/**
 * The Summer Festival, Konan's last quest: the whole family together for once. After Jiji's Travel
 * Wall, Baba has her yukata ready (`worlds/home/festival.ts`); evening falls, Papa, Omi and Tobi get
 * off the train where she was waved off, and the shrine's lane is full of lanterns
 * (`worlds/japan/festival/`). Goldfish, rings and candy apples in any order, then fireworks from
 * the hill and a photo of everyone. The lines are `game/talk/festival.ts`.
 */
export const FESTIVAL = defineQuest({
  id: "festival",
  world: "japan",
  giver: { who: "baba", pic: "baba", at: { level: "home", spot: "baba" }, icon: "🏮" },
  title: "quest.festival",
  prize: "lantern",
  after: ["travelWall.vienna", "travelWall.bangkok"],
  steps: [
    {
      to: "baba",
      at: { level: "home", spot: "baba" },
      start: "festival.ask",
      things: [
        {
          id: "yukata",
          pic: "yukata",
          name: "quest.yukata",
          icon: "👘",
          got: "festival.dressed",
          remind: "festival.needYukata",
        },
      ],
    },
    {
      to: "papaTobi",
      at: LANE("festivalPlatform"),
      start: "festival.goMeet",
      things: [{ id: "meet", pic: "train", name: "quest.meet", icon: "🚃", remind: "festival.waitTrain" }],
    },
    {
      to: "lantern",
      at: LANE("festivalGate"),
      start: "festival.play",
      things: [
        {
          id: "fish",
          pic: "goldfish",
          name: "quest.fish",
          icon: "🐟",
          at: LANE("festivalFish"),
          got: "festival.fish",
          remind: "festival.needFish",
        },
        {
          id: "rings",
          pic: "foxMask",
          name: "quest.rings",
          icon: "⭕",
          at: LANE("festivalRings"),
          got: "festival.rings",
          remind: "festival.needRings",
        },
        {
          id: "candy",
          pic: "candyApple",
          name: "quest.candy",
          icon: "🍎",
          at: LANE("festivalCandy"),
          got: "festival.candy",
          remind: "festival.needCandy",
        },
      ],
    },
    {
      to: "firework",
      at: LANE("festivalHill"),
      start: "festival.goHill",
      things: [{ id: "fireworks", pic: "firework", name: "quest.fireworks", icon: "🎆", remind: "festival.needHill" }],
    },
    {
      to: "everyone",
      at: LANE("festivalHill"),
      start: "festival.photoAsk",
      things: [
        {
          id: "photo",
          pic: "everyone",
          name: "quest.photo",
          icon: "📷",
          photoOf: FESTIVAL_CREW,
          remind: "festival.needPhoto",
        },
      ],
    },
  ],
  done: "festival.done",
  thanks: "festival.thanks",
  keepsake: true,
});
