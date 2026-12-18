# draftline-deep-water

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Rheinma/draftline-deep-water/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Rheinma/draftline-deep-water/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**DRAFTLINE — big ships need deep water.** Every ship attacks only while the tide covers its draft, and the next three tides are always on show. Launching a Leviathan Hulk is a plan, not a gamble — and dropping the tide grounds the enemy's heavy fleet in the mud, along with yours.

## How to play

Sink the enemy Harbor to 0 before yours falls. You have three docks, a 24-card deck (12 unique cards ×2), and coins that ramp 2 → 6.

- **Tide** cycles 3-4-5-4-3-2-1-2 in the open; the forecast for the next three rounds sits in the left rail.
- **Draft ≋** is how deep the water must be. At the end of your turn each afloat ship (draft ≤ tide) hits the ship opposite it, or the enemy Harbor if that dock is empty. A deeper ship sits **GROUNDED** — tilted in the mud, dealing nothing, still attackable.
- **Spells bend the whole round**: Tide Up/Down (±2) float or ground *both* fleets; Storm deals 2 to every draft-4+ ship; Repair restores 3 hull or Harbor.
- The enemy Harbor starts at 23 and gets a bonus coin: second-player compensation, tuned by simulation (below).
- **Click** a card, then a dock · **1-8** select · **A/S/D** deploy · **Space** end turn · **H** help · **M** mute.

## What's inside

- `game/src/rules.js` — pure rules engine (no DOM): deploy, tide spells, storm, repair, fatigue when a deck runs dry.
- `game/src/ai.js` — the harbourmaster AI scores every play against the public forecast and holds heavy hulls back when they would sit in the mud.
- `game/src/render.js` — procedural ships, waterlines and mud; grounded/afloat read by tilt + waterline + label, never colour alone.
- `game/src/audio.js` — synthesised WebAudio: waves, thocks, harbour booms. No audio files, no assets, no network; classic scripts, plays from `file://`.
- `tools/simulate.mjs` — AI-vs-AI balance through the exact shipped rules: 4,000 games, first player 53.9%, average 13.6 rounds, every card played, no draws.
- `tools/screenshot.mjs` + `game/src/debug.js` — screenshots are real states reached by AI-vs-AI play (`?shot=cover|title|win|lose`), nothing hand-placed.
- `tools/validate.mjs` — structure, offline, screenshot-spec and balance gates.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or just open game/index.html in a desktop browser
node tools/simulate.mjs 2000
node tools/validate.mjs
```

One difficulty, no deck building — the depth is in reading the forecast three rounds out.
