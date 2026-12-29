# Saltlight

Turn-based tactics in the browser, phones first. Read `README.md` for how it is built.

- Everything in the repository is in English: code, comments, tests, documents. The game itself speaks English and Polish.
- Texts of the game are written in English in the code, through `t()`, `many()` or `told()` (`src/core/lang.ts`), and every one needs its Polish line in `src/lang`. The compiler and `tests/lang.test.ts` find those without one. Polish words are longer: `e2e/polish.spec.ts` sees to it that pages still fit. In English nobody says whether Juno is a woman or a man, so the Polish lines of Juno do not say it either.
- The game is original. Do not bring in names, characters, creatures, stories, art or music of other games.
- `src/game` must not import from `src/render` or `src/ui`, except types. Rules never change a battle they were given: `run()` copies first.
- A rule that the player must know about has to be visible before the turn ends (red cells, numbers, rings). No hidden dice.
- New or changed missions: letters are explained in `src/game/setup.ts`. New ones go to the end of `ALL_MISSIONS`, because the place in that list decides which creatures come up where. Boards are 7 wide and at most 11 high. On a ship (`heel`), a gap in the side has to be water on the map, because outside the board there is a rail. Run `scripts/measure.ts` before and after.
- What one mission leaves for another stands in `src/game/helps.ts`. It only helps, can be pointed at on the board, says on the chart what it does before it has been won (`text`) and after a defeat where it can be had (`way`), and wins no dare by itself: `scripts/helps.ts` measures with and without. One that makes a dare harder stays away from it (`HINDERS`). Moving a cell on the map of such a mission may need a change there; `tests/helps.test.ts` finds it.
- After a change of the rules `tests/riddles.test.ts` says which riddles are broken. `scripts/riddles.ts` finds every way to solve one: it should have few. A riddle may use only what the player has met by the mission in `after`. The riddles of the day are in `src/game/days.ts`; `tests/today.test.ts` plays all of them, and any change of a list changes which board a date gets.
- A new creature needs a line in `NOTES`, a figure with three faces (at rest, about to strike, hit) in `src/render/figures`, and a sound. A new person needs a look, a letter in `setup.ts` and `watch.ts`, and a lantern (`LANTERNS` in `materials.ts`). The compiler finds most of it.
- The style is a drawn film: ink lines, few flat tones, clear faces. People face the player between orders. Places are in `scenery.ts`, charts and films are SVG.
- Buttons are at least 44 px high. Check 320×568, 390×844 and 740×360, and for a tablet 800×1280 and 1280×800.
- What comes out of a saved game or a code can be written by anybody, and the address of the game is shared with other pages. It is read by `src/store.ts` and `src/game/whole.ts`, which take only whole numbers and known names: a new field of a `Battle` has to be read there, or it is gone after a reload (`tests/whole.test.ts` finds it). Into a page it goes through `t()` or `safe()` (`src/core/html.ts`), and marks within a sentence through `html()`.
- Every page is laid out for a phone. On anything larger `src/size.ts` enlarges `#app` (class `large`), and so it does on a phone with "Desktop site" on, where Chrome gives a page of 980 px. So sizes from the browser (`clientX`, `getBoundingClientRect`) go through `own()`, and `vh`, `vw` and `vmax` in the styles through `var(--vh, 1vh)` and the like.
- Fonts are wider on CI and on some phones than on a Mac. Texts may take one line more than you see: the board gives way to the panel, pages scroll, and the way out of a page stays in sight.
- `public/manifest.webmanifest` and `manifest.pl.webmanifest` differ only in words (`tests/offline.test.ts`). The icons come from `scripts/icons.mjs`.
- No downloaded art, fonts or sounds. No billing, no servers.
- Before a pull request: `npm test`, `npm run build`, `npm run e2e`, and look at the result.
