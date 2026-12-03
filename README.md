# momo-game

A cozy 3D exploration game for iPad (and web). Travel between islands based on real places, collect passport stamps, and bring omiyage home to じいじ and ばあば.

Built with Vite, TypeScript, Three.js and Rapier. See `DESIGN.md` for the game design and `CLAUDE.md` for how the code is organized.

Monorepo (npm workspaces): the game is in `apps/game`. Offline tools (for example map data pipelines) go in `tools/`, shared code in `packages/`.

## Run

```sh
npm install
npm run dev
```

Open the "Network" URL that Vite prints on an iPad on the same Wi-Fi, then tap Share → Add to Home Screen for a full-screen app icon.

Controls: left thumb = joystick, right side = drag to look, ⤴ = jump, yellow button = interact. On desktop: WASD/arrows, Space, E, and drag to look.
