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

  function fleetAttackValue(state, who, tide) {
    var sum = 0;
    for (var lane = 0; lane < 3; lane++) {
      var ship = state.players[who].lanes[lane];
      if (ship && R.isAfloat(state, who, lane, tide)) {
        sum += R.effectivePower(state, who, lane, tide);
        if (ship.cardId === 'leviathan-hulk' && state.players[1 - who].lanes[lane]) sum += 2;
      }
    }
    return sum;
  }
  function afloatPower(state, who, tide) { return fleetAttackValue(state, who, tide); }

  // A tide spell lasts through the foe reply: value my attack now, the
  // foe attack next turn at the shifted tide, REFLOAT triggers, and ships
  // in hand that the shift lets me deploy afloat.
  function tideShiftValue(state, who, delta) {
    var now = R.tideNow(state);
    var shifted = Math.max(1, Math.min(5, now + delta));
    if (shifted === now) return -99;
    var foeNextBase = R.tideAtNextTurn(state);
    var foeNextShifted = Math.max(1, Math.min(5, foeNextBase + delta));
    var value = fleetAttackValue(state, who, shifted) - fleetAttackValue(state, who, now);
    value -= (fleetAttackValue(state, 1 - who, foeNextShifted) -
              fleetAttackValue(state, 1 - who, foeNextBase)) * 0.92;
    state.players[who].lanes.forEach(function (ship, lane) {
      if (ship && ship.cardId === 'anchor-galleon' &&
          !R.isAfloat(state, who, lane, now) && R.isAfloat(state, who, lane, shifted)) value += 2.0;
    });
    var p = state.players[who];
    p.hand.forEach(function (id) {
      var c = CARD_BY_ID[id];
      if (c.kind === 'ship' && c.cost + 1 <= p.coins && c.draft > now && c.draft <= shifted &&
          p.lanes.some(function (x) { return !x; })) value += c.power * 0.5 + 0.6;
    });
    return value;
  }

  function shipDeployScore(state, who, card, lane) {
    var tide = R.tideNow(state);
    var forecast = R.tideForecast(state);
    var p = state.players[who];
    var foe = state.players[1 - who].lanes[lane];
    // Effective draft with a PILOT neighbour (existing or this card as pilot).
    var effDraft = card.draft;
    [lane - 1, lane + 1].forEach(function (l) {
      var n = p.lanes[l];
      if (n && n.cardId === 'lantern-cutter') effDraft -= 1;
    });
    effDraft = Math.max(1, effDraft);
    var afloat = effDraft <= tide;
    var power = card.power;
    if (card.id === 'reef-runner' && tide <= 2) power += 1;
    if (card.id === 'salt-sloop' && foe && !R.isAfloat(state, 1 - who, lane, tide)) power += 2;
    var score = card.hull * 0.55 - card.cost * 0.35;
    if (afloat) score += power * 1.15;
    else {
      var soon = forecast.slice(0, 2).some(function (t) { return effDraft <= t; });
      score += soon ? power * 0.45 : power * 0.05 - 1.2;
      if (card.id === 'anchor-galleon' && forecast.slice(0, 2).some(function (t) { return effDraft <= t; })) score += 1.1;
    }
    if (card.id === 'reed-skiff' && tide <= 2) score += 1.1;
    if (card.id === 'brine-brigantine' && afloat && p.harbor <= p.maxHarbor - 2) score += 1.3;
    if (card.id === 'lantern-cutter') {
      [lane - 1, lane + 1].forEach(function (l) {
        var n = p.lanes[l];
        if (n && !R.isAfloat(state, who, l, tide) &&
            Math.max(1, R.effectiveDraft(state, who, l) - 1) <= tide) score += 0.85 * n.power;
        else if (n && n.draft > tide) score += 0.4;
      });
    }
    if (foe) {
      if (afloat && power >= foe.hull) score += 1.6 + (card.id === 'leviathan-hulk' ? 1.8 : 0);
      else if (R.isAfloat(state, 1 - who, lane, tide) && R.effectivePower(state, 1 - who, lane, tide) >= card.hull) score -= 1.1;
      else score += 0.5;
    } else if (afloat) score += 0.7;
    if (p.lanes[lane]) score -= 0.8; // REFIT replaces a grounded hull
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
      var best = p.harbor <= 8 ? 1.8 : (p.harbor < p.maxHarbor ? 0.2 : -1);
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
          var allFull = p.lanes.every(function (x) { return !!x; });
          if (p.lanes[lane] && !(allFull && !R.isAfloat(state, who, lane))) continue;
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
