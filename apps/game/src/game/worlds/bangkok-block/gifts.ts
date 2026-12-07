import type { GiftInfo } from "../../context";

/** Keep the city gift ids stable for saves from the original Bangkok. */
export const GIFTS = {
  mango: { id: "bkk-mango", name: "gift.mangoRice", box: "#ffc23a", ribbon: "#3fa37a" },
  tea: { id: "bkk-tea", name: "gift.thaiTea", box: "#f08a2c", ribbon: "#ffffff" },
  snack: { id: "bkk-snack", name: "gift.snacks", box: "#2fbf8f", ribbon: "#ff7a1a" },
  elephant: { id: "bkk-elephant", name: "gift.elephant", box: "#a8c8f0", ribbon: "#f2c23a" },
  train: { id: "bkk-train", name: "gift.toyTrain", box: "#2bb673", ribbon: "#1f5fbf" },
  garland: { id: "bkk-garland", name: "gift.garland", box: "#ff8fb8", ribbon: "#ffffff" },
} satisfies Record<string, GiftInfo>;
