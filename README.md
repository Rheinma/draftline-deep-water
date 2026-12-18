# draftline-deep-water

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Rheinma/draftline-deep-water/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Rheinma/draftline-deep-water/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

**DRAFTLINE — big ships need deep water.** Every ship attacks only while the tide covers its draft, and the next three tides are always on show. Launching a Leviathan Hulk is a plan, not a gamble — and dropping the tide grounds the enemy's heavy fleet in the mud, along with yours.

## How to play

Sink the enemy Harbor to 0 before yours falls. You have three docks, a 24-card deck (12 unique cards ×2), and coins that ramp 2 → 6. Pick one of three voyages on the title screen:

- **Harbourmaster** — standard chart, tide 3-4-5-4-3-2-1-2, enemy Harbor 23.
- **Shoal Raiders** — spring-ebb ambush, tide 2-1-2-4-5-3-2-3, enemy Harbor 24, a shallow-water deck heavy on Tide Down.
- **Grand Armada** — king-tide swell, tide 3-4-5-4-4-3-2-3, enemy Harbor 19, a dreadnought deck with Pilots and Tide Up.

- **Draft ≋** is how deep the water must be. At the end of your turn each afloat ship (draft ≤ tide) hits the ship opposite it, or the enemy Harbor if that dock is empty. A deeper ship sits **GROUNDED** — tilted in the mud, dealing nothing, still attackable. All docks full? **Refit**: deploy over your own grounded ship.
- **Traits**: SCOUT draws at tide ≤ 2 · PILOT neighbours need -1 draft · RAM +2⚔ vs grounded ships · SHOAL +1⚔ at tide ≤ 2 · BULWARK +2 Harbor when deployed afloat · REFLOAT +2⚔ when rising water lifts it · WAKE splashes 2 into the Harbor through a blocker.
- **Spells bend two turns**: Tide Up/Down (±2) float or ground *both* fleets for your attack and the reply; Storm deals 2 to every draft-4+ ship; Repair restores 3 hull or Harbor.
- **Click** a card, then a dock · **1-8** select · **A/S/D** deploy · **Space** end turn · **H** help · **M** mute.

## What's inside

- `game/src/rules.js` — pure rules engine (no DOM): voyages, traits, refit, two-turn tide spells, storm, repair, fatigue when a deck runs dry.
- `game/src/ai.js` — the harbourmaster AI scores every play against the public forecast, the foe reply at the shifted tide, and trait timing.
- `game/src/render.js` — procedural ships with draft-class silhouettes, waterlines and mud; grounded/afloat read by tilt + waterline + label, never colour alone.
- `game/src/audio.js` — synthesised WebAudio: waves, thocks, harbour booms. No audio files, no assets, no network; classic scripts, plays from `file://`.
- `tools/simulate.mjs` — AI-vs-AI balance through the exact shipped rules, 4,000 games per voyage: Harbourmaster first player 51.1% (avg 10.9 rounds), Shoal Raiders 55.6% (12.2), Grand Armada 45.6% (8.4), no draws, every card played by both sides.
- `tools/screenshot.mjs` + `game/src/debug.js` — screenshots are real states reached by AI-vs-AI play (`?shot=cover|surge|title|win`), camera never flipped, nothing hand-placed.
- `tools/validate.mjs` — structure, offline, screenshot-spec, clean-language, dossier-size and balance gates.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
# or just open game/index.html in a desktop browser
node tools/simulate.mjs 4000 1000
node tools/validate.mjs
```

No deck building — the depth is in reading the forecast three rounds out.
