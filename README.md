# Saltlight

A turn-based tactical survival horror game for the browser, made for phones first.

The lighthouse on Varn Skerry has gone out. The crew of the salvage tug *Petrel* goes ashore to find
out why, and meets what the salt has made of the sea. In the dark the creatures wear a hard crust.
Bring light, and it breaks.

**Play: https://sebastiangolian.github.io/saltlight/** (on a phone, tap Install)

In English and in Polish: the game follows the language of the phone, and the title page and the settings change it.
Gra jest też po polsku.

| | | |
| --- | --- | --- |
| ![The cover, with the crew on the pier](docs/pictures/cover.jpg) | ![A talk before a mission](docs/pictures/talk.jpg) | ![The chart of the island](docs/pictures/chart.jpg) |
| ![A fight in the garden of the keeper](docs/pictures/battle.jpg) | ![Creatures around the bell that has to be guarded](docs/pictures/guard.jpg) | ![Number Nine, the pump that walks](docs/pictures/boss.jpg) |
| ![The first sight of The Undertow, over the shoulders of the crew](docs/pictures/meeting.jpg) | ![A film: the salt comes off the choir](docs/pictures/film.jpg) | ![The chart of the sea bed](docs/pictures/seabed.jpg) |
| ![The deck of the Petrel tilts, and arrows show who will slide](docs/pictures/deck.jpg) | ![The lightship, dark for the first time in fifty years](docs/pictures/ship.jpg) | ![The chart of the way home](docs/pictures/homeward.jpg) |
| ![A riddle: five creatures, one turn](docs/pictures/riddle.jpg) | ![The list of riddles, with the one for today](docs/pictures/riddles.jpg) | ![The boat house, almost a home](docs/pictures/home.jpg) |

An original game: its world, story, characters, creatures, pictures, sounds and music were made for it.

## How to play

Each turn everybody can move once and act once, in any order. Then the creatures do exactly what
they showed: red, hatched cells will be hit, and the number above a person is the health they would lose.

- **Tap** a person, then a blue cell to walk or a creature to attack. The first tap shows what will happen, the second one does it.
- **Light** decides damage. A creature in the dark takes half. The board marks it with ½ as soon as somebody looks at it or can reach it with the attack in hand. Lamps, flares, fire and the lanterns of the crew light the cells around them.
- **Push and pull.** Water drowns creatures, spikes hurt, and a pushed creature takes its attack along, so it can hit its own.
- **A Gaff** goes after one person and not after a cell. A red cross marks the cells on which it would still hit them: hide behind something, a creature will do.
- **Something to guard**, such as a bell or a stove, cannot step aside. In three missions most creatures come for it.
- **Brine** carries the arc welder to everyone in the pool. Barrels explode in chains.
- **Where the sea rises** it takes a row at the end of a turn. Creatures drown, people are thrown up the board for 2 health, or 3 over a wall or a thing.
- **Creatures that never strike** go into the water by themselves once there is nobody left for them to look after.
- **On a ship the deck tilts** every few turns. Everybody slides one cell, and whatever is round rolls on. Where the rail is missing, the sea is open.
- **An Eel** holds on to whoever it bites. They cannot walk until it is dead or pushed away.
- **Purple rings** show where something comes up. Stand there to keep it down, for 1 health.
- **Yellow arrows** show where somebody will be thrown or dragged, by you or by the creatures.
- Moves can be undone. One whole turn in a mission can be taken back. After a defeat one can choose which of the last five, also when the page was closed in between.
- **Not sure what to do?** The light bulb says in one sentence what matters most on the board now and who can do something about it, and lights up the two. Which move it is, you find yourself. Ask as often as the board changes. On Calm a button beside it shows the whole move, once a turn, and nothing happens without your yes. Not on Grim, and not in the watches and riddles.
- **How dark the night is** (Calm, Steady, Grim) can be changed in the settings at any time. Stars won on Grim shine cold. From the ninth mission on, Steady has boards of its own: tougher creatures, some that wait in other places or come sooner, great ones that strike once more in their second half, and in The Cisterns a narrower way up.

Three chapters with twenty-three missions and seven side missions, five people and a boy, five bosses, 33 upgrades and three difficulties. After
the first boss there is an endless night watch, with something to choose after every fifth turn (after the way home also on the deck of the Petrel), and every day a watch that is the same for everybody. Twenty-four riddles
are small boards where nothing may be left standing after a single turn. Every day there is one more, the same for everybody,
easy on Mondays and hard on Sundays. A notebook keeps what is
known about the creatures, every talk and film to see again, and twelve tricks to try. From the fifth mission on the chart offers dares, such as
without lighting a lamp or with the last blow by Juno: a harder way to win, for a little more salvage. Nobody has to take one. Missions remember each other: what is won in one place, above all in those nobody has to go to, waits on the board of another, such as sandbags, a raft or a pot of tea. After a defeat somebody says where something lies that would have helped, and the chart shows the way. Whoever begins a mission again without having won it hears in one sentence what works there, with a frame around what it is about, but not on Grim and not with a dare. The charts show how the story stands: the brine draws back from the island, and the sea comes home over its bed. Salvage that is left in the second chapter makes the boat house a home. After some missions two people sit by the fire in the camp and talk about what they have just been through together; nobody has to listen. The game saves itself after every move, can be installed (a button on the title page asks the browser, on an iPhone it shows the way) and works offline. An installed game that stays open for days takes a new version the next time the title page comes up. Settings has a
code that carries it to another device, without any server.

On a computer: mouse, or the keyboard: `1`–`4` people, arrows and `Space` to point at a cell, `Q` `W` `E` attacks,
`Enter` confirm or end the turn, `U` undo, `H` a hint, `Esc` back or pause.

On a phone, the back button goes one step back and never out of a battle. The screen stays on while a turn is being
thought over, and the game draws fewer pictures then, to spare the battery.

## How it is made

TypeScript and [Three.js](https://threejs.org/), without a game engine, downloaded art or recordings.

| Folder | What is in it |
|---|---|
| `src/core` | Cells, directions, seeded random numbers |
| `src/game` | The rules, missions and campaign. No screen, no Three.js |
| `src/render` | The scene, drawn like an animated film: clear ink lines and a few flat tones. People and creatures are cut-out figures (`figures/`): SVG drawings of heads, arms and claws that turn around their joints. Houses and rocks are solid, with lines, bricks and tiles drawn on them |
| `src/lang` | The game in Polish. The English sentences in the code are the keys |
| `src/audio` | Synthesiser: effects and music that writes itself |
| `src/ui` | Display, pages and icons in HTML and CSS, the charts and the films in SVG |
| `src/play.ts` | Turns taps into commands, and events into animations |
| `src/game/thinker.ts` | Finds a good order. The light bulb asks it, and so do the players of the tests. `src/hint.ts` makes a hint of it that gives neither the attack nor the cell away, `src/idea.ts` says all of it, for Calm |
| `src/game/sense.ts` | What counts only for the light bulb, so that no move it shows is wasted or leads away from the goal |
| `src/game/bold.ts` | What a dare changes for the light bulb, and when a dare is out of reach |
| `src/reel.ts` | The last blow of a won battle once more, slowly and from close by. `src/game/moment.ts` picks it |
| `tests` | Tests of the rules, and a bot that plays |
| `e2e` | Browser tests on phone screens |

The rules take a battle and a command and return a new battle and a list of events. Nothing is changed in
place, so the preview of an attack is the attack itself on a copy, and undo is the battle from before. The
light on the ground is worked out from the same lamps as the damage: what looks lit is lit.

## Development

```sh
npm install
npm run dev      # add -- --host to open it on a phone in the same network
npm test
npm run build
npm run e2e      # needs the build and `npx playwright install chromium`
E2E_BROWSER=webkit npm run e2e   # the same in the engine of the iPhone
npx vite-node scripts/measure.ts 5 choir   # how players of different care do in a mission
npx vite-node scripts/shown.ts 5 choir calm # how far one gets with the moves of the light bulb, and how much of the danger arrives
npx vite-node scripts/dares.ts 5 choir     # how hard its dares are, and whether they are won without trying
npx vite-node scripts/helps.ts 5 toll      # what the helps from other missions are worth there
npx vite-node scripts/advice.ts 24 boilers  # whether what the crew says to whoever tries again helps somebody in a hurry
npx vite-node scripts/riddles.ts bath      # every way to solve a riddle, and among how many tries
npx vite-node scripts/days.ts 1 60 days.txt   # looks for new boards for the riddle of the day
```

A pull request runs all tests. A merge to `main` publishes the game to GitHub Pages.
