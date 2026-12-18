// Balance simulation: AI vs AI over the exact rules the browser game uses,
// for all three voyages. Usage: node tools/simulate.mjs [games] [seedBase]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const rules = require('../game/src/rules.js');
const ai = require('../game/src/ai.js');
const { CARDS } = require('../game/src/cards.js');

const games = Number(process.argv[2] || 4000);
const seedBase = Number(process.argv[3] || 1000);
let allOk = true;

for (const voyage of rules.VOYAGES) {
  let wins = [0, 0], draws = 0, totalRounds = 0, maxRounds = 0;
  const played = {}, playedBy = [{}, {}];
  for (const c of CARDS) { played[c.id] = 0; playedBy[0][c.id] = 0; playedBy[1][c.id] = 0; }
  for (let g = 0; g < games; g++) {
    const state = rules.newGame(seedBase + g, voyage.id);
    const rng = rules.mulberry32(seedBase * 7 + g);
    let guard = 0;
    while (state.winner === null && guard++ < 400) {
      const who = rules.activePlayer(state);
      let action, inner = 0;
      while (state.winner === null && (action = ai.aiNextAction(state, who, rng)) && inner++ < 12) {
        const cardId = state.players[who].hand[action.handIndex];
        if (!rules.playCard(state, who, action)) break;
        played[cardId]++; playedBy[who][cardId]++;
      }
      rules.endTurn(state);
    }
    if (state.winner === 'draw') draws++; else wins[state.winner]++;
    const rounds = rules.roundOf(state);
    totalRounds += rounds; maxRounds = Math.max(maxRounds, rounds);
  }
  const p1 = wins[0] / games, avg = totalRounds / games;
  console.log(`voyage=${voyage.id} games=${games} firstPlayerWin=${(100 * p1).toFixed(1)}% secondPlayerWin=${(100 * wins[1] / games).toFixed(1)}% draws=${draws}`);
  console.log(`avgRounds=${avg.toFixed(1)} maxRounds=${maxRounds}`);
  for (const c of CARDS) console.log(`played ${c.id}: ${(played[c.id] / games).toFixed(2)}/game (P0 ${(playedBy[0][c.id] / games).toFixed(2)} P1 ${(playedBy[1][c.id] / games).toFixed(2)})`);
  const everyCard = CARDS.every(c => playedBy[0][c.id] > 0 && playedBy[1][c.id] > 0);
  const ok = p1 >= 0.42 && p1 <= 0.58 && avg >= 6 && avg <= 16 && draws === 0 && everyCard;
  console.log(ok ? `BALANCE OK ${voyage.id}` : `BALANCE NEEDS TUNING ${voyage.id}`);
  if (!ok) allOk = false;
}
console.log(allOk ? 'BALANCE OK' : 'BALANCE NEEDS TUNING');
process.exit(allOk ? 0 : 1);
