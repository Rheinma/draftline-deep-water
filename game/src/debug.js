// DRAFTLINE screenshot scenes (?shot=cover|surge|title|win&seed=N).
// Every scene is a real game state reached by playing the actual rules with
// the actual AI on both sides — nothing is hand-placed and the camera is
// never flipped. Cover = Shoal Raiders at low tide with an afloat ship
// selected (its banner line is the live describeSelection text); surge =
// Grand Armada at tide 5 under a +2 SURGE with three heavy hulls afloat and
// nothing selected; title = voyage selector over the seabed cross-section;
// win = a real Harbourmaster victory (winner === 0, viewAs === 0).
// window.__DL_SHOT_META records exactly which state was installed so the
// capture and validation tools can verify voyage, round and tide.
(function (root) {
  'use strict';
  var params = new URLSearchParams(root.location.search);
  var shot = params.get('shot');
  if (!shot) return;
  var R = root.DL.rules, AI = root.DL.ai;
  var baseSeed = parseInt(params.get('seed') || '7', 10);

  function playAiTurn(state, rng) {
    var who = R.activePlayer(state), guard = 0, action;
    while (state.winner === null &&
        (action = AI.aiNextAction(state, who, rng)) && guard++ < 12) {
      if (!R.playCard(state, who, action)) break;
    }
    R.endTurn(state);
  }

  function fleetStats(state) {
    var tide = R.tideNow(state);
    var stats = { ships: 0, groundedHeavy: 0, afloat: 0, heavyAfloat: 0, kinds: 0 };
    var names = {};
    state.players.forEach(function (player, who) {
      player.lanes.forEach(function (ship, lane) {
        if (!ship) return;
        stats.ships++;
        names[ship.cardId] = true;
        if (R.isAfloat(state, who, lane, tide)) {
          stats.afloat++;
          if (ship.draft >= 4) stats.heavyAfloat++;
        } else if (ship.draft >= 4) {
          stats.groundedHeavy++;
        }
      });
    });
    stats.kinds = Object.keys(names).length;
    return stats;
  }

  // First affordable ship in hand that would float if deployed now.
  function selectableAfloatShip(state) {
    var me = state.players[0];
    for (var i = 0; i < me.hand.length; i++) {
      var card = root.DL.CARD_BY_ID[me.hand[i]];
      if (card.kind === 'ship' && card.cost <= me.coins &&
          R.canDeployAfloat(state, 0, card.id) === true) {
        return i;
      }
    }
    return -1;
  }

  function handShips(state) {
    return state.players[0].hand.filter(function (id) {
      return root.DL.CARD_BY_ID[id].kind === 'ship';
    }).length;
  }

  function coverWorthy(state) {
    if (state.winner !== null || R.activePlayer(state) !== 0) return false;
    if (R.roundOf(state) < 4 || R.tideNow(state) > 2) return false;
    var stats = fleetStats(state);
    return stats.ships >= 5 && stats.groundedHeavy >= 1 && stats.afloat >= 2 &&
      stats.kinds >= 4 && state.players[0].hand.length >= 4 &&
      handShips(state) >= 2 && selectableAfloatShip(state) >= 0 &&
      state.players[0].harbor < 20 && state.players[0].harbor >= 10 &&
      state.players[1].harbor < state.players[1].maxHarbor &&
      state.players[1].harbor >= 10;
  }

  function surgeWorthy(state) {
    if (state.winner !== null || R.activePlayer(state) !== 0) return false;
    if (R.tideNow(state) !== 5) return false;
    var mod = R.activeTideMod(state);
    var stats = fleetStats(state);
    return !!mod && mod.delta === 2 && stats.heavyAfloat >= 3 &&
      stats.ships >= 5 && stats.afloat >= 4 &&
      state.players[0].hand.length >= 3 && handShips(state) >= 2 &&
      state.players[0].harbor >= 6 && state.players[1].harbor >= 6;
  }

  function findScene(voyageId, worthy, maxSeeds) {
    for (var seed = baseSeed; seed < baseSeed + maxSeeds; seed++) {
      var state = R.newGame(seed, voyageId);
      var rng = R.mulberry32(seed * 31 + 5);
      var guard = 0;
      while (state.winner === null && guard++ < 80) {
        if (worthy(state)) return { state: state, seed: seed };
        playAiTurn(state, rng);
      }
    }
    return null;
  }

  function findVictory() {
    for (var seed = baseSeed; seed < baseSeed + 400; seed++) {
      var state = R.newGame(seed, 'standard');
      var rng = R.mulberry32(seed * 17 + 3);
      var guard = 0;
      while (state.winner === null && guard++ < 200) playAiTurn(state, rng);
      if (state.winner === 0 && R.roundOf(state) >= 6 &&
          state.players[0].lanes.some(function (ship) { return !!ship; })) {
        return { state: state, seed: seed };
      }
    }
    return null;
  }

  function publishMeta(state, seed, screen) {
    var ui = root.DL.getUi();
    var stats = fleetStats(state);
    var selected = ui.selected;
    root.__DL_SHOT_META = {
      shot: shot,
      baseSeed: baseSeed,
      seed: seed,
      voyage: state.voyage,
      round: R.roundOf(state),
      turn: state.turn,
      tide: R.tideNow(state),
      modifier: R.activeTideMod(state),
      screen: screen,
      viewAs: 0,
      winner: state.winner,
      selected: selected,
      selectedCard: selected != null ? state.players[0].hand[selected] : null,
      selectedAfloat: selected != null
        ? R.canDeployAfloat(state, 0, state.players[0].hand[selected]) : null,
      harbors: state.players.map(function (p) { return p.harbor; }),
      maxHarbors: state.players.map(function (p) { return p.maxHarbor; }),
      hand: state.players[0].hand.slice(),
      coins: state.players[0].coins,
      ships: stats.ships,
      groundedHeavy: stats.groundedHeavy,
      afloat: stats.afloat,
      heavyAfloat: stats.heavyAfloat,
      message: ui.message
    };
  }

  function install(found, screen, message, opts) {
    if (!found) {
      root.__DL_SHOT_META = { shot: shot, baseSeed: baseSeed,
        error: 'scene not found' };
      root.__DL_READY = true;
      return;
    }
    root.DL.installShotState(found.state, 0, screen, message, opts);
    publishMeta(found.state, found.seed, screen);
    root.__DL_READY = true;
  }

  if (shot === 'title') {
    install({ state: R.newGame(baseSeed, 'standard'), seed: baseSeed },
      'title', '');
  } else if (shot === 'cover') {
    var cover = findScene('raiders', coverWorthy, 2000);
    install(cover, 'play',
      cover ? root.DL.turnBannerMessage(cover.state, 0) : '',
      { selected: cover ? selectableAfloatShip(cover.state) : null });
  } else if (shot === 'surge') {
    var surge = findScene('armada', surgeWorthy, 3000);
    install(surge, 'play',
      surge ? root.DL.turnBannerMessage(surge.state, 0) : '',
      { selected: null });
  } else if (shot === 'win') {
    install(findVictory(), 'end', '');
  } else {
    root.__DL_SHOT_META = { shot: shot, baseSeed: baseSeed,
      error: 'unknown shot' };
    root.__DL_READY = true;
  }
})(window);
