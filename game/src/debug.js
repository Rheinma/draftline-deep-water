// DRAFTLINE screenshot scenes (?shot=cover|title|win|lose&seed=N).
// Every scene is a real game state reached by playing the actual rules with
// the actual AI on both sides — nothing is hand-placed. The cover searches
// forward from the given seed for the first mid-game moment that shows the
// whole dilemma at once: both fleets out, one heavy ship GROUNDED in the mud,
// other ships AFLOAT, both harbours damaged, a full hand to choose from.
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

  function coverWorthy(state) {
    if (state.winner !== null || R.activePlayer(state) !== 0) return false;
    if (R.roundOf(state) < 5) return false;
    var tide = R.tideNow(state);
    var ships = 0, groundedHeavy = 0, afloat = 0, names = {};
    state.players.forEach(function (p) {
      p.lanes.forEach(function (s) {
        if (!s) return;
        ships++; names[s.cardId] = true;
        if (s.draft > tide && s.draft >= 4) groundedHeavy++;
        if (s.draft <= tide) afloat++;
      });
    });
    var handShips = state.players[0].hand.filter(function (id) {
      return root.DL.CARD_BY_ID[id].kind === 'ship';
    }).length;
    return ships >= 5 && groundedHeavy >= 1 && afloat >= 2 &&
      Object.keys(names).length >= 4 && handShips >= 2 &&
      state.players[0].hand.length >= 4 &&
      state.players[0].harbor < 20 && state.players[1].harbor < 23 &&
      state.players[0].harbor >= 8 && state.players[1].harbor >= 8;
  }

  function findCover() {
    for (var seed = baseSeed; seed < baseSeed + 400; seed++) {
      var state = R.newGame(seed);
      var rng = R.mulberry32(seed * 31 + 5);
      var guard = 0;
      while (state.winner === null && guard++ < 60) {
        if (coverWorthy(state)) return state;
        playAiTurn(state, rng);
      }
    }
    return R.newGame(baseSeed);
  }

  function findFinished() {
    for (var seed = baseSeed; seed < baseSeed + 50; seed++) {
      var state = R.newGame(seed);
      var rng = R.mulberry32(seed * 17 + 3);
      var guard = 0;
      while (state.winner === null && guard++ < 200) playAiTurn(state, rng);
      if (state.winner === 0 || state.winner === 1) return state;
    }
    return R.newGame(baseSeed);
  }

  if (shot === 'title') {
    root.DL.installShotState(R.newGame(baseSeed), 0, 'title', '');
  } else if (shot === 'cover') {
    var cover = findCover();
    var tide = R.tideNow(cover);
    root.DL.installShotState(cover, 0, 'play',
      'Tide ' + tide + ' — the heavy ship sits GROUNDED. Forecast ' +
      R.tideForecast(cover).join(' → ') + ': plan the refloat.');
  } else if (shot === 'win' || shot === 'lose') {
    var finished = findFinished();
    var viewAs = shot === 'win' ? finished.winner : 1 - finished.winner;
    root.DL.installShotState(finished, viewAs, 'end', '');
  }
  root.__DL_READY = true;
})(window);
