// DRAFTLINE screenshot scenes (?shot=cover|surge|title|win&seed=N).
// Every scene is a real game state reached by playing the actual rules with
// the actual AI on both sides — nothing is hand-placed, the camera is never
// flipped, and the banner line comes from the same turnBannerMessage the
// live game shows. Cover = low-tide dilemma with a card selected; surge =
// high-tide spell climax; title = voyage selector over the draft diagram;
// win = a real Player 0 victory (winner === 0, viewAs === 0).
(function (root) {
  'use strict';
  var params = new URLSearchParams(root.location.search);
  var shot = params.get('shot');
  if (!shot) return;
  var R = root.DL.rules, AI = root.DL.ai;
  var baseSeed = parseInt(params.get('seed') || '7', 10);

  function playAiTurn(state, rng) {
    var who = R.activePlayer(state), guard = 0, action;
    while (state.winner === null && (action = AI.aiNextAction(state, who, rng)) && guard++ < 12) {
      if (!R.playCard(state, who, action)) break;
    }
    R.endTurn(state);
  }
  function fleetStats(state) {
    var tide = R.tideNow(state), ships = 0, groundedHeavy = 0, afloat = 0, names = {};
    state.players.forEach(function (p, who) {
      p.lanes.forEach(function (s, lane) {
        if (!s) return;
        ships++; names[s.cardId] = true;
        if (!R.isAfloat(state, who, lane, tide) && s.draft >= 4) groundedHeavy++;
        if (R.isAfloat(state, who, lane, tide)) afloat++;
      });
    });
    return { ships: ships, groundedHeavy: groundedHeavy, afloat: afloat,
             kinds: Object.keys(names).length };
  }
  function selectableShip(state) {
    var me = state.players[0], tide = R.tideNow(state);
    var allFull = me.lanes.every(function (x) { return !!x; });
    var hasTarget = me.lanes.some(function (s, l) {
      return !s || (allFull && !R.isAfloat(state, 0, l, tide));
    });
    if (!hasTarget) return -1;
    for (var i = 0; i < me.hand.length; i++) {
      var c = root.DL.CARD_BY_ID[me.hand[i]];
      if (c.kind === 'ship' && c.cost <= me.coins) return i;
    }
    return -1;
  }
  function coverWorthy(state) {
    if (state.winner !== null || R.activePlayer(state) !== 0) return false;
    if (R.roundOf(state) < 4 || R.tideNow(state) > 2) return false;
    var st = fleetStats(state);
    return st.ships >= 5 && st.groundedHeavy >= 1 && st.afloat >= 2 && st.kinds >= 4 &&
      state.players[0].hand.length >= 4 && selectableShip(state) >= 0 &&
      state.players[0].harbor < 20 && state.players[1].harbor < state.players[1].maxHarbor &&
      state.players[0].harbor >= 8 && state.players[1].harbor >= 8;
  }
  function surgeWorthy(state) {
    if (state.winner !== null || R.activePlayer(state) !== 0) return false;
    if (R.tideNow(state) !== 5) return false;
    var mod = (state.tideMods || []).reduce(function (a, m) {
      return state.turn <= m.untilTurn ? a + m.delta : a; }, 0);
    var heavyAfloat = state.players.some(function (p, who) {
      return p.lanes.some(function (s, lane) {
        return s && s.draft >= 4 && R.isAfloat(state, who, lane, 5);
      });
    });
    var st = fleetStats(state);
    return mod > 0 && heavyAfloat && st.ships >= 5 && st.afloat >= 4 &&
      state.players[0].hand.length >= 3 &&
      state.players[0].hand.filter(function (id) {
        return root.DL.CARD_BY_ID[id].kind === 'ship'; }).length >= 2 &&
      state.players[0].harbor >= 6 && state.players[1].harbor >= 6;
  }
  function findScene(worthy, maxSeed) {
    for (var seed = baseSeed; seed < baseSeed + maxSeed; seed++) {
      var state = R.newGame(seed, 'standard');
      var rng = R.mulberry32(seed * 31 + 5);
      var guard = 0;
      while (state.winner === null && guard++ < 80) {
        if (worthy(state)) return state;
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
      if (state.winner === 0) return state;
    }
    return R.newGame(baseSeed, 'standard');
  }

  if (shot === 'title') {
    root.DL.installShotState(R.newGame(baseSeed, 'standard'), 0, 'title', '');
  } else if (shot === 'cover') {
    var cover = findScene(coverWorthy, 600) || R.newGame(baseSeed, 'standard');
    root.DL.installShotState(cover, 0, 'play',
      root.DL.turnBannerMessage(cover, 0), { selected: selectableShip(cover) });
  } else if (shot === 'surge') {
    var surge = findScene(surgeWorthy, 900) || findScene(coverWorthy, 600) ||
      R.newGame(baseSeed, 'standard');
    root.DL.installShotState(surge, 0, 'play',
      root.DL.turnBannerMessage(surge, 0), { selected: selectableShip(surge) });
  } else if (shot === 'win') {
    root.DL.installShotState(findVictory(), 0, 'end', '');
  }
  root.__DL_READY = true;
})(window);
