/**
 * The name the player gave her character (each save slot has its own, `SaveData.name`). `main.ts`
 * sets it whenever a slot loads, before the level is built, so builders (her nameplate) and the
 * passport read it with `heroName()`.
 */

let current = "";

/** Her name, or "Momo" while no slot with a name is loaded (the dev panel can skip the title screen). */
export function heroName() {
  return current || "Momo";
}

export function setHeroName(name: string) {
  current = name;
}

/** Longest name the name page takes (the passport and the cards squeeze long ones to fit). */
export const NAME_MAX = 10;
