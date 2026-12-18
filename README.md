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
src/backup/    export / import (zip), merge rules, backup status, the Data dialog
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

## Phase 4A: Vocab tab (German tracker)

Library top bar has tabs: **Notes** (page list + editor, as before), **Vocab**, Review and Progress (the last two are disabled placeholders until 4B/4C).

- Code: `src/tracker/vocab/` (list, quick add, editor, CSV), `src/tracker/shared/` (dialogs, umlaut field, speech, Esc layers). Pure logic (parsing, cards, search, CSV, model) has unit tests next to it.
- Data: Dexie version 3 only adds tables (`vocab`, `cards`, `reviews`, `studyLog`, `settings`). Pages, files, tracks and player data are untouched.
- Cards are generated as data only: recognition, production, article (nouns with an article), and one cloze per example containing `{{word}}`. Cards keep their identity (`key`) when a word is edited, so a later schedule is not reset. Cloze cards are keyed by the example's position, so re-ordering examples moves their schedule.
- Deleting a word removes its cards and attached files; past review rows are kept.
- Pronunciation uses the browser's German voice (SpeechSynthesis, click only). No voice installed: a hint appears. An attached audio file always wins.
- Umlauts: buttons under each German field, or Alt+A / O / U / S (Shift for capitals).
- CSV: UTF-8, columns `lemma,type,article,plural,meaning,level,tags,example_de,example_tr,notes`. Tags split on `;`, several examples on ` | `.
- Tests (dev-only, vitest): `npm test`.

## Phase 4B: Review tab

- Scheduling uses **FSRS** (`ts-fsrs`). Each card stores stability, difficulty, reps, lapses and due time as plain optional fields on the `cards` row, so there is no new Dexie version in 4B.
- Daily limits (Review > Settings): new cards per day, maximum reviews per day, desired retention, day rollover hour (default 04:00), lenient umlaut matching, automatic pronunciation.
- Queue: learning cards first, then reviews due before the day ends, then new cards. Only one new card per word is introduced per day; its siblings wait until the next day. Learning cards due within 20 minutes come back in the same session.
- Free practice picks cards by tag, level, type and card kind. It writes review rows (`mode: free`) but never changes a card's schedule.
- Keys: Space or Enter shows the answer and accepts the suggested rating, 1 to 4 rate, Z undoes, Esc stops. Rating keys are ignored for 250 ms after the answer appears.
- Typed answers: with lenient matching on, ae/oe/ue/ss are accepted for ä/ö/ü/ß and capitals are ignored. With it off, the answer must match exactly.
- Register (optional `formal | neutral | informal`) is a plain field on the word, with a badge in the list and on review cards. CSV has an optional trailing `register` column.

## Phase 4C: Progress tab

- **Study day.** Streak, charts and the daily log all use the same study day as Review: a day runs from the rollover hour (default 04:00) to the next one, so a 01:30 session counts for the day before. The manual log date defaults to the current study day and cannot be in the future.
- **Streak.** A day is active if it has at least one review (scheduled or free) or one study-log entry. Today without activity yet does not break the streak until the day is over.
- **Charts** are hand-rolled SVG at the real container width: reviews per day (30 days, 14 on narrow screens, goal line from the daily goal in Review > Settings) and a study calendar (minutes per day = review time + logged minutes). Both have hover labels, a text summary for screen readers (`<title>`/`<desc>`) and a "Show as table" view.
- **Weak words.** Per word: lapses summed over its cards, and the average FSRS recall chance right now. Ranked by lapses, then lowest recall; words with no lapses and recall of 80% or more are left out. "Practice these words" opens Review with a free-practice session on exactly those words (schedule untouched).
- **Study log** entries (date, minutes, category, resource, note) are stored in the existing `studyLog` table, so no new Dexie version in 4C.

## Phase 6A: Data backup (Export / Import)

- **Where.** "Data" button in the library top bar (every tab). A small dot appears on it when the last backup is older than `BACKUP.reminderDays` (7, in `src/config.ts`) and there is data worth saving. Esc closes the dialog before anything else.
- **File.** `mini-library-backup-YYYY-MM-DD.zip`: `manifest.json` (app, format version 1, Dexie version, time, counts, music flag), `data/<table>.json` for every table, and raw blobs as real files: `files/<id>`, `tracks/<id>.cover`, `tracks/<id>.audio`. Ids are URL-encoded in paths. The per-device `lastBackupAt` is never exported.
- **Zip library: fflate** (about 8 KB, pure JS, no workers). Its streaming `Zip` / `Unzip` let the exporter read each blob in pieces and hand finished chunks to a Blob every 8 MB, so the tab never holds the whole archive in memory. It writes classic zip, so a backup is limited to about 4 GB (`BACKUP.maxZipBytes`); export without music if you ever get near it.
- **Import** checks first (manifest, format version, JSON, referenced files) and shows a preview. Nothing is written until you confirm. **Merge** (default) adds missing records and, for the same id, keeps the newer `updatedAt` (cards: the more recently reviewed one; reviews: never rewritten; tables without `updatedAt`: keep existing; nothing is deleted). **Replace** needs typing `REPLACE`, downloads a safety backup (with music) first, then restores. All writes happen in one Dexie transaction over all tables; any error rolls everything back.
- **Without music**, songs keep their details and cover and show "Audio missing" in the player; "Attach audio…" in the full player adds the file, or importing a full backup in Merge mode fills it in.
- **Older formats.** `MIGRATIONS` in `src/backup/format.ts` upgrades format n to n + 1 (empty while only v1 exists). Missing tables and optional fields are tolerated.
- **Health.** `navigator.storage.persist()` is requested on the first click or key press. The dialog shows whether storage is protected plus used / quota. `lastBackupAt` lives in the existing settings row (no new Dexie version) and is only set by a finished export.
- **Delete all data** needs typing `DELETE` and offers a backup first.
- After an import or delete the app reloads on your click, so every screen shows the new data.
- `npm test` runs the unit and round-trip tests (vitest + fake-indexeddb, dev-only).

## Phase 7A: Islands and nested pages

An **island** is one study world: its own pages, words or cards, review history and study log. Music, files and the review settings are shared. The first island, "German", is made automatically from everything you had before (Dexie version 4 upgrade; nothing is lost or rewritten).

- **Language packs** (`src/languages/`): the German pack is exactly the old behavior (articles with colors, plural, verb forms, cases, register, umlaut bar, article cards, de-DE speech). Other languages use a generic pack: no articles or cases, optional reading field, recognition, production and fill-the-gap cards, speech through the browser voice for that language (only if the device has one), an accent row for Spanish, French, Italian and Portuguese. A **topic** island shows the tab as "Cards" with Front and Back, tags, notes, a picture and examples; its cards are front to back, back to front (self-rated) and fill the gap. Review scheduling (FSRS), statistics and backup know nothing about languages.
- **Themes** (`src/themes/`): three config-only themes (German sunset, Japan pink dawn, Mediterranean noon). The open island's theme sets the sky, fog, lights, ground tint, house and roof colors and the library sign. Switching changes the street without a reload. Different street layouts, docks and a 3D map are future work.
- **Nested pages**: the sidebar is a tree. Every action (rename, add subpage, move up or down, move to…, change icon, delete) is in a per-row menu, so the keyboard alone is enough. Drag and drop is not included. Deleting a page with subpages shows how many pages go and removes the pictures only they used.
- **Where small UI state lives**: expanded pages and the last opened page are kept per island in `localStorage` (`ml:tree:<islandId>`, `ml:lastPage:<islandId>`). They are conveniences only, so they are not part of a backup.
- **Daily limits are per island.** Today's new-card and review counts are read from the review log with the index `[islandId+ts]`, so each island has its own limit and the numbers in Settings are the default for all of them.
- **Progress**: the streak counts every island. Charts, heatmap, weak words and the study log follow the "This island / All islands" switch.
- **Backup format 2** adds the islands table. A format 1 backup still imports: all its data lands on the German island. Merging: islands are matched by id and the one with the newer `updatedAt` wins; an old backup's German island has `updatedAt` 0, so your current German island is never overwritten and never duplicated, and no rows are lost.

## Phase 8A: the old town

The single straight street is replaced by a small branching German old town built from the 3D kit in `public/models/kit/` (`kit_shared.glb`, `kit_german.glb`, `kit_german_rows.glb`, plus `kit_report.txt`). If the kit fails to load, the app falls back to the old procedural street.

**One file describes the town.** `src/world/layouts/german.ts` (typed by `layouts/types.ts`) holds the lane control points and widths, the plaza and squares, the special buildings (library, gate tower, passage house, pier), fixed props, door-step and facade rules, the island outline, the pier gap and the places the flood fill must reach. `KIT_SCALE` in `src/config.ts` (default 1.0) scales the kit models, the colliders and every lane offset together.

**How it is built** (`src/world/town/`):
- `lanes.ts` turns control points into arc-length curves. `generate.ts` places row houses edge to edge along each lane side (spacing is the footprint width, front face exactly at half the lane width, rotation follows the lane tangent), with a detached house at each end of a run, fillers (walls, hedges, fences) in the gaps, a boundary of visible walls, hedges, fences, quay walls and rocks around the island, then props and facade attachments. A seeded RNG keeps the town identical on every load and never puts the same house or wall color next to itself.
- `obb.ts`, `hash.ts` and `collide.ts` are the collision: every kit `Collider_*` box becomes an oriented box (any rotation, scaled by `KIT_SCALE`); the player is a circle that slides along them, found through a spatial hash. Boxes whose bottom is above head height (the arch of the passage house) do not block.
- `camera.ts` casts a padded sphere from the player toward the wanted camera spot against the 3D boxes. When blocked the camera moves closer (never below 2.2 m); if even that is blocked it tilts up.
- `validate.ts` checks that no two buildings overlap, every lane stays at least 2.4 m wide, every lane end is connected, the library door, market, quay and orchard are reachable (flood fill with the player circle) and the player cannot walk off the island. It runs in the tests and logs warnings in dev.
- `instancing.ts` batches the placements into instanced meshes that share the kit geometry; `materials.ts` keeps one material per name and wall/roof variant, so a theme change only recolors a few shared materials. `TownGround.tsx` generates the ground in code: a mask canvas (lane polylines with round joins plus the plaza disc) blends cobbles, herringbone and grass.

**Colors** come from the active theme (`kitWalls`, `kitRoofs`, `accents`, `water`, `cobble`, `grass`, `glow` in `src/themes/themes.ts`). Windows and lanterns glow through the emissive `glass_glow` material; only four real point lights follow the player.

**Debug:** press F2 for a top-down view of colliders, lane center lines and the player circle, plus a stats line (triangles, draw calls, colliders, fps).

**Check by hand**
1. Load the app: you start at the south end of the entrance lane, facing north. Walk to the plaza (fountain, herringbone, cafe tables).
2. Take the north lane to the library forecourt. The glowing circle shows "Press E". Enter, leave: you stand in front of the door.
3. Visit the west market square, walk under the arch of the passage house into the orchard, then the east quay and its pier.
4. Try to leave the island on every side. Walls, hedges, quay walls and pier rails stop you.
5. Orbit the camera next to a house: it moves closer or tilts up, never into the wall.
6. Switch island to a Japanese or Spanish island: the same town recolors without a reload; the library sign shows the island's building name.

## Phase 8B: first-person view and a steadier third-person camera

**First person.** Press `V`, or use the small button at the bottom-left of the town view, to switch between third and first person. The choice is stored in the browser (`localStorage`, key `mini-library.viewMode`), so it survives reloads, island switching and entering or leaving the library. It is deliberately not part of backups.

- The eye sits 1.5 m above the ground (`FP_EYE_HEIGHT`), 0.12 m ahead of the body centre (`FP_FORWARD`), with a 70° field of view and a 0.05 near plane. The character model is not subject to `KIT_SCALE`.
- Drag with the mouse to look. Pitch is clamped to ±80° (`FP_MAX_PITCH_DEG`). There is no pointer lock, and the mouse wheel does nothing in first person.
- WASD moves relative to the view direction. The body turns to face the view direction, so strafing with A or D does not turn it. Shift runs. Collision, the 0.45 m player radius, the "Press E" prompt and the island boundaries are unchanged.
- The body is not drawn, but its materials keep casting a shadow: their `colorWrite` and `depthWrite` are switched off while the shadow pass still sees the meshes. The walk animation keeps running.
- Switching modes eases over 0.25 s (`VIEW_BLEND_SECONDS`): the orbit distance collapses into the head and the field of view eases. With `prefers-reduced-motion` the switch is instant.
- Leaving the library puts the player in front of the door, facing south, in whichever mode was active.

All the pure maths (look direction, movement vector, pitch clamp, body facing, eye position, blend stepping) lives in `src/world/firstPerson.ts`; persistence lives in `src/world/viewMode.ts`.

**Third-person camera.** When a wall or arch is in the way the camera now (1) moves closer, down to `CAMERA_MIN_CLEAR`, then (2) tilts up by at most `CAMERA_MAX_RAISE_DEG` (55° in total), and (3) if that is still not enough, stays at the closest clear point on the best tilt tried instead of going top-down. Every correction is smoothed (`stepCamera`: quick when moving in, slower when moving out, and a separate rate for pitch), and a final clamp guarantees the smoothed pose is never inside a collider.

The `F2` debug overlay moved from the left to the right edge (below the vinyl player) to make room for the new button.

## Phase 9A-1: sailing between islands

Walk to the pulsing cyan circle at the end of the pier and press E to set sail. The old town is then fully unloaded (geometries, materials, textures, instances and colliders are disposed) and a 3D sea takes over. Only one town exists at a time. Choosing an island in the island panel is fast travel: it fades straight to that island's pier without sailing.

**Archipelago.** Each island row has an optional `slot` (0 to 7), assigned lazily, so no new database version was needed. Slot k sits on a ring of radius 240 m around the sea center at k times 45 degrees, rotated so its dock faces the center. German is slot 0, existing islands get the next free slots in order, and a new island takes the first free slot. Archived islands keep their slot but are not drawn. The ring holds 8 islands; with a full ring a new island (or an unarchive) may reuse an archived island's slot, and if none is free it shows "The archipelago has room for 8 islands. Archive or delete one to make room." Backups from before this phase get slots on import. When an incoming slot collides with a different local island, the incoming island takes the first free slot (`resolveImportSlots`, unit-tested).

**Sea.** The water is one ring-shaped mesh that follows the camera, with a small shader for waves, a distance gradient and moving highlights. Fog runs from 150 m to 900 m. Every non-archived island is a cheap proxy (under 3000 triangles, instanced houses and a tower in the theme colors, a pier, a glowing beacon, a name label that fades in within 120 m). A glowing ring on the water beyond each pier end is the dock zone: inside it, E docks. Shores are circle colliders; the boat slides along them and never beaches. Past 400 m speed drops and the boat is pushed back, with a "thick fog" hint, and 470 m is a hard limit.

**Boat.** W/S throttle (reverse is slower), A/D steer (turning grows with speed), Shift boosts, with momentum, drag and sideways drift damping. All numbers are in `BOAT` in `src/config.ts`. The chase camera orbits on drag, zooms on the wheel and slowly re-centers behind the boat. V switches to first person, same as in a town. The compass strip at the top shows direction and distance to each dock.

**Reload** always starts in the active island's town at its start point. F2 also works at sea (shore circles, dock zones, slot ring, boat, speed, triangles and draw calls).

Code lives in `src/sea/`. Pure logic (boat physics, shore sliding, soft boundary, slots, layout, mode state machine, compass, proxy budget, dispose helper) has unit tests; the 3D parts were checked in a browser.

## Phase 9B-2a: terrain elevation foundation

Towns can now have ground that is not flat. The German town does not use it: its terrain is the shared flat model (y is exactly 0 everywhere), every terrain code path is skipped for it, and its generated output (placed list, colliders, spawn, door, validation report) is byte-identical to Phase 9A-1.

**Height model** (`src/world/terrain/`). A layout may carry an optional `terrain` section, authored in world meters (the town scale is assumed to be 1). `groundHeight(x, z)`, `kind(x, z)`, `slope`, `normal` and `onStairs` come from one compiled model. Features are applied in this priority: stairs, then terraces, then lane profiles, then hills, then the base height. Stairs are a linear ramp from the bottom level to the top level (the steps themselves are only visual, treads sit at the ramp height of their middle). A terrace is a flat plateau whose edge is either a cliff (a 0.3 m band) or a smooth slope. Lane profiles follow a monotone curve along the lane and stay level across its width. Outside the island outline the ground drops to -3 m over 1.5 m, except under the walkable pier deck. Sea level is -0.35; ground below sea level plus 0.1 m is water and cannot be walked on.

**Walking.** The player's feet follow the ground with a critically damped smoothing of about 0.08 s (a respawn or teleport snaps instead). Steps up of more than 0.5 m, slopes steeper than 35 degrees (stairs excepted) and shore cells block movement, and a blocked move slides along the obstacle. Speed changes by at most 10 % on slopes. Colliders carry a height range, so a wall on a terrace above or below the player's feet is ignored. Placed items take `y: 'ground' | number` and `snap: 'terrace'`; the spawn circle, the library door and the exit use the terrain height. The pier deck stays at y = 0.

**Camera.** The pivot follows the smoothed feet height. The orbit ray is marched against the height field (0.2 m steps with bisection) in addition to the 3D box test, and the camera is kept at least 0.4 m above the ground. First person puts the eye 1.5 m above the feet.

**Mesh.** `TownGround` draws a terrain town as chunks of 16 m with a 1 m grid, or a 0.5 m grid near stairs, terraces, lane profiles and steep ground. The planner stays within 60,000 triangles by dropping the calmest fine chunks to the coarse grid. Chunk borders have small skirts so differing resolutions never show cracks. The shader keeps the road and grass mask and the theme colors, and turns steep ground into rock using two vertical projections, so cliffs and banks are never smeared top-down textures. Flat towns keep the original plane.

**Dev only.** `?layout=hilltest` (only in the dev server) loads a test island with four terraces, stairs between them, a cliff, a steep bank, a hill lookout and a quay. Its stairs and retaining walls are placeholder boxes with no colliders. F2 shows a height map with contours, stairs (yellow), cells the player cannot enter (red), and the player's y, ground y and feature kind.

**Validation.** `validateTown` checks a terrain town with a flood fill at 0.5 m cells (no walkable cell under water, every `mustReach` point reachable, nothing leaks out of the island), the stairs rise per step, and that every cliff terrace edge is closed by actually walking toward it.

## Phase 9B-2b: the East Asian hillside town

The Japanese theme ("Misty morning") now builds its own town: a harbor at the bottom of a hill and a library at the top. You land on the same pier as on the German island, cross the quay, and climb four flights of stone stairs (ten steps each, 1.8 m of rise per flight) west and north-west through terraced lanes of row houses to the library forecourt at 7.2 m. Three side branches leave the lane: an alley on the second terrace to a landing with the watch pavilion, a lookout with a torii on the third terrace, and a hidden garden behind the passage house on the first terrace (you walk through its arch; the garden is a dead end).

How it is built:
- `src/world/layouts/asia.ts` is data only: terrain (terrace rectangles, four stair flights that use the kit stair meshes, a hill behind), lanes, specials and scatter items. `layouts/index.ts` maps a layout id to its data. `hilltest.ts` (dev only, `?layout=hilltest`) now uses the Asia kit too.
- Every theme names its `layoutId` and `kitSet`. Only that set's GLB files are loaded, and `kit.dispose()` frees them when the island is left. The German island still loads `kit_shared`, `kit_german` and `kit_german_rows`; the Asian one loads `kit_shared`, `kit_asia_props`, `kit_asia` and `kit_asia_rows`. Each load is fresh, so one island can never free another one's meshes.
- `kitMetaAsia.ts` is the static contract table of the Asian kit; `kitMetaAsia.test.ts` re-reads the real GLB files and fails on any difference. Stair colliders in the GLBs are one box per step band plus two narrow side walls; the loader drops the step-band boxes (a box whose x range contains x = 0) and keeps the side walls, because the terrain height model is what you walk on.
- Retaining walls are generated along every terrace edge from the kit's wall sections (low where the ground is level or the cut is small, tall for a bigger cut). Side branches join their terraces through short link terraces at the same height; the generator leaves the wall open there.
- Rule-driven props: pots, hydrangea and ferns at doors, hanging paper lanterns, noren and awnings on shop fronts, lantern strings across the lane, utility poles about 10 m apart with a wire span stretched to fit between two poles at the same height, plane trees along the lane, ivy on retaining walls.
- Look fixes from 9B-2a: the ground next to a stair flight is cut steeply (`STAIR_SHOULDER`, 0.6 m); road material is never painted on ground steeper than `ROAD_MAX_SLOPE_DEG` (25); the dev placeholder stair dressing is gone; a validator rule checks that the ground under every house with a stone skirt stays inside the skirt window.
- Under the trees the third-person camera is held to `MAX_CAMERA_RISE` (4.5 m) above the player's feet when the layout has `canopy: true`.
- The sea silhouette of a hill island is taller (`proxyPeak` in the theme).

Tests: `npx vitest run` (the Asia layout must pass the town validator and the terrain audit, including terrace closure, reachability and skirt coverage).

## Phase 9A-2: uncharted island, theme blending at sea, silhouettes, sea polish

**Harbor fixes.** The Asian quay now has a wall section along its waterline, with a gap at the pier and rocks and bamboo beyond. The edge generator used to skip the quay because it treated the sloping ground at the shore as too uneven for a wall; quay chains now carry a `shore` flag that skips that flatness test (German is untouched, its ground is flat). A new audit rule checks, for every layout, that the ground under each walkable pier shape is within 0.05 m of the deck top (y = 0). A test makes a layout fail it on purpose.

**Uncharted island.** While fewer than eight islands are open, an uncharted island floats in the slot a new island would get (`unchartedSlot` in `src/sea/uncharted.ts` uses the same rule as `pickSlotForNew`, so the island you chart appears exactly there). It is a low grey silhouette wrapped in fog clouds with a pale pulsing beacon and a pale dock ring, and the compass lists it as "?" with its distance. Sail into its dock zone and press E ("Press E to chart this island"): the New island form (the same `NewIslandForm` the island panel uses) opens over the sea. The boat stops answering the keys while it is open. Esc or Cancel closes it and creates nothing. Confirm creates the island in that slot, keeps you at sea, and over two seconds (`UNCHARTED.revealSeconds`) the fog lifts and the island fades in with its theme colors; the compass then lists it by name and the uncharted island moves to the next free slot. Creating an island from the island panel while at sea gives the same reveal. Archiving or deleting an island from a full ring brings the uncharted island back; there is never more than one, and never one on top of an open island or outside the sea boundary. The form's state machine is `src/sea/chartFlow.ts` (closed, open, creating).

**Theme blending.** The sea sky (a gradient dome), fog colour and distances, hemisphere and sun light, and water tint follow the boat. Mid-archipelago the look is neutral (`NEUTRAL_SEA`). Within `SEA_BLEND.farM` (220 m) of an island's dock its theme starts to show and it is fully on inside `nearM` (60 m); the weights come from the three nearest islands only, and a clearly stronger island shadows weaker ones, so inside 60 m of a dock that island's look is exact and the weights stay continuous when the nearest island changes. Leaving an island works the same way in reverse, so the departure island's look fades with distance. The per-frame work is lerps into existing objects (`src/sea/blend.ts`, `SeaLook.tsx`): nothing is allocated and no shader is recompiled. Because the look at a dock is exactly the island theme, the dock fade lands in the town's theme without a jump. Active island changes no longer tint the sea.

**Silhouettes.** Themes have a `proxyStyle`: `german` (low green hill, tiny steep red roofs, tower with a long pointed roof), `asia` (tall hill cut into six terraces, wide houses under two stacked grey roofs, a three-tier pavilion on the summit, red lantern dots), `mediterranean` (a tall rocky cliff, about 55 stacked boxy houses in peach, yellow, pink and sky blue with terracotta tops, a church with a dome and bell tower on the cliff edge, a few dark cypresses) and `generic` (the plain island recoloured by the theme palette). Every style is instanced and stays under 3,000 triangles (tested). The name label still fades in within 120 m.

**Sea polish.** A foam wake trails the boat, spray rises at the bow at speed, sun glitter twinkles on the water and swings with the camera, eight distant birds circle above the islands (they stop while the smoothed frame time is above `SEA_FX.birdsMaxFrameMs`), compass entries slide and fade instead of popping, and when every dock is farther than `SEA_FX.compassArrowFarM` an arrow under the compass points at the nearest one. Each effect has a switch in `SEA_FX` in `config.ts`; spray, glitter and birds follow prefers-reduced-motion.

**Tests.** Unit: `uncharted.test.ts`, `chartFlow.test.ts`, `reveal.test.ts`, `blend.test.ts`, `proxystyle.test.ts`, `fx.test.ts`, `harbor.test.ts`. The Playwright scripts are not part of the archive.

## Small fix: quay wall at the pier

On a quay island the wall along the pier edge used to stop up to about 4 m short of the deck, because 2 m wall pieces overlapping the pier were skipped and nothing closed the leftover. The edge generator (`placeQuay` in `src/world/town/generate.ts`) now finds each walkable deck box that crosses the quay edge, runs full 2 m pieces up to the deck, and closes the remainder with one piece shortened by `Placed.stretch` (its collider is scaled too). Leftovers shorter than 0.15 m stay open. The wall ends 0.05 m from each deck edge, so the gap is the deck width plus 0.1 m. Edges without a pier still use the plain chain. The bollards in `german.ts` and `asia.ts` moved to the new wall ends. Tests: `harbor.test.ts`.

## Phase 10: advanced notes (library, 2D mode only)

The Notes tab gained callouts, links, a search palette, a night mode and per-page appearance. The 3D world is untouched.

Callouts are a custom BlockNote block with five variants (info, tip, warning, grammar rule, example), an emoji icon you can change, and rich text inside. The slash menu has "Callout", "Grammar rule" and "Example". The drag-handle menu offers "Turn into" and "Duplicate".

Typing "@" opens a menu of pages from the current island and words of the current island. The result is an inline chip that stores only the id of its target, so renaming a page or editing a word updates every chip. A deleted target shows a muted "deleted" chip. Clicking a page chip opens the page; clicking a word chip opens the word editor over the Notes tab. Each page ends with a collapsible "Linked from" list and the word editor has a "Mentioned in" list. Both come from an in-memory link index that Dexie hooks keep current.

Ctrl+K (Cmd+K on a Mac) opens the search palette from any library tab. It searches page titles and bodies, words (lemma, meaning, examples, tags) and actions. Matching ignores accents and case (uber finds über, strasse finds Straße) and supports prefixes. The scope toggle switches between this island and all islands. The index is built lazily in memory, updated incrementally, and never exported. After a backup import it is rebuilt.

Night mode is a set of CSS variables on `html[data-theme='night']`. The toggle in the top bar and in the palette cycles Light, Night and System; the choice is kept in localStorage under `ml:theme` and is not part of backups. An inline script in `index.html` sets the theme before the first paint. The 3D heads-up display keeps its light look in both modes. `src/notes/contrast.test.ts` checks that text pairs stay at 4.5:1 or better in both modes.

The "Aa" menu in the page header sets font (default, serif, mono), small text, full width and a table of contents. These are optional fields on the page row, so no new database version was needed, and defaults are stored as no field at all.

New islands now start with a theme that follows the language (ja, ko, zh: japan; it, es, fr, pt, el: mediterranean; de, nl, en: german; topic islands: the active island's theme) until the theme picker is touched.

### Phase 10 follow-up fixes

Search: a query that holds any character other than a letter, digit or space (for example `i++`, `C#`, `=>`, `a=b`) is searched as a literal, case- and accent-insensitive substring over titles, bodies, lemmas, meanings and extra text, and only the literal occurrences are highlighted in the list, the snippets and the preview. Ordinary word queries still match prefixes, except that a one-letter word must match a whole word. Search and highlight share one predicate, so nothing is highlighted that did not match.

Icons: the line icons live in `src/icons/` and are used through `<Icon name="search" />`. See `src/icons/README.md` for the source, the license note and how to swap the set. Emoji remain only where a person picks them (page icons, callout icons).

Top bar: the search, theme, Data and Exit buttons now have the same height, radius and hairline border as the tab pills.

Editor: link chips are inline elements that sit on the text baseline. The callout picker uses a six-column grid and opens upward when there is no room below. The editor has its own left gutter, so the block handles ("+" and the six dots) are inside its hover area; before, the editor had no padding and the handles sat outside it, which left a dead zone. Esc now closes an open block menu or "/" menu first instead of leaving the library.

## Phase 9C: the Italian cliff town, kit update, three fixes

**Italian town.** The `mediterranean` theme ("Bright noon") now builds `src/world/layouts/med.ts` from the kit set `kit_shared`, `kit_med_props`, `kit_med` and `kit_med_rows` (static contract table `kitMetaMed.ts`, checked against the real GLB files by `kitMetaMed.test.ts`). The player lands on the harbor promenade at y = 0 (the same pier as the other islands), climbs four flights of `med_stairs_m` (+1.8 m each) in a zig-zag, and reaches the library forecourt at y = 7.2. Side branches lead to the piazza with the church (terrace 2), the lookout with the pergola (terrace 3) and a hidden lemon garden behind the passage house (terrace 1). The island outline is the German one, because the sea uses a single island shape. The hill behind the library is a steep, unwalkable rock face dressed with cliff chunks; every other edge is closed by terrace walls, parapets, fences, plants and quay walls, and the far safety clamp stays.

**Generator additions.** All of them are opt-in, so the German and Asian towns keep their random sequences. `HousePools` can name the retaining wall pieces (`walls`), the lamp post (`lamp`), the wall palette size (`wallVariants`) and the rocks along the shore (`shoreRocks`). A scatter item, a special or the shore rocks can carry a seeded `scale` range (drawn from its own generator, `seed + 303`); the colliders scale with the piece, rocks stand with their low side buried, and `force: true` lets a sea stack stand in the shallows. `lineRules.strings` can pick the kit, its length and its height (bunting 4 m, laundry 3 m), and `lineRules.wallPanel` picks the panel on retaining walls (bougainvillea).

**Look.** Bright noon: saturated blue sky, almost no haze (fog far 110), a strong warm sun, a bright warm hemisphere light and a small glow on the lanterns only. Eight house wall colors are picked per house, terracotta roofs, and shutters in green, teal or deep blue picked per house (`Theme.shutters`). Promenade and forecourt squares use warm limestone (`ground.plaza`), lanes a terracotta tint.

**Kit update.** `kit_shared.glb` was replaced: rocks now have role `rock`, bush and grass tuft role `plant`, `bridge_flat` is walkable. Only role strings and one flag changed, and the generator reads the role only to tell buildings from props, so the German and Asian towns are unchanged. `kit_asia_props.glb` was not touched.

**Fixes.** (1) Geometry leak: sailing made the sea scene and the town kit race, because the canvas content is removed by a second renderer one tick after the page tree. The kit was freed while the boat mesh was still drawn, so the renderer uploaded its geometry again and never freed it (+4 geometries per trip). `kitRelease.ts` now frees a kit one tick after its last user is gone (`KitScope` in `World.tsx`). (2) The chip icon in notes sits within 1 px of the text center in every font and both themes. (3) A test ledger (`disposeAccounting.test.ts`) checks that repeated island visits return geometries and textures to baseline.

## Phase 9D: small fixes to the Italian town

Three opt-in generator options, switched on only in `src/world/layouts/med.ts`; the German and Asia towns generate the same placements and colliders as before.

- `decorOverlap: true` (layout): every attachable, free prop and landmark gets a world box from the kit meta (`src/world/town/decor.ts`). A new piece that would share space with an earlier one is rejected; wall attachables first try the next spots along the wall and stay inside their facade. Lamp posts, planters, stalls and other free props never stand in a 0.6 m side / 1.5 m end keep-out around a kit flight. A string's last 0.5 m at each end (where it touches a facade) is left out of its box. `Town.decor` counts rejected and moved pieces per kit.
- `lineRules.panelMode: 'flush'` and `slopeBushes`: a bougainvillea panel is mounted only on the face of a retaining wall that is tall enough to carry it and stands over level terrace or lane ground. It is turned along the wall normal, 0.02 m off the collider face, with its base on the ground. A wall face that looks at a slope gets a clump of bougainvillea and oleander bushes instead (half the panel chance), set 0.1 m into the ground. Scatter entries accept `sink` for the same embedding.
- `houses.groundMode: 'min-ends'`: fillers, island-edge pieces and terrace walls stand at the lowest ground under their two ends and middle. A filler whose ends differ by more than 0.25 m is moved along the lane; a terrace wall is split into two half-length pieces; a scatter piece that cannot stand level is skipped and listed in `skipped`.

`validateTown` checks the three rules for layouts that enable them (decor overlap and stair openings, fence and wall ground within 0.25 m, panel plane within 0.05 m of a wall face).

## Phase 14: facade slots, closed lookout, rim rule

Three opt-in additions, switched on only in `src/world/layouts/med.ts`; the German and Asia towns generate the same placements and colliders as before (compared against the Phase 13 build).

- `facadeSlots` (layout) and `AttachRule.slot`: a table `FACADE_SLOTS` (`src/world/town/facadeSlots.ts`) lists, per Italian house model, where each attachable fits: iron balconies at upper windows and upper doors, awnings over ground windows and doors, wall lanterns beside doors (at two heights so an awning can hang above), hanging signs and plaques on blank wall. The generator picks a slot of the house's own model, starting at a random one, and still runs the decor overlap check, so a slot is skipped when something else already stands there. The table is not hand-written: `src/world/town/facadeDerive.ts` reads the GLB meshes (windows are the gaps between shutters in one row, doors are the door material, slots that hit a `HOUSE_FRONT` porch box are dropped) and `facadeSlots.test.ts` regenerates it from the real files and fails when the committed table differs, and checks the facade shares (balconies, awnings, lanterns, signs, plaques).
- Scatter `fit: 'shrink'`: a wall piece that cannot stand level is retried shortened (stretch 0.9 down to 0.4) and slid along its length. The two lookout parapets at x 7 and 17 are now placed as half-length pieces, so the parapet line runs from x 7 to 17 without a gap (`lookout.test.ts`, which also walks a probe along the whole rim).
- `edgeRule: true` (layout) turns on a `validateTown` rule (`src/world/town/rimWalk.ts`): along the rim of every terrace that does not have a slope edge, wherever the ground outside is more than 0.6 m lower, a wall, fence, cliff piece or the side of a flight has to stand within 0.75 m of the rim point. Stairs, lanes and a linked terrace of the same height are exits and are skipped.

## Phase 15: more charts in the Progress tab

The Progress tab now has two sections of charts besides the existing tiles, weak words and study log. Everything is hand-drawn SVG (no chart library), follows the island / "All islands" toggle (the streak stays global), and works in light and Night mode. Every chart has a visible text summary, a "Show as table" button, hover labels that also appear on keyboard focus (Tab to a bar, point or segment), and an empty-state message when there is too little data. Nothing animates, so reduced-motion settings are respected.

- **Vocabulary growth**: cumulative words over time from each word's `createdAt`, with a 3 months / 12 months / All switch and tiles for total words, added this week and added this month. The table lists one row per week when the range is long.
- **New words per week**: the last 12 weeks, the current week in ochre, and a dashed line at the average of the 11 completed weeks. Weeks start on Monday; change `WEEK_START` in `src/tracker/progress/weeks.ts` (0 = Monday, 6 = Sunday).
- **Retention**: per week, the share of scheduled answers on cards that were in the Review state (not new, learning or relearning) and were rated Hard, Good or Easy. A week with fewer than 20 such answers is left as a gap (`MIN_ANSWERS`). The dashed line is the desired retention from Review settings. Free-practice answers are not counted. The tile shows the last 30 days.
- **Distribution**: stacked horizontal bars with counts and percentages. By status (new, learning, young = stability under 21 days, mature = 21 days or more, suspended; a word is judged by its weakest review card), by type, by level and, only for packs with articles (German), by article. Topic islands show status and the 10 most used tags instead. "All islands" merges categories and shows only those that apply.
- **Upcoming reviews**: cards due in each of the next 14 days (today first), with overdue cards as a separate first bar and a "due tomorrow" tile. Days follow the rollover hour. New and suspended cards are not counted.
- **Total study time**: hours from stored review durations plus logged minutes, and the logged minutes per category.
- **Study calendar**: now 53 week columns, so it always covers the last 12 months, with month labels, weekday labels and the existing legend. Cells shrink to fit the width instead of scrolling.

The maths lives in plain modules next to the tab (`growth.ts`, `weeks.ts`, `retention.ts`, `distribution.ts`, `upcoming.ts`, `studyTime.ts`, combined and memoized in `insights.ts`) and is covered by unit tests with fixed dates, including Monday weeks, the rollover hour, daylight-saving weeks and a guard that 2000 words plus 20000 review rows compute in under 150 ms. Days are bucketed by local day key, not by 24-hour arithmetic. The loader reads reviews through the `[islandId+ts]` index and only keeps the small rows the charts need.

### Demo data (development only)

Run `npm run dev`, then open `http://localhost:5173/?seed=progress-demo`. This adds an island called "Demo" (Italian, about 150 words of mixed types and levels with some suspended, cards in every state, about 90 days of review history with a few quiet gaps, and study log entries) and makes it the active island. It runs once; if an island named "Demo" exists it does nothing. It only works on the dev server: the code is imported behind `import.meta.env.DEV`, so production builds do not contain it. The Demo island is an ordinary island: it is included in backups and you delete it the usual way (island panel, typed confirmation). It never touches another island's data.
