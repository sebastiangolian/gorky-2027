# Saltlight

Turn-based tactics in the browser, phones first. Read `README.md` for how it is built.

- Everything in the repository is in English: code, comments, text of the game, tests, documents.
- The game is original. Do not bring in names, characters, creatures, stories, art or music of other games.
- `src/game` must not import from `src/render` or `src/ui`, except types. Rules never change a battle they were given: `run()` copies first.
- A rule that the player must know about has to be visible before the turn ends (red cells, numbers, rings). No hidden dice.
- New or changed missions: letters are explained in `src/game/setup.ts`. Boards are 7 wide and at most 11 high. Run `scripts/measure.ts` before and after.
- Buttons are at least 44 px high. Check 320×568, 390×844 and 740×360.
- Fonts are wider on CI and on some phones than on a Mac. Texts may take one line more than you see: the board gives way to the panel, pages scroll, and the way out of a page stays in sight.
- No downloaded art, fonts or sounds. No billing, no servers.
- Before a pull request: `npm test`, `npm run build`, `npm run e2e`, and look at the result.
