# Mini Library

A personal German-learning workspace: walk a cozy 3D old-town street, enter the library, take notes.

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + static build into dist/
```

Character model lives at `public/models/character.glb`. All tunable numbers and colors: `src/config.ts`.

## Structure

```
src/world/     3D street, player, camera, collision (react-three-fiber)
src/library/   notes UI (BlockNote), page list
src/player/    vinyl music player: store (audio + playlist), vinyl canvas, UI
src/db/        Dexie (IndexedDB): pages, files
src/store/     zustand app mode
```

## Check by hand (Phase 1–2)

- Street loads: sunset sky, fog, cobbles, 8 houses, teal-roofed Bibliothek at the end.
- WASD/arrows move, Shift runs, drag orbits, wheel zooms. Walk/idle animation plays, character turns smoothly.
- Houses block you; you cannot leave the street area.
- Standing in the glowing circle shows "Press E to enter the library".
- E fades to black, shows the notes workspace. Esc or "Exit to street" fades back, character in front of the door.
- Notes: type `/` for blocks (headings, lists, checklist, table, code, image, audio, file). Create, rename, delete pages.
- Insert an image, reload the page: it is still there. Content survives refresh (IndexedDB).
- Task manager / GPU: 3D canvas stops rendering while in the library.

## Phase 3: music player

- Top-right in the street: sleeve + half vinyl. Hover or Tab into it to expand (seek, prev/next, volume, add songs, change cover, remove).
- In the library it shrinks to a small bar (bottom of the page list, or bottom strip on narrow screens). Music keeps playing.
- Tags and embedded covers are read with `music-metadata` (loaded only when you add songs). No cover? A gradient cover is generated from the title.
- Songs, covers, volume, last track and position live in Dexie (schema v2: tables `tracks`, `player`; `pages` and `files` untouched).
- Nothing autoplays on load. After a refresh the last track is restored paused.
- Tunables (rpm, spin-up time, default volume, cover size): `PLAYER` in `src/config.ts`.
