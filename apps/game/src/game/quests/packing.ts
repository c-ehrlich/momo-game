import { defineQuest } from "./types";

/**
 * Mama's Packing for a Trip, in Konan. Once Baba's Dinner and Jiji's Scarecrow are both done, Mama
 * comes over to her by herself and offers a trip, then leads her to her bedroom, where her suitcase
 * is open on the floor. She packs her toothbrush (the bathroom sink), clothes (her closet), her
 * passport (the living room) and one thing she chooses herself; then Mama walks with her to Konan
 * station, where she buys her own ticket at the machine. Baba and Jiji are on the platform to wave
 * her off, and a photo of them all there is the keepsake.
 *
 * Until it's done, Konan's train to the airport doesn't take her (`railway.ts`): this is how travel
 * opens up, for old saves too. The house runs the first part (`worlds/home/packing.ts`), Konan the
 * rest (`worlds/japan/trip.ts`); the lines are `game/talk/packing.ts`.
 */
export const PACKING = defineQuest({
  id: "packing",
  world: "japan",
  giver: { who: "mama", pic: "mama", at: { level: "home", spot: "mama" }, icon: "👩" },
  title: "quest.packing",
  prize: "suitcase",
  after: ["dinner.photo", "scarecrow.photo"],
  keepsake: true,
  steps: [
    {
      to: "suitcase",
      at: { level: "home", spot: "suitcase" },
      start: "packing.ask",
      things: [
        {
          id: "toothbrush",
          pic: "toothbrush",
          name: "quest.toothbrush",
          icon: "🪥",
          carry: true,
          at: { level: "home", spot: "sink" },
          got: "packing.toothbrush",
          remind: "packing.needToothbrush",
        },
        {
          id: "clothes",
          pic: "clothes",
          name: "quest.clothes",
          icon: "👚",
          carry: true,
          at: { level: "home", spot: "oshiire" },
          got: "packing.clothes",
          remind: "packing.needClothes",
        },
        {
          id: "passport",
          pic: "passport",
          name: "quest.passport",
          icon: "📕",
          carry: true,
          at: { level: "home", spot: "passport" },
          got: "packing.passport",
          remind: "packing.needPassport",
        },
        {
          id: "fun",
          pic: "teddy",
          name: "quest.fun",
          icon: "🎁",
          at: { level: "home", spot: "suitcase" },
          got: "packing.fun",
          remind: "packing.needFun",
        },
      ],
    },
    {
      to: "train",
      at: { level: "japan", spot: "ticketMachine" },
      start: "packing.go",
      remind: "packing.goAgain",
      things: [
        {
          id: "ticket",
          pic: "ticket",
          name: "quest.ticket",
          icon: "🎫",
          at: { level: "japan", spot: "ticketMachine" },
          got: "packing.ticket",
        },
      ],
    },
    {
      to: "family",
      at: { level: "japan", spot: "platform" },
      bubble: ["📷", "✨"],
      start: "packing.picture",
      remind: "packing.pictureAgain",
      things: [{ id: "photo", pic: "camera", name: "quest.photo", icon: "📷", photoOf: ["mama", "baba", "jiji"] }],
    },
  ],
  done: "packing.done",
  thanks: "packing.thanks",
});
