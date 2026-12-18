// DRAFTLINE rules engine: pure state transitions, no rendering, no DOM.
// The same code drives the browser game, the AI opponent and the balance
// simulation in tools/simulate.mjs, so the tutorial can never drift from play.
//
// Core rule: a ship attacks at the end of its owner's turn only while its
// DRAFT is no deeper than the current TIDE. The tide follows a public cycle
// and the next three values are always forecast, so heavy ships are a plan,
// not a gamble. Tide spells bend the tide for one full round (both turns),
// which is the dilemma: raising the water floats your Hulk now and the
// enemy Galleon next; dropping it grounds their fleet and yours.
(function (root) {
  'use strict';
  var CARD_BY_ID = (root.DL && root.DL.CARD_BY_ID) ||
    (typeof require !== 'undefined' ? require('./cards.js').CARD_BY_ID : {});
  var CARD_IDS = Object.keys(CARD_BY_ID);

  var TIDE_CYCLE = [3, 4, 5, 4, 3, 2, 1, 2]; // then repeats
  var HARBOR_MAX = 20;
  var LANES = 3;
  var HAND_START = 5;
  var HAND_MAX = 8;
  var COIN_MAX = 6;

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDeck(rng) {
    var deck = [];
    CARD_IDS.forEach(function (id) { deck.push(id, id); }); // 2 copies x 12 = 24
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }

  function newPlayer(rng) {
    var deck = buildDeck(rng);
    return {
      harbor: HARBOR_MAX,
      deck: deck,
      hand: deck.splice(0, HAND_START),
      lanes: [null, null, null], // ship instances or null
      coins: 0,
      fatigue: 0
    };
  }

  // state.turn counts half-turns from 0; state.round = floor(turn/2)+1.
  // Player 0 moves first; player 1 gets a bonus coin and +3 Harbor (see below).
  function newGame(seed) {
    var rng = mulberry32(seed == null ? (Math.random() * 1e9) | 0 : seed);
    var state = {
      seed: seed, rngState: null,
      players: [newPlayer(rng), newPlayer(rng)],
      turn: 0,
      tideMod: 0,        // spell modifier, lives for one full round
      tideModRound: -1,  // round in which tideMod was cast
      winner: null,      // 0, 1, or 'draw'
      log: []
    };
    state._rng = rng;
    state.players[1].harbor = HARBOR_MAX + 3; // second-player compensation, simulation-tuned
    startTurn(state);
    return state;
  }

  function roundOf(state) { return Math.floor(state.turn / 2) + 1; }
  function activePlayer(state) { return state.turn % 2; }
  function naturalTide(state, ahead) {
    return TIDE_CYCLE[(roundOf(state) - 1 + (ahead || 0)) % TIDE_CYCLE.length];
  }
  function tideNow(state) {
    var mod = state.tideModRound === roundOf(state) ? state.tideMod : 0;
    return Math.max(1, Math.min(5, naturalTide(state) + mod));
  }
  function tideForecast(state) {
    return [naturalTide(state, 1), naturalTide(state, 2), naturalTide(state, 3)];
  }
  function shipIsAfloat(ship, tide) { return ship.draft <= tide; }

  function startTurn(state) {
    var p = state.players[activePlayer(state)];
    var round = roundOf(state);
    p.coins = Math.min(COIN_MAX, round + 1);
    if (state.turn === 1) p.coins += 1; // second player bonus coin, first turn only
    if (state.turn >= 2) drawCard(state, activePlayer(state));
  }

  function drawCard(state, who) {
    var p = state.players[who];
    if (p.deck.length === 0) {
      p.fatigue += 1;
      p.harbor -= p.fatigue;
      state.log.push({ type: 'fatigue', who: who, amount: p.fatigue });
      checkWinner(state);
      return null;
    }
    var card = p.deck.pop();
    if (p.hand.length < HAND_MAX) p.hand.push(card);
    else state.log.push({ type: 'burn', who: who, card: card });
    return card;
  }

  function checkWinner(state) {
    if (state.winner !== null) return;
    var a = state.players[0].harbor, b = state.players[1].harbor;
    if (a <= 0 && b <= 0) state.winner = 'draw';
    else if (b <= 0) state.winner = 0;
    else if (a <= 0) state.winner = 1;
  }

  // play: {handIndex, lane? , target?} target for repair: {lane} or 'harbor'.
  // Returns an event list for animation, or null if the play is illegal.
  function playCard(state, who, play) {
    if (state.winner !== null || who !== activePlayer(state)) return null;
    var p = state.players[who];
    var cardId = p.hand[play.handIndex];
    if (!cardId) return null;
    var card = CARD_BY_ID[cardId];
    if (card.cost > p.coins) return null;
    var events = [];
    if (card.kind === 'ship') {
      if (play.lane == null || play.lane < 0 || play.lane >= LANES) return null;
      if (p.lanes[play.lane]) return null;
      p.lanes[play.lane] = {
        cardId: card.id, name: card.name, power: card.power,
        hull: card.hull, maxHull: card.hull, draft: card.draft, bornTurn: state.turn
      };
      events.push({ type: 'deploy', who: who, lane: play.lane, cardId: card.id });
    } else if (card.spell === 'tideUp' || card.spell === 'tideDown') {
      var delta = card.spell === 'tideUp' ? 2 : -2;
      state.tideMod = (state.tideModRound === roundOf(state) ? state.tideMod : 0) + delta;
      state.tideModRound = roundOf(state);
      events.push({ type: 'tideSpell', who: who, delta: delta, tide: tideNow(state) });
    } else if (card.spell === 'storm') {
      for (var w = 0; w < 2; w++) {
        for (var l = 0; l < LANES; l++) {
          var s = state.players[w].lanes[l];
          if (s && s.draft >= 4) {
            s.hull -= 2;
            events.push({ type: 'stormHit', who: w, lane: l, amount: 2, sunk: s.hull <= 0 });
            if (s.hull <= 0) state.players[w].lanes[l] = null;
          }
        }
      }
      events.push({ type: 'storm', who: who });
    } else if (card.spell === 'repair') {
      if (play.target === 'harbor') {
        p.harbor = Math.min(HARBOR_MAX, p.harbor + 3);
        events.push({ type: 'repairHarbor', who: who, amount: 3 });
      } else if (play.target && p.lanes[play.target.lane]) {
        var ship = p.lanes[play.target.lane];
        ship.hull = Math.min(ship.maxHull, ship.hull + 3);
        events.push({ type: 'repairShip', who: who, lane: play.target.lane, amount: 3 });
      } else return null;
    }
    p.coins -= card.cost;
    p.hand.splice(play.handIndex, 1);
    state.log.push({ type: 'play', who: who, cardId: card.id });
    return events;
  }

  // End of the active player's turn: every afloat ship attacks the ship
  // opposite it, or the enemy Harbor if that lane is empty. Grounded ships
  // (draft deeper than the tide) do nothing but can still be attacked.
  function endTurn(state) {
    if (state.winner !== null) return [];
    var who = activePlayer(state), foe = 1 - who;
    var tide = tideNow(state);
    var events = [];
    for (var lane = 0; lane < LANES; lane++) {
      var ship = state.players[who].lanes[lane];
      if (!ship) continue;
      if (!shipIsAfloat(ship, tide)) {
        events.push({ type: 'grounded', who: who, lane: lane });
        continue;
      }
      var target = state.players[foe].lanes[lane];
      if (target) {
        target.hull -= ship.power;
        events.push({ type: 'attackShip', who: who, lane: lane, amount: ship.power, sunk: target.hull <= 0 });
        if (target.hull <= 0) state.players[foe].lanes[lane] = null;
      } else {
        state.players[foe].harbor -= ship.power;
        events.push({ type: 'attackHarbor', who: who, lane: lane, amount: ship.power });
      }
    }
    checkWinner(state);
    if (state.winner === null) {
      state.turn += 1;
      if (state.tideModRound < roundOf(state)) state.tideMod = 0;
      startTurn(state);
      checkWinner(state); // fatigue can end it on the draw
    }
    return events;
  }

  var api = {
    TIDE_CYCLE: TIDE_CYCLE, HARBOR_MAX: HARBOR_MAX, LANES: LANES,
    HAND_START: HAND_START, HAND_MAX: HAND_MAX, COIN_MAX: COIN_MAX,
    mulberry32: mulberry32, newGame: newGame, roundOf: roundOf,
    activePlayer: activePlayer, naturalTide: naturalTide, tideNow: tideNow,
    tideForecast: tideForecast, shipIsAfloat: shipIsAfloat,
    playCard: playCard, endTurn: endTurn, drawCard: drawCard
  };
  root.DL = root.DL || {};
  root.DL.rules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
