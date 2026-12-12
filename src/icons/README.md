# Icons

The line icons in `svg/` come from the Notion-style set at notionicons.so, delivered to this project as `icons.tar`.
Four icons were not in that set and were drawn here in the same style (24 px grid, 1.25 stroke, round caps and joins):
`check`, `chevron-left`, `chevron-up` and `more`.

**The license of the set must be checked before the app is published.** Until then, treat the icons as a development placeholder.

## How they are used

`<Icon name="search" size={16} />` from `Icon.tsx`. `registry.ts` imports every file as a raw string, so the names are typed,
and `normalizeSvg` rewrites fixed colours to `currentColor` when an icon is first used. Icons therefore follow the text colour in light and night mode.

## Swapping the set

Replace the files in `svg/` and keep their names, or change the imports in `registry.ts`. Each file should have a 24x24 viewBox and stroke-only paths;
another viewBox is scaled to 24 automatically. `registry.test.ts` fails if an icon keeps a fixed colour after conversion.
