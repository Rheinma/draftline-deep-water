// DRAFTLINE main loop: screens (title / play / help / end), mouse and
// keyboard input, the harbourmaster AI taking its turn step by step, and
// cosmetic animation over the pure rules state (lunges, shakes, sinkings,
// floating damage). The rules in rules.js decide everything; this file only
// shows it and asks the player what to do next.
(function (root) {
  'use strict';
  var R = root.DL.rules, AI = root.DL.ai, REN = root.DL.render;
  var CARD_BY_ID = root.DL.CARD_BY_ID, SFX = root.DL.audio;

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var viewAs = 0; // the human is always player 0 in live play
  var state = null;
  var ui = {
    screen: 'title', selected: null, hover: null, busy: false,
    message: '', targetLanes: null, repairLanes: null, voyage: 'standard', hideHand: false,
    buttons: {}, handRects: [], anim: {}, floaters: [], muted: false
  };
  var timers = [];

  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function turnBannerMessage(st, view) {
    var tide = R.tideNow(st), fc = R.tideForecast(st);
    var mod = (st.tideMods || []).reduce(function (a, m) {
      return st.turn <= m.untilTurn ? a + m.delta : a; }, 0);
    for (var lane = 0; lane < 3; lane++) {
      var ship = st.players[view].lanes[lane];
      if (ship && ship.draft >= 4 && !R.isAfloat(st, view, lane, tide) &&
          fc.some(function (f) { return R.effectiveDraft(st, view, lane) <= f; })) {
        return 'Tide ' + tide + ' — ' + ship.name + ' sits GROUNDED. Forecast ' +
          fc.join(' → ') + ': plan the refloat.';
      }
    }
    if (mod > 0) return 'SURGE +' + mod + ' — tide ' + tide + ' lifts both fleets.';
    if (mod < 0) return 'EBB ' + mod + ' — tide ' + tide + ' grounds heavy ships.';
    return 'Round ' + R.roundOf(st) + ' — tide ' + tide + ', forecast ' + fc.join(' → ') +
      '. Ships with draft ≤ ' + tide + ' attack tonight.';
  }
  root.DL.turnBannerMessage = turnBannerMessage;

  function newMatch(seed) {
    clearTimers();
    state = R.newGame(seed, ui.voyage);
    ui.screen = 'play';
    ui.selected = null; ui.busy = false; ui.anim = {}; ui.floaters = [];
    ui.message = turnBannerMessage(state, viewAs);
    SFX.coin();
  }

  function refreshTargets() {
    ui.targetLanes = null; ui.repairLanes = null;
    if (ui.selected == null || !state) return;
    var card = CARD_BY_ID[state.players[viewAs].hand[ui.selected]];
    if (!card) return;
    if (card.kind === 'ship') {
      var me = state.players[viewAs];
      var allFull = me.lanes.every(function (x) { return !!x; });
      ui.targetLanes = [0, 1, 2].filter(function (l) {
        return !me.lanes[l] || (allFull && !R.isAfloat(state, viewAs, l));
      });
    } else if (card.spell === 'repair') {
      ui.repairLanes = [0, 1, 2].filter(function (l) { return !!state.players[viewAs].lanes[l]; });
    }
  }

  function describeSelection() {
    var card = CARD_BY_ID[state.players[viewAs].hand[ui.selected]];
    var tide = R.tideNow(state);
    if (card.kind === 'ship') {
      ui.message = card.draft <= tide
        ? card.name + ' is afloat at tide ' + tide + ' — click a dock to deploy.'
        : card.name + ' needs tide ' + card.draft + ' (now ' + tide + ') — it would sit GROUNDED. Click a dock anyway, or Esc.';
    } else if (card.spell === 'repair') {
      ui.message = 'Repair: click one of your ships, or your Harbor in the left rail (+3).';
    } else {
      ui.message = card.name + ': click the card again to cast.';
    }
  }

  function floater(x, y, str, color, size) {
    ui.floaters.push({ x: x, y: y, str: str, color: color, size: size || 40, k: 0, born: performance.now() });
  }
  function dockCenter(who, lane) {
    return { x: REN.LANE_X[lane], y: (who === viewAs ? REN.PLAYER_Y : REN.ENEMY_Y) + 60 };
  }

  function animateEvents(events, done) {
    var delay = 0;
    events.forEach(function (ev) {
      later(delay, function () {
        var c;
        if (ev.type === 'deploy') { SFX.deploy(); SFX.splash(); }
        else if (ev.type === 'attackShip' || ev.type === 'attackHarbor') {
          SFX.attack();
          ui.anim[ev.who + ':' + ev.lane] = { kind: 'lunge', k: 0, born: performance.now() };
          c = dockCenter(1 - ev.who, ev.lane);
          if (ev.type === 'attackHarbor') {
            SFX.harborHit();
            floater(ev.who === viewAs ? 110 : 110, ev.who === viewAs ? 150 : 486,
              '-' + ev.amount + ' ♥', '#ff8a80', 44);
          } else {
            ui.anim[(1 - ev.who) + ':' + ev.lane] = { kind: ev.sunk ? 'sink' : 'shake',
              ship: ev.sunkShip || null, k: 0, born: performance.now() };
            floater(c.x, c.y, '-' + ev.amount, '#ff8a80', 42);
            if (ev.sunk) { SFX.sink(); floater(c.x, c.y - 52, 'SUNK!', '#ffd54f', 34); }
          }
        } else if (ev.type === 'grounded') {
          SFX.grounded();
          c = dockCenter(ev.who, ev.lane);
          floater(c.x, c.y - 30, 'GROUNDED', '#f0a49e', 26);
        } else if (ev.type === 'tideSpell') { SFX.spell(); SFX.splash(); }
        else if (ev.type === 'storm' || ev.type === 'stormHit') {
          SFX.attack();
          if (ev.type === 'stormHit') {
            c = dockCenter(ev.who, ev.lane);
            floater(c.x, c.y, '-' + ev.amount + ' ⛈', '#ffe9a8', 38);
            if (ev.sunk) { SFX.sink();
              ui.anim[ev.who + ':' + ev.lane] = { kind: 'sink', ship: ev.sunkShip || null, k: 0, born: performance.now() };
              floater(c.x, c.y - 52, 'SUNK!', '#ffd54f', 34); }
          }
        } else if (ev.type === 'repairShip' || ev.type === 'repairHarbor') {
          SFX.coin();
          c = ev.type === 'repairShip' ? dockCenter(ev.who, ev.lane) : { x: 110, y: ev.who === viewAs ? 486 : 150 };
          floater(c.x, c.y, '+3', '#7fe3b0', 38);
        } else if (ev.type === 'wake') {
          floater(110, ev.who === viewAs ? 150 : 486, 'WAKE -2 ♥', '#ffd54f', 34);
        } else if (ev.type === 'refloat' || ev.type === 'scout' || ev.type === 'bulwark' || ev.type === 'refit') {
          c = dockCenter(ev.who, ev.lane);
          floater(c.x, c.y - 46, ev.type.toUpperCase() + (ev.type === 'bulwark' ? ' +2 ♥' : ''),
            '#ffd54f', 28);
          SFX.coin();
        } else if (ev.type === 'fatigue') {
          floater(110, ev.who === viewAs ? 486 : 150, 'No cards! -' + ev.amount + ' ♥', '#ff8a80', 30);
        }
      });
      delay += ev.type === 'deploy' ? 260 : 420;
    });
    later(delay + 350, function () { ui.anim = {}; if (done) done(); });
  }

  function afterAction() {
    ui.selected = null; refreshTargets();
    if (state.winner !== null) {
      ui.screen = 'end'; ui.busy = false;
      if (state.winner === viewAs) SFX.win(); else if (state.winner !== 'draw') SFX.lose();
      return true;
    }
    return false;
  }

  function humanPlay(play) {
    var events = R.playCard(state, viewAs, play);
    if (!events) { SFX.error(); return; }
    ui.busy = true;
    animateEvents(events, function () {
      ui.busy = false;
      if (!afterAction()) {
        ui.message = 'Coins left: ' + state.players[viewAs].coins +
          '. Play more cards or END TURN — afloat ships attack when you end.';
      }
    });
  }

  function humanEndTurn() {
    if (ui.busy || ui.screen !== 'play') return;
    ui.selected = null; refreshTargets();
    ui.busy = true;
    ui.message = 'Your afloat ships attack…';
    var events = R.endTurn(state);
    animateEvents(events, function () {
      if (afterAction()) return;
      ui.message = 'Enemy turn — tide ' + R.tideNow(state) + '.';
      later(450, aiTurn);
    });
  }

  function aiTurn() {
    if (state.winner !== null) { afterAction(); return; }
    var rng = Math.random;
    var step = function () {
      if (state.winner !== null) { afterAction(); return; }
      var action = AI.aiNextAction(state, 1 - viewAs, rng);
      if (!action) {
        ui.message = 'Enemy ships attack…';
        var events = R.endTurn(state);
        animateEvents(events, function () {
          ui.busy = false;
          if (afterAction()) return;
          ui.message = turnBannerMessage(state, viewAs);
          SFX.coin();
        });
        return;
      }
      var cardId = state.players[1 - viewAs].hand[action.handIndex];
      var events = R.playCard(state, 1 - viewAs, action);
      if (!events) { // should not happen; end the turn safely
        R.endTurn(state); ui.busy = false; return;
      }
      ui.message = 'Enemy plays ' + CARD_BY_ID[cardId].name + '.';
      animateEvents(events, function () { later(240, step); });
    };
    step();
  }

  // ---- input ----------------------------------------------------------------
  function toGame(ev) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * REN.W / rect.width,
      y: (ev.clientY - rect.top) * REN.H / rect.height
    };
  }
  function inRect(p, r) { return r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

  canvas.addEventListener('pointermove', function (ev) {
    var p = toGame(ev);
    ui.hover = null;
    if (ui.screen === 'play' && !ui.busy) {
      ui.handRects.forEach(function (r, i) {
        if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 34 && p.y <= r.y + r.h) ui.hover = i;
      });
    }
  });

  canvas.addEventListener('pointerdown', function (ev) {
    SFX.unlock();
    var p = toGame(ev);
    if (ui.screen === 'help') { ui.screen = ui.helpReturn || 'title'; return; }
    if (ui.screen === 'title') {
      (ui.buttons.voyages || []).forEach(function (b) {
        if (inRect(p, b)) { ui.voyage = b.id; SFX.select(); }
      });
      if (inRect(p, ui.buttons.play)) newMatch();
      return;
    }
    if (ui.screen === 'end') {
      if (inRect(p, ui.buttons.playAgain)) newMatch();
      return;
    }
    if (ui.screen !== 'play' || ui.busy) return;
    if (inRect(p, ui.buttons.endTurn)) { humanEndTurn(); return; }
    var me = state.players[viewAs];
    // dock click?
    for (var lane = 0; lane < 3; lane++) {
      var dx = REN.LANE_X[lane] - REN.LANE_W / 2;
      if (p.x >= dx && p.x <= dx + REN.LANE_W && p.y >= REN.PLAYER_Y && p.y <= REN.PLAYER_Y + REN.PLAQUE_H) {
        if (ui.selected != null) {
          var card = CARD_BY_ID[me.hand[ui.selected]];
          if (card.kind === 'ship' && ui.targetLanes && ui.targetLanes.indexOf(lane) >= 0) { humanPlay({ handIndex: ui.selected, lane: lane }); return; }
          if (card.spell === 'repair' && me.lanes[lane]) { humanPlay({ handIndex: ui.selected, target: { lane: lane } }); return; }
        }
        return;
      }
    }
    // harbour click for repair
    if (ui.selected != null && p.x < 216 && p.y > 440 && p.y < 545) {
      var sel = CARD_BY_ID[me.hand[ui.selected]];
      if (sel && sel.spell === 'repair') { humanPlay({ handIndex: ui.selected, target: 'harbor' }); return; }
    }
    // hand card click?
    for (var i = me.hand.length - 1; i >= 0; i--) {
      var r = ui.handRects[i];
      if (r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 34 && p.y <= r.y + r.h) {
        var c = CARD_BY_ID[me.hand[i]];
        if (c.cost > me.coins) { SFX.error(); ui.message = c.name + ' costs ' + c.cost + ' — you have ' + me.coins + ' coins.'; return; }
        if (ui.selected === i) {
          if (c.kind === 'spell' && c.spell !== 'repair') { humanPlay({ handIndex: i }); return; }
          ui.selected = null; refreshTargets();
          ui.message = 'Deselected.';
          return;
        }
        ui.selected = i; SFX.select(); refreshTargets(); describeSelection();
        return;
      }
    }
    ui.selected = null; refreshTargets();
  });

  document.addEventListener('keydown', function (ev) {
    SFX.unlock();
    var key = ev.key.toLowerCase();
    if (key === 'm') { ui.muted = SFX.toggleMute(); return; }
    if (key === 'h') {
      if (ui.screen === 'help') ui.screen = ui.helpReturn || 'title';
      else { ui.helpReturn = ui.screen; ui.screen = 'help'; }
      return;
    }
    if (ui.screen === 'title') {
      if (key === '1' || key === '2' || key === '3') {
        ui.voyage = R.VOYAGES[Number(key) - 1].id; SFX.select(); return;
      }
      if (key === 'enter' || key === ' ') { newMatch(); return; }
    }
    if (ui.screen === 'end' && (key === 'enter' || key === 'r' || key === ' ')) { newMatch(); return; }
    if (ui.screen !== 'play' || ui.busy) return;
    var me = state.players[viewAs];
    if (key === 'escape') { ui.selected = null; refreshTargets(); return; }
    if (key === ' ' || key === 'enter') {
      if (ui.selected != null) {
        var c = CARD_BY_ID[me.hand[ui.selected]];
        if (c.kind === 'spell' && c.spell !== 'repair') { humanPlay({ handIndex: ui.selected }); return; }
      }
      humanEndTurn(); return;
    }
    var num = parseInt(key, 10);
    if (num >= 1 && num <= me.hand.length) {
      var card = CARD_BY_ID[me.hand[num - 1]];
      if (card.cost > me.coins) { SFX.error(); return; }
      ui.selected = num - 1; SFX.select(); refreshTargets(); describeSelection();
      return;
    }
    var laneKeys = { a: 0, s: 1, d: 2 };
    if (key in laneKeys && ui.selected != null) {
      var lane = laneKeys[key];
      var sel = CARD_BY_ID[me.hand[ui.selected]];
      if (sel.kind === 'ship' && ui.targetLanes && ui.targetLanes.indexOf(lane) >= 0) humanPlay({ handIndex: ui.selected, lane: lane });
      else if (sel.spell === 'repair' && me.lanes[lane]) humanPlay({ handIndex: ui.selected, target: { lane: lane } });
      else SFX.error();
    }
  });

  // ---- frame loop -------------------------------------------------------------
  function frame(now) {
    var t = now / 1000;
    Object.keys(ui.anim).forEach(function (k) {
      ui.anim[k].k = Math.min(1, (now - ui.anim[k].born) / 520);
    });
    ui.floaters = ui.floaters.filter(function (f) {
      f.k = (now - f.born) / 1100;
      return f.k < 1;
    });
    if (ui.screen === 'title') REN.drawTitle(ctx, ui, t);
    else if (ui.screen === 'help') {
      if (state && ui.helpReturn !== 'title') REN.drawTable(ctx, state, viewAs, ui, t);
      else REN.drawTitle(ctx, ui, t);
      REN.drawHelp(ctx, ui);
    } else if (ui.screen === 'end' && state) REN.drawEnd(ctx, state, viewAs, ui, t);
    else if (state) REN.drawTable(ctx, state, viewAs, ui, t);
    requestAnimationFrame(frame);
  }

  // Screenshot / debug hook (debug.js): install a frozen real game state.
  root.DL.installShotState = function (shotState, shotViewAs, screen, message, opts) {
    clearTimers();
    state = shotState;
    viewAs = shotViewAs;
    ui.screen = screen;
    ui.busy = false; ui.anim = {}; ui.floaters = [];
    ui.selected = opts && opts.selected != null ? opts.selected : null;
    ui.voyage = shotState.voyage || ui.voyage;
    ui.message = message || '';
    refreshTargets();
  };
  root.DL.getUi = function () { return ui; };

  requestAnimationFrame(frame);
})(window);
