# momo-game

Cozy 3D exploration game for iPad and web. Read `DESIGN.md` first: it covers the audience (a 7-year-old), the goals and the style rules.

## Stack

- Vite + TypeScript, Three.js for rendering, Rapier (`@dimforge/rapier3d-compat`) for physics and the character controller.
- No engine or editor: everything, including models, is built in code from primitives (`src/engine/kit.ts`). Keep it that way unless real assets (.glb) are clearly better for something.
- All sounds are synthesized in `src/engine/audio.ts`. There are no audio files yet.

## Layout

- `src/engine/`: reusable pieces (renderer, input, follow camera, physics wrapper, particles, model kit, static batching).
- `src/game/`: the game (player controller, avatar, props, world layout, critters, pickups). `context.ts` holds the shared `GameCtx`.
- `src/ui/hud.ts`: DOM overlay (buttons, counters, toasts, stamp, title screen).

## Conventions

- Units are meters; +Y is up. Models face +Z. The character is about 1.1 m tall.
- Static world geometry is merged per material by `bakeStatic()` after `buildWorld()`. Anything that moves must set `userData.dynamic = true` or be added after baking.
- Repeated props (trees, rocks, grass, flowers) use `Instancer` or `InstancedMesh`.
- UI text is short hiragana/katakana only. No sentences.
- Keep iPad performance in mind: check draw calls and triangle counts with `?debug`.

## Commands

- `npm run dev`: dev server on the LAN (open `http://<mac-ip>:5173` on the iPad, same Wi-Fi).
- `npm run typecheck`, `npm run build`.
- `?debug` in the URL shows fps, draw calls and triangles. `window.__game` exposes the player, camera and so on for console poking and automated checks.

## Verifying changes

Run the game in a headless browser (Playwright) and look at screenshots. Headless Chromium renders at only about 8–30 fps, which makes time-based input scripts unreliable. Teleport with `__game.player.body.setTranslation(...)` instead of walking long distances. WebKit with the iPad device preset is the closest match to the real target.
