// DRAFTLINE rules engine: pure state transitions, no rendering, no DOM.
// The same code drives the browser game, the AI opponent and the balance
// simulation in tools/simulate.mjs, so the tutorial can never drift from play.
//
// Core rule: a ship attacks at the end of its owner's turn only while its
// effective DRAFT is no deeper than the current TIDE. The tide follows a
// public cycle and the next three values are always forecast, so heavy ships
// are a plan, not a gamble. Tide spells last one full rotation (your attack
// and the reply): raising the water floats your Hulk now and the enemy
// Galleon next; dropping it grounds their fleet and yours. Ship traits bend
// that timing: SCOUT draws in shallow water, PILOT lightens neighbours, RAM
// punishes grounded hulls, SHOAL thrives at low tide, BULWARK shores up the
// Harbor, REFLOAT surges when rising water lifts a grounded Galleon (a
// PILOT neighbour alone does not count, and grounding again loses the
// bonus), WAKE splashes through.
(function (root) {
  'use strict';

  var CARD_BY_ID = (root.DL && root.DL.CARD_BY_ID) ||
    (typeof require !== 'undefined' ? require('./cards.js').CARD_BY_ID : {});
  var CARD_IDS = Object.keys(CARD_BY_ID);

  // Three voyages. The player always sails the 24-card set (12 cards x2).
  // Enemy deck overrides list copy counts; unlisted cards stay at 2 copies,
  // so every enemy deck also totals 24 cards.
  var VOYAGES = [
    { id: 'standard', name: 'Harbourmaster', sub: 'Standard Chart',
      tideCycle: [3, 4, 5, 4, 3, 2, 1, 2], enemyHarbor: 23, enemyDeck: {} },
    { id: 'raiders', name: 'Shoal Raiders', sub: 'Spring-Ebb Ambush',
      tideCycle: [2, 1, 2, 4, 5, 3, 2, 3], enemyHarbor: 24,
      enemyDeck: { 'reed-skiff': 3, 'net-dory': 3, 'salt-sloop': 3,
        'tide-down': 3, 'leviathan-hulk': 1, 'anchor-galleon': 1,
        'brine-brigantine': 1, 'storm': 1 } },
    { id: 'armada', name: 'Grand Armada', sub: 'King-Tide Swell',
      tideCycle: [3, 4, 5, 4, 4, 3, 2, 3], enemyHarbor: 19,
      enemyDeck: { 'lantern-cutter': 3, 'brine-brigantine': 3,
        'anchor-galleon': 3, 'tide-up': 3, 'leviathan-hulk': 2,
        'reed-skiff': 1, 'net-dory': 1, 'salt-sloop': 1, 'tide-down': 1 } }
  ];
  var TIDE_CYCLE = VOYAGES[0].tideCycle;
  var HARBOR_MAX = 20;
  var LANES = 3;
  var HAND_START = 5;
  var HAND_MAX = 8;
  var COIN_MAX = 6;

  function voyageById(id) {
    for (var i = 0; i < VOYAGES.length; i++) {
      if (VOYAGES[i].id === id) return VOYAGES[i];
    }
    return VOYAGES[0];
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildDeck(rng, voyage, who) {
    var deck = [];
    CARD_IDS.forEach(function (id) {
      var copies = 2;
      if (who === 1 && voyage.enemyDeck[id] != null) {
        copies = voyage.enemyDeck[id];
      }
      for (var i = 0; i < copies; i++) deck.push(id);
    });
    for (var i = deck.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    return deck;
  }

  function newPlayer(rng, voyage, who, maxHarbor) {
    var deck = buildDeck(rng, voyage, who);
    return {
      harbor: maxHarbor,
      maxHarbor: maxHarbor,
      deck: deck,
      hand: deck.splice(0, HAND_START),
      lanes: [null, null, null],
      coins: 0,
      fatigue: 0,
      shipsSunk: 0
    };
  }

  function newGame(seed, voyageId) {
    var voyage = voyageById(voyageId);
    var rng = mulberry32(seed == null ? (Math.random() * 1e9) | 0 : seed);
    var state = {
      seed: seed,
      voyage: voyage.id,
      players: [
        newPlayer(rng, voyage, 0, HARBOR_MAX),
        newPlayer(rng, voyage, 1, voyage.enemyHarbor)
      ],
      turn: 0,
      tideMods: [],
      winner: null,
      log: []
    };
    state._rng = rng;
    startTurn(state);
    return state;
  }

  // ---- tide ---------------------------------------------------------------

  function roundOf(state) {
    return Math.floor(state.turn / 2) + 1;
  }

  function activePlayer(state) {
    return state.turn % 2;
  }

  function cycleOf(state) {
    return voyageById(state.voyage).tideCycle;
  }

  function naturalTide(state, ahead) {
    var cycle = cycleOf(state);
    return cycle[(roundOf(state) - 1 + (ahead || 0)) % cycle.length];
  }

  function modAt(state, turn) {
    var sum = 0;
    (state.tideMods || []).forEach(function (mod) {
      if (turn <= mod.untilTurn) sum += mod.delta;
    });
    return sum;
  }

  function tideAtTurn(state, turn) {
    var cycle = cycleOf(state);
    var round = Math.floor(turn / 2) + 1;
    var raw = cycle[(round - 1) % cycle.length] + modAt(state, turn);
    return Math.max(1, Math.min(5, raw));
  }

  function tideNow(state) {
    return tideAtTurn(state, state.turn);
  }

  function tideAtNextTurn(state) {
    return tideAtTurn(state, state.turn + 1);
  }

  function tideForecast(state) {
    return [naturalTide(state, 1), naturalTide(state, 2), naturalTide(state, 3)];
  }

  // The tide spell currently bending the water, if any: net delta plus how
  // many turns it still covers, counting the turn in progress. A spell cast
  // this turn reports 2 (this attack and the reply); on the reply turn it
  // reports 1. Returns null when no modifier is active.
  function activeTideMod(state) {
    var delta = 0;
    var turnsLeft = 0;
    (state.tideMods || []).forEach(function (mod) {
      if (state.turn <= mod.untilTurn) {
        delta += mod.delta;
        turnsLeft = Math.max(turnsLeft, mod.untilTurn - state.turn + 1);
      }
    });
    if (turnsLeft === 0) return null;
    return { delta: delta, turnsLeft: turnsLeft };
  }

  // ---- ships afloat or grounded -------------------------------------------

  function effectiveDraft(state, who, lane) {
    var ship = state.players[who].lanes[lane];
    if (!ship) return null;
    var draft = ship.draft;
    [lane - 1, lane + 1].forEach(function (neighbour) {
      var other = state.players[who].lanes[neighbour];
      if (other && other.cardId === 'lantern-cutter') draft -= 1;
    });
    return Math.max(1, draft);
  }

  function shipIsAfloat(ship, tide) {
    return ship.draft <= tide;
  }

  function isAfloat(state, who, lane, tide) {
    var draft = effectiveDraft(state, who, lane);
    return draft != null && draft <= (tide == null ? tideNow(state) : tide);
  }

  // Would this ship card float if deployed now? With a lane, answers for
  // that dock only (false when the dock is not a legal deploy target);
  // without a lane, true when any legal dock floats it, false when every
  // legal dock grounds it, and null when no dock can take it at all.
  // A PILOT neighbour in an adjacent dock lightens the new ship by 1.
  function canDeployAfloat(state, who, cardId, lane) {
    var card = CARD_BY_ID[cardId];
    if (!card || card.kind !== 'ship') return lane == null ? null : false;
    var player = state.players[who];
    var allFull = player.lanes.every(function (ship) { return !!ship; });
    var tide = tideNow(state);

    function floatsIn(targetLane) {
      var occupant = player.lanes[targetLane];
      var legal = !occupant || (allFull && !isAfloat(state, who, targetLane, tide));
      if (!legal) return null;
      var draft = card.draft;
      [targetLane - 1, targetLane + 1].forEach(function (neighbour) {
        var other = player.lanes[neighbour];
        if (other && other.cardId === 'lantern-cutter') draft -= 1;
      });
      return Math.max(1, draft) <= tide;
    }

    if (lane != null) return floatsIn(lane) === true;
    var anyLegal = false;
    for (var i = 0; i < LANES; i++) {
      var result = floatsIn(i);
      if (result === true) return true;
      if (result === false) anyLegal = true;
    }
    return anyLegal ? false : null;
  }

  function effectivePower(state, who, lane, tide) {
    var ship = state.players[who].lanes[lane];
    if (!ship) return 0;
    var water = tide == null ? tideNow(state) : tide;
    var power = ship.power;
    if (ship.cardId === 'reef-runner' && water <= 2) power += 1;
    if (ship.cardId === 'anchor-galleon' && ship.refloatBonus) power += 2;
    if (ship.cardId === 'salt-sloop') {
      var foe = state.players[1 - who].lanes[lane];
      if (foe && !isAfloat(state, 1 - who, lane, water)) power += 2;
    }
    return power;
  }

  // Re-read every ship against the current tide. Grounding always clears a
  // stored REFLOAT bonus. The bonus is granted only when rising water lifts
  // a grounded Anchor Galleon (waterRose), never when a PILOT neighbour
  // merely lightens it, and the refloat event is reported to the caller.
  function refreshAfloat(state, events, waterRose) {
    for (var who = 0; who < 2; who++) {
      for (var lane = 0; lane < LANES; lane++) {
        var ship = state.players[who].lanes[lane];
        if (!ship) continue;
        var nowAfloat = isAfloat(state, who, lane);
        if (!nowAfloat) {
          ship.refloatBonus = false;
        } else if (ship.wasAfloat === false && waterRose &&
            ship.cardId === 'anchor-galleon') {
          ship.refloatBonus = true;
          if (events) events.push({ type: 'refloat', who: who, lane: lane });
        }
        ship.wasAfloat = nowAfloat;
      }
    }
  }

  // ---- turn flow ------------------------------------------------------------

  function startTurn(state, tideBefore) {
    var who = activePlayer(state);
    var player = state.players[who];
    player.coins = Math.min(COIN_MAX, roundOf(state) + 1);
    if (state.turn === 1) player.coins += 1; // second player catches up
    if (state.turn >= 2) drawCard(state, who);
    var events = [];
    refreshAfloat(state, events, tideBefore != null && tideNow(state) > tideBefore);
    return state.winner === null ? events : [];
  }

  function drawCard(state, who) {
    var player = state.players[who];
    if (player.deck.length === 0) {
      player.fatigue += 1;
      player.harbor -= player.fatigue;
      state.log.push({ type: 'fatigue', who: who, amount: player.fatigue });
      checkWinner(state);
      return null;
    }
    var card = player.deck.pop();
    if (player.hand.length < HAND_MAX) player.hand.push(card);
    else state.log.push({ type: 'burn', who: who, card: card });
    return card;
  }

  function checkWinner(state) {
    if (state.winner !== null) return;
    var mine = state.players[0].harbor;
    var theirs = state.players[1].harbor;
    if (mine <= 0 && theirs <= 0) state.winner = 'draw';
    else if (theirs <= 0) state.winner = 0;
    else if (mine <= 0) state.winner = 1;
  }

  function snapshot(ship) {
    if (!ship) return null;
    return {
      cardId: ship.cardId, name: ship.name, power: ship.power,
      hull: ship.hull, maxHull: ship.maxHull, draft: ship.draft
    };
  }

  // ---- playing cards --------------------------------------------------------

  function playCard(state, who, play) {
    if (state.winner !== null || who !== activePlayer(state)) return null;
    var player = state.players[who];
    var cardId = player.hand[play.handIndex];
    if (!cardId) return null;
    var card = CARD_BY_ID[cardId];
    if (card.cost > player.coins) return null;
    var events = [];

    if (card.kind === 'ship') {
      if (play.lane == null || play.lane < 0 || play.lane >= LANES) return null;
      var occupant = player.lanes[play.lane];
      var allFull = player.lanes.every(function (ship) { return !!ship; });
      // Refit: only over your own grounded ship, only when every dock is full.
      if (occupant && !(allFull && !isAfloat(state, who, play.lane))) return null;
      if (occupant) {
        events.push({ type: 'refit', who: who, lane: play.lane,
          replaced: snapshot(occupant) });
      }
      player.lanes[play.lane] = {
        cardId: card.id, name: card.name, power: card.power,
        hull: card.hull, maxHull: card.hull, draft: card.draft,
        bornTurn: state.turn, wasAfloat: null, refloatBonus: false
      };
      events.push({ type: 'deploy', who: who, lane: play.lane, cardId: card.id });
      var afloat = isAfloat(state, who, play.lane);
      player.lanes[play.lane].wasAfloat = afloat;
      if (card.id === 'reed-skiff' && tideNow(state) <= 2) {
        drawCard(state, who);
        events.push({ type: 'scout', who: who, lane: play.lane });
      }
      if (card.id === 'brine-brigantine' && afloat) {
        player.harbor = Math.min(player.maxHarbor, player.harbor + 2);
        events.push({ type: 'bulwark', who: who, lane: play.lane, amount: 2 });
      }
      // A new PILOT may float a neighbour, but that is not rising water.
      refreshAfloat(state, events, false);
    } else if (card.spell === 'tideUp' || card.spell === 'tideDown') {
      var delta = card.spell === 'tideUp' ? 2 : -2;
      var tideBefore = tideNow(state);
      state.tideMods = (state.tideMods || []).filter(function (mod) {
        return state.turn <= mod.untilTurn;
      });
      state.tideMods.push({ delta: delta, untilTurn: state.turn + 1, who: who });
      events.push({ type: 'tideSpell', who: who, delta: delta, tide: tideNow(state) });
      refreshAfloat(state, events, tideNow(state) > tideBefore);
    } else if (card.spell === 'storm') {
      for (var w = 0; w < 2; w++) {
        for (var lane = 0; lane < LANES; lane++) {
          var ship = state.players[w].lanes[lane];
          if (!ship || ship.draft < 4) continue;
          ship.hull -= 2;
          var sunk = ship.hull <= 0;
          events.push({ type: 'stormHit', who: w, lane: lane, amount: 2,
            sunk: sunk, sunkShip: sunk ? snapshot(ship) : null });
          if (sunk) {
            state.players[w].lanes[lane] = null;
            state.players[who].shipsSunk++;
          }
        }
      }
      events.push({ type: 'storm', who: who });
      refreshAfloat(state, events, false);
    } else if (card.spell === 'repair') {
      if (play.target === 'harbor') {
        if (player.harbor >= player.maxHarbor) return null; // no-op: keep the card
        player.harbor = Math.min(player.maxHarbor, player.harbor + 3);
        events.push({ type: 'repairHarbor', who: who, amount: 3 });
      } else if (play.target && player.lanes[play.target.lane]) {
        var target = player.lanes[play.target.lane];
        if (target.hull >= target.maxHull) return null; // no-op: keep the card
        target.hull = Math.min(target.maxHull, target.hull + 3);
        events.push({ type: 'repairShip', who: who, lane: play.target.lane, amount: 3 });
      } else {
        return null;
      }
    }

    player.coins -= card.cost;
    player.hand.splice(play.handIndex, 1);
    state.log.push({ type: 'play', who: who, cardId: card.id });
    return events;
  }

  function endTurn(state) {
    if (state.winner !== null) return [];
    var who = activePlayer(state);
    var foe = 1 - who;
    var tide = tideNow(state);
    var events = [];
    refreshAfloat(state, events, false);

    for (var lane = 0; lane < LANES; lane++) {
      var ship = state.players[who].lanes[lane];
      if (!ship) continue;
      if (!isAfloat(state, who, lane, tide)) {
        events.push({ type: 'grounded', who: who, lane: lane });
        continue;
      }
      var power = effectivePower(state, who, lane, tide);
      var target = state.players[foe].lanes[lane];
      if (target) {
        target.hull -= power;
        var sunk = target.hull <= 0;
        events.push({ type: 'attackShip', who: who, lane: lane, amount: power,
          sunk: sunk, sunkShip: sunk ? snapshot(target) : null });
        if (sunk) {
          state.players[foe].lanes[lane] = null;
          state.players[who].shipsSunk++;
        }
        if (ship.cardId === 'leviathan-hulk') {
          state.players[foe].harbor -= 2;
          events.push({ type: 'wake', who: who, lane: lane, amount: 2 });
        }
      } else {
        state.players[foe].harbor -= power;
        events.push({ type: 'attackHarbor', who: who, lane: lane, amount: power });
      }
      ship.refloatBonus = false; // the bonus is spent by attacking
    }

    refreshAfloat(state, null, false);
    checkWinner(state);
    if (state.winner === null) {
      var tideBefore = tide;
      state.turn += 1;
      state.tideMods = (state.tideMods || []).filter(function (mod) {
        return state.turn <= mod.untilTurn;
      });
      // Rising water at the turn change can refloat a Galleon; report it
      // with the attack events so the caller can show it.
      var turnEvents = startTurn(state, tideBefore);
      turnEvents.forEach(function (event) { events.push(event); });
      checkWinner(state);
    }
    return events;
  }

  var api = {
    VOYAGES: VOYAGES,
    voyageById: voyageById,
    TIDE_CYCLE: TIDE_CYCLE,
    HARBOR_MAX: HARBOR_MAX,
    LANES: LANES,
    HAND_START: HAND_START,
    HAND_MAX: HAND_MAX,
    COIN_MAX: COIN_MAX,
    mulberry32: mulberry32,
    newGame: newGame,
    roundOf: roundOf,
    activePlayer: activePlayer,
    naturalTide: naturalTide,
    tideNow: tideNow,
    tideAtNextTurn: tideAtNextTurn,
    tideAtTurn: tideAtTurn,
    tideForecast: tideForecast,
    activeTideMod: activeTideMod,
    shipIsAfloat: shipIsAfloat,
    isAfloat: isAfloat,
    effectiveDraft: effectiveDraft,
    canDeployAfloat: canDeployAfloat,
    effectivePower: effectivePower,
    playCard: playCard,
    endTurn: endTurn,
    drawCard: drawCard
  };

  root.DL = root.DL || {};
  root.DL.rules = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
