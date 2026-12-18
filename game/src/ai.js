// DRAFTLINE harbourmaster AI: one greedy decision at a time, scored against
// the public tide forecast. It deploys ships that will actually float, bends
// the tide only when the exchange favours its own fleet, and holds heavy
// hulls back when the forecast says they would sit in the mud.
(function (root) {
  'use strict';
  var CARD_BY_ID = (root.DL && root.DL.CARD_BY_ID) ||
    (typeof require !== 'undefined' ? require('./cards.js').CARD_BY_ID : {});
  var R = (root.DL && root.DL.rules) ||
    (typeof require !== 'undefined' ? require('./rules.js') : {});

  function afloatPower(state, who, tide) {
    var sum = 0;
    state.players[who].lanes.forEach(function (s) {
      if (s && s.draft <= tide) sum += s.power;
    });
    return sum;
  }

  // Value of shifting this round's tide by delta: my attack changes now,
  // and if the foe still moves this round, their attack changes too.
  function tideShiftValue(state, who, delta) {
    var now = R.tideNow(state);
    var shifted = Math.max(1, Math.min(5, now + delta));
    if (shifted === now) return -99;
    var value = afloatPower(state, who, shifted) - afloatPower(state, who, now);
    var foeMovesThisRound = who === 0; // player 1's spell expires before foe's next turn
    if (foeMovesThisRound) {
      value -= (afloatPower(state, 1 - who, shifted) - afloatPower(state, 1 - who, now)) * 0.9;
    }
    // Deploying a heavy ship from hand this turn also counts.
    state.players[who].hand.forEach(function (id) {
      var c = CARD_BY_ID[id];
      if (c.kind === 'ship' && c.draft > now && c.draft <= shifted &&
          state.players[who].lanes.some(function (s) { return !s; })) value += c.power * 0.5;
    });
    return value;
  }

  function shipDeployScore(state, who, card, lane) {
    var tide = R.tideNow(state);
    var forecast = R.tideForecast(state);
    var foe = state.players[1 - who].lanes[lane];
    var score = card.hull * 0.55 - card.cost * 0.35;
    if (card.draft <= tide) score += card.power * 1.15;      // attacks tonight
    else {
      // Grounded on arrival: only worth it if the forecast floats it soon
      // and it can survive sitting there.
      var soon = forecast.slice(0, 2).some(function (t) { return card.draft <= t; });
      score += soon ? card.power * 0.45 : card.power * 0.05 - 1.2;
    }
    if (foe) {
      if (card.draft <= tide && card.power >= foe.hull) score += 1.6; // sinks the blocker
      else if (foe.draft <= tide && foe.power >= card.hull) score -= 1.1; // dies before value
      else score += 0.5; // blocks harbour damage
    } else if (card.draft <= tide) score += 0.7; // straight at the Harbor
    return score;
  }

  function spellScore(state, who, card) {
    var p = state.players[who], foe = state.players[1 - who];
    if (card.spell === 'tideUp') return tideShiftValue(state, who, 2) - 0.4;
    if (card.spell === 'tideDown') return tideShiftValue(state, who, -2) - 0.4;
    if (card.spell === 'storm') {
      var value = -0.6;
      foe.lanes.forEach(function (s) { if (s && s.draft >= 4) value += Math.min(2, s.hull) * 0.9 + (s.hull <= 2 ? 1.4 : 0); });
      p.lanes.forEach(function (s) { if (s && s.draft >= 4) value -= Math.min(2, s.hull) * 0.9 + (s.hull <= 2 ? 1.4 : 0); });
      return value;
    }
    if (card.spell === 'repair') {
      var best = p.harbor <= 8 ? 1.8 : 0.2;
      p.lanes.forEach(function (s) {
        if (s && s.hull < s.maxHull) best = Math.max(best, Math.min(3, s.maxHull - s.hull) * 0.55 + s.power * 0.15);
      });
      return best - 0.5;
    }
    return 0;
  }

  // Returns the next play {handIndex, lane?, target?} or null to end the turn.
  function aiNextAction(state, who, rng) {
    rng = rng || Math.random;
    var p = state.players[who];
    var best = null, bestScore = 0.25; // hold cards that do not earn their coins
    p.hand.forEach(function (id, handIndex) {
      var card = CARD_BY_ID[id];
      if (card.cost > p.coins) return;
      if (card.kind === 'ship') {
        for (var lane = 0; lane < 3; lane++) {
          if (p.lanes[lane]) continue;
          var score = shipDeployScore(state, who, card, lane) + rng() * 0.15;
          if (score > bestScore) { bestScore = score; best = { handIndex: handIndex, lane: lane }; }
        }
      } else if (card.spell === 'repair') {
        var rs = spellScore(state, who, card) + rng() * 0.1;
        if (rs > bestScore) {
          var target = 'harbor', bestGain = 0;
          p.lanes.forEach(function (s, lane) {
            if (s && s.maxHull - s.hull > bestGain) { bestGain = s.maxHull - s.hull; target = { lane: lane }; }
          });
          if (p.harbor <= 8 && bestGain < 3) target = 'harbor';
          bestScore = rs; best = { handIndex: handIndex, target: target };
        }
      } else {
        var ss = spellScore(state, who, card) + rng() * 0.1;
        if (ss > bestScore) { bestScore = ss; best = { handIndex: handIndex }; }
      }
    });
    return best;
  }

  var api = { aiNextAction: aiNextAction, tideShiftValue: tideShiftValue, shipDeployScore: shipDeployScore };
  root.DL = root.DL || {};
  root.DL.ai = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
