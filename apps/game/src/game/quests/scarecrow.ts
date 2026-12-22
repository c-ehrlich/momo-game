import { CAMERA } from "../story";
import { defineQuest } from "./types";

/**
 * Jiji's Scarecrow, in Konan. Crows keep landing in Jiji's field and pecking at his rows, so he
 * wants a scarecrow: Baba's old straw hat (Baba hands it over in the kitchen), his old shirt off the
 * washing pole in the garden, a bundle of straw from Konan's rice paddies and the old bucket by his
 * shed for a head. She picks its face, Jiji raises it on a post, the crows scatter, and it stays in
 * the field for good. A photo of Jiji and the scarecrow is the keepsake. The field runs it
 * (`worlds/home/scarecrow.ts`, the straw is in `worlds/japan`), the lines are `game/talk/scarecrow.ts`.
 */
export const SCARECROW = defineQuest({
  id: "scarecrow",
  world: "japan",
  giver: { who: "jiji", pic: "jiji", at: { level: "home", spot: "jiji" }, icon: "👴" },
  title: "quest.scarecrow",
  prize: "scarecrow",
  after: [CAMERA],
  keepsake: true,
  steps: [
    {
      to: "jiji",
      at: { level: "home", spot: "jiji" },
      start: "scarecrow.ask",
      things: [
        {
          id: "hat",
          pic: "strawHat",
          name: "quest.hat",
          icon: "👒",
          carry: true,
          at: { level: "home", spot: "baba" },
          got: "scarecrow.hat",
          remind: "scarecrow.needHat",
        },
        {
          id: "shirt",
          pic: "shirt",
          name: "quest.shirt",
          icon: "👕",
          carry: true,
          at: { level: "home", spot: "laundry" },
          got: "scarecrow.shirt",
          remind: "scarecrow.needShirt",
        },
        {
          id: "straw",
          pic: "straw",
          name: "quest.straw",
          icon: "🌾",
          carry: true,
          at: { level: "japan", spot: "straw" },
          got: "scarecrow.straw",
          remind: "scarecrow.needStraw",
        },
        {
          id: "bucket",
          pic: "bucket",
          name: "quest.bucket",
          icon: "🪣",
          carry: true,
          at: { level: "home", spot: "shed" },
          got: "scarecrow.bucket",
          remind: "scarecrow.needBucket",
        },
      ],
    },
    {
      to: "scarecrow",
      at: { level: "home", spot: "jiji" },
      bubble: ["😊", "❓"],
      start: "scarecrow.face",
      remind: "scarecrow.faceAgain",
      things: [{ id: "face", pic: "faceSmile", name: "quest.face", icon: "😊", got: "scarecrow.up" }],
    },
    {
      to: "jijiScarecrow",
      at: { level: "home", spot: "scarecrow" },
      bubble: ["📷", "✨"],
      start: "scarecrow.picture",
      remind: "scarecrow.pictureAgain",
      things: [{ id: "photo", pic: "camera", name: "quest.photo", icon: "📷", photoOf: ["scarecrow"] }],
    },
  ],
  done: "scarecrow.done",
  thanks: "scarecrow.thanks",
});
