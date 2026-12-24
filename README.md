# Lantern Vale

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/m668689/lantern-vale/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/m668689/lantern-vale/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

An open-world lantern errand for the make.fun best-open-world-game bounty
(best-open-world-game-20261224-0000). One dusk valley — village, lake,
forest, cliffs, ruins and coast — crossed on foot, on horseback and by
boat, carrying lantern oil to a lighthouse and lighting three beacons
before dark.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts        # then open http://localhost:8080/
```

No build step, no network, no assets — plain canvas ES modules with
procedural WebAudio. Everything you see is drawn by code.

## The vale

- **A 3600×2600 open world** with nine named landmarks: Emberwick
  Village, Mirrormere lake, Gullspire Light, Windmill Hill, Whisperwood,
  the Stone Ruins, the Falls of Aurel, the Isle Shrine and the Marsh
  Coast — joined by a road network, three bridges and a boat dock.
- **A four-stage quest**: take lantern oil from Elder Mara, ride the
  Lakeshore Road to Keeper Odile, light the beacons of Windmill Hill,
  the Stone Ruins and the Isle Shrine (that one wants a boat), then get
  home before dark. The golden route, quest tracker, minimap and full
  valley map (M) always show where the errand leads.
- **Three ways to travel**: on foot (sprint with stamina), on Bramble
  the horse (twice as fast, dust on the road), and rowing Wren's boat
  across Mirrormere. Water, houses, trees and cliffs block you; bridges
  carry you.
- **People and pickings**: six villagers to talk to, 24 star shards
  hidden across every biome, fireflies, a deepening dusk, and a rating
  at the end based on time and shards.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | walk |
| Mouse click | walk to a spot |
| Shift | sprint (stamina) |
| E | talk / mount / row / light a beacon |
| M or Tab | valley map |
| H | help |
| P / Esc | pause |
| N | mute |

## Layout

- `game/` — the playable game (`index.html` + `src/` ES modules:
  config, random, world, render, input, audio, shots, main)
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit library, unchanged
- `tests/world.test.mjs` — Node logic tests (`node --test tests/world.test.mjs`),
  including an autopilot that walks the whole quest
- `screenshots/` — four real renders of the game
- `shots.json` — the `?shot=` scene behind each screenshot

MIT licensed. Original world, art, names and sounds, built for this bounty.
