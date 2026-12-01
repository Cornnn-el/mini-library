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
