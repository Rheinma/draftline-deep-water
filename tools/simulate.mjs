// Balance simulation: AI vs AI over the exact rules the browser game uses.
// Usage: node tools/simulate.mjs [games] [seedBase]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../game/src/rules.js');
const ai = require('../game/src/ai.js');
const { CARDS } = require('../game/src/cards.js');

const games = Number(process.argv[2] || 2000);
const seedBase = Number(process.argv[3] || 1000);
let wins = [0, 0], draws = 0, totalRounds = 0, maxRounds = 0;
const played = {}, drawn = {};
for (const c of CARDS) { played[c.id] = 0; drawn[c.id] = 0; }

for (let g = 0; g < games; g++) {
  const state = rules.newGame(seedBase + g);
  const rng = rules.mulberry32(seedBase * 7 + g);
  let guard = 0;
  while (state.winner === null && guard++ < 400) {
    const who = rules.activePlayer(state);
    let action;
    let inner = 0;
    while (state.winner === null && (action = ai.aiNextAction(state, who, rng)) && inner++ < 12) {
      const cardId = state.players[who].hand[action.handIndex];
      if (!rules.playCard(state, who, action)) break;
      played[cardId]++;
    }
    rules.endTurn(state);
  }
  if (state.winner === 'draw') draws++;
  else wins[state.winner]++;
  const rounds = rules.roundOf(state);
  totalRounds += rounds;
  maxRounds = Math.max(maxRounds, rounds);
}

console.log(`games=${games} firstPlayerWin=${(100 * wins[0] / games).toFixed(1)}% secondPlayerWin=${(100 * wins[1] / games).toFixed(1)}% draws=${draws}`);
console.log(`avgRounds=${(totalRounds / games).toFixed(1)} maxRounds=${maxRounds}`);
for (const c of CARDS) console.log(`played ${c.id}: ${(played[c.id] / games).toFixed(2)}/game`);
const p1 = wins[0] / games, avg = totalRounds / games;
const ok = p1 >= 0.42 && p1 <= 0.58 && avg >= 6 && avg <= 16 && draws / games < 0.05;
console.log(ok ? 'BALANCE OK' : 'BALANCE NEEDS TUNING');
process.exit(ok ? 0 : 1);
