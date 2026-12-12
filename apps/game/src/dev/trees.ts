import * as THREE from "three";
import type { DevHost } from "./host";
import { TREE_KINDS, VARIANTS, treeObject, type TreeKind } from "../game/trees";

/**
 * Trees to compare, planted in front of her: every variant of one kind side by side, or every kind
 * in a row. Plain meshes in the current world (no colliders); gone on Clear or a level change.
 */
export function treeLineup(host: DevHost) {
  let group: THREE.Group | null = null;

  const clear = () => {
    group?.removeFromParent();
    group = null;
  };

  /** Plant `list` in a row across her view, `gap` meters apart, `ahead` meters in front of her. */
  const plant = (list: { kind: TreeKind; v: number }[], gap: number, ahead: number) => {
    clear();
    const s = host.session;
    group = new THREE.Group();
    group.name = "dev:trees";
    group.userData.dynamic = true;
    s.root.add(group);
    const p = s.player.pos;
    const yaw = host.cam.yaw;
    // The camera looks along −(sin yaw, cos yaw); "right" is across that.
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    list.forEach(({ kind, v }, i) => {
      const off = (i - (list.length - 1) / 2) * gap;
      const x = p.x + fx * ahead + rx * off;
      const z = p.z + fz * ahead + rz * off;
      const t = treeObject(s.ctx, kind, v);
      t.group.position.set(x, s.physics.groundY(x, z, p.y + 3), z);
      t.group.rotation.y = i * 1.3;
      group!.add(t.group);
    });
  };

  return {
    clear,
    /** All variants of one kind. */
    variants: (kind: TreeKind, ahead = 9) =>
      plant(
        Array.from({ length: VARIANTS }, (_, v) => ({ kind, v })),
        kind === "linden" || kind === "raintree" || kind === "sakura" ? 6.5 : 5,
        ahead,
      ),
    /** One of every kind. */
    kinds: (v = 0, ahead = 12) =>
      plant(
        TREE_KINDS.map((kind) => ({ kind, v })),
        5.5,
        ahead,
      ),
    /** Just this one, `ahead` meters in front of her. */
    one: (kind: TreeKind, v = 0, ahead = 6) => plant([{ kind, v }], 0, ahead),
  };
}
