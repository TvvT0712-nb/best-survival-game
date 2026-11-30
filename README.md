[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/TvvT0712-nb/best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/TvvT0712-nb/best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

# Emberfall Vale — a survival game

You are **Wren**, a ranger shipwrecked on a pine island. Survive five days,
build the **Signal Beacon**, light it before dawn of **Day 6**, and the rescue
boat finds you. Wolves hunt at night and fear firelight; boars charge by day;
hunger never sleeps.

## How to play

- **WASD / arrows** — move, **Shift** — sprint
- **Mouse** — aim; **click** to chop, mine, gather and fight
- **E** — gather whatever is close by
- **C** — crafting (campfire, torch, stone axe, spear, bandage, cooked meat, palisade wall, beacon)
- **1–6** — equip axe / spear / torch, eat berries / cooked meat, use a bandage
- **M** — mute, **P** — pause, **R** — restart after the run ends

## The survival loop

Gather wood, stone, berries and flax → craft tools and a campfire → cook meat
and heal → hold the night against gloomwolves → raise the beacon and survive
to dawn of Day 6. Days last 75 seconds, nights 45; rain dims the firelight
and the wolves grow bolder as the days pass.

## What is in this repo

- `game/` — the whole game as static files: `index.html` plus one module per
  job (`world.js` generation, `survival.js` simulation, `crafting.js` recipes,
  `render.js` canvas art and HUD, `audio.js` synthesised sound, `input.js`,
  `shots.js` screenshot staging). No libraries, no network requests, no assets
  — every pixel and sound is drawn or synthesised by this code.
- `main.ts` — the make.fun entrypoint: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json`.
- `screenshots/` — three real renders of the game running in a browser.
- `tests/` — `node --test` suite for the simulation (world generation,
  crafting, hunger, combat, day/night, win/lose).

## Run it

```sh
node serve.ts          # then open http://localhost:8080
node --test tests/survival.test.mjs
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Built for the make.fun competition
[best-survival-game-20261130-2200](https://make.fun/bounty/best-survival-game-20261130-2200)
("Make the best survival game"). Original idea, art, sounds and names — no
commercial game was copied. MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=kwj3kjn3&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
