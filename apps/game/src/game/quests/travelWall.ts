import { defineQuest } from "./types";

/**
 * Jiji's Travel Wall, in Konan. On the platform, right before her first trip, Jiji asks her to
 * bring him pictures: one from Vienna and one from Bangkok, any she likes. Back home she picks them
 * from her album and hands them over (`ThingDef.photoIn`), and he pins them up in his shed for good
 * (`worlds/home/scarecrow.ts` has his shed). The lines are `game/talk/travelWall.ts`.
 */
export const TRAVEL_WALL = defineQuest({
  id: "travelWall",
  world: "japan",
  giver: { who: "jiji", pic: "jiji", at: { level: "home", spot: "jiji" }, icon: "👴" },
  title: "quest.travelWall",
  prize: "travelWall",
  after: ["packing.photo"],
  steps: [
    {
      to: "jiji",
      at: { level: "home", spot: "jiji" },
      start: "travelWall.ask",
      remind: "travelWall.remind",
      things: [
        {
          id: "vienna",
          pic: "vienna",
          name: "level.vienna",
          icon: "🎡",
          photoIn: "vienna",
          got: "travelWall.vienna",
          remind: "travelWall.needVienna",
        },
        {
          id: "bangkok",
          pic: "bangkok",
          name: "level.bangkok",
          icon: "🛺",
          photoIn: "bangkok",
          got: "travelWall.bangkok",
          remind: "travelWall.needBangkok",
        },
      ],
    },
  ],
  done: "travelWall.done",
  thanks: "travelWall.thanks",
});
