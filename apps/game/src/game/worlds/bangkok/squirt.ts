import type * as THREE from "three";

/**
 * Things in Bangkok that react to being squirted (for a Songkran water gun): cats shake off,
 * the noodle pot steams, loose stools and cups get knocked over, flowers bloom. Rebuilt on every
 * Bangkok build; empty while she's in another world.
 */
export interface SquirtTarget {
  pos: THREE.Vector3;
  r: number;
  hit: () => void;
}

export const squirtTargets: SquirtTarget[] = [];
