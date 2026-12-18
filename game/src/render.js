// DRAFTLINE rendering: one 1280x720 canvas, layout bands reserved before any
// decoration. Left rail = hook, harbours, tide forecast, coins, End Turn (the
// glance band). Table = enemy hand, three docks, the water strip, your docks.
// Bottom band = your hand; panels sit in reserved bands clear of docks.
// A grounded ship reads three ways at once: tilted hull sitting in brown mud,
// a low waterline, and a red GROUNDED plate. An afloat ship bobs on blue
// water with a teal AFLOAT plate. Colour is never the only signal.
(function (root) {
  'use strict';
  var R = root.DL.rules, CARD_BY_ID = root.DL.CARD_BY_ID;

  var W = 1280, H = 720;
  var LANE_X = [397, 744, 1091];       // dock centres
  var LANE_W = 330, PLAQUE_H = 142;
  var ENEMY_Y = 108, WATER_Y = 258, WATER_H = 48, PLAYER_Y = 314;
  var HAND_Y = 502, CARD_W = 156, CARD_H = 212;
  var RAIL_X = 16, RAIL_W = 198;
  var FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';

  var COL = {
    deep: '#0b2233', sea: '#11405e', seaLight: '#1b5a7d', foam: '#cfe9f5',
    ink: '#10222e', paper: '#f7efdb', paperDim: '#e9dcbc', gold: '#f2b544',
    teal: '#1f9d8a', red: '#d64541', mud: '#6b5136', mudDark: '#4c3823',
    plate: 'rgba(8,28,42,0.88)', plateLine: 'rgba(207,233,245,0.35)'
  };

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px ' + FONT;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
  }
  function plate(ctx, x, y, w, h, fill) {
    rr(ctx, x, y, w, h, 14);
    ctx.fillStyle = fill || COL.plate; ctx.fill();
    ctx.strokeStyle = COL.plateLine; ctx.lineWidth = 2; ctx.stroke();
  }

  // ---- ship illustration: procedural hull, masts and sails ----------------
  function drawShip(ctx, card, cx, cy, scale, opts) {
    opts = opts || {};
    var s = scale * (card.scale || 1);
    ctx.save();
    ctx.translate(cx, cy);
    if (opts.tilt) ctx.rotate(opts.tilt);
    if (opts.flip) ctx.scale(-1, 1);
    var hullW = 150 * s, hullH = 34 * s;
    // masts + sails
    var sails = card.sails || 2;
    for (var i = 0; i < sails; i++) {
      var mx = (i - (sails - 1) / 2) * 38 * s;
      var mastH = (86 - Math.abs(i - (sails - 1) / 2) * 14) * s;
      ctx.strokeStyle = '#3d2c1c'; ctx.lineWidth = Math.max(2, 4 * s);
      ctx.beginPath(); ctx.moveTo(mx, -hullH * 0.4); ctx.lineTo(mx, -hullH * 0.4 - mastH); ctx.stroke();
      // billowing sail
      ctx.beginPath();
      ctx.moveTo(mx, -hullH * 0.4 - mastH);
      ctx.quadraticCurveTo(mx + 30 * s, -hullH * 0.4 - mastH * 0.55, mx + 4 * s, -hullH * 0.4 - mastH * 0.12);
      ctx.lineTo(mx, -hullH * 0.4 - mastH * 0.12);
      ctx.closePath();
      ctx.fillStyle = card.sailColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,34,46,0.35)'; ctx.lineWidth = 1.5; ctx.stroke();
      // pennant
      ctx.beginPath();
      ctx.moveTo(mx, -hullH * 0.4 - mastH);
      ctx.lineTo(mx + 20 * s, -hullH * 0.4 - mastH + 6 * s);
      ctx.lineTo(mx, -hullH * 0.4 - mastH + 12 * s);
      ctx.closePath();
      ctx.fillStyle = opts.enemy ? '#d64541' : '#1f9d8a';
      ctx.fill();
    }
    // silhouette by draft class: lateen skiffs, ram/bulwark midships,
    // stern-castle heavies with gunports and a lantern for the PILOT.
    if (card.id === 'lantern-cutter') {
      ctx.beginPath(); ctx.arc(0, -hullH * 0.4 - 92 * s, 10 * s, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,214,90,0.35)'; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -hullH * 0.4 - 92 * s, 5.5 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#ffd65a'; ctx.fill();
    }
    if (card.draft >= 4) {
      ctx.fillStyle = card.hullColor;
      ctx.fillRect(-hullW * 0.52, -hullH * 1.15, hullW * 0.24, hullH * 0.75);
      ctx.fillRect(-hullW * 0.48, -hullH * 1.55, hullW * 0.17, hullH * 0.5);
      ctx.strokeStyle = 'rgba(10,20,28,0.55)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(-hullW * 0.52, -hullH * 1.15, hullW * 0.24, hullH * 0.75);
    }
    if (card.id === 'salt-sloop') {
      ctx.beginPath();
      ctx.moveTo(hullW * 0.42, hullH * 0.25); ctx.lineTo(hullW * 0.72, hullH * 0.42);
      ctx.lineTo(hullW * 0.4, hullH * 0.55); ctx.closePath();
      ctx.fillStyle = '#c9973f'; ctx.fill();
    }
    if (card.id === 'brine-brigantine') {
      ctx.fillStyle = 'rgba(20,16,40,0.85)';
      for (var sh = -2; sh <= 2; sh++) ctx.fillRect(sh * hullW * 0.17 - 5 * s, -hullH * 0.95, 10 * s, 16 * s);
    }
    if (card.draft <= 2) {
      ctx.strokeStyle = '#3d2c1c'; ctx.lineWidth = Math.max(2, 3.5 * s);
      ctx.beginPath(); ctx.moveTo(hullW * 0.4, -hullH * 0.5);
      ctx.lineTo(hullW * 0.68, -hullH * 1.05); ctx.stroke();
    }
    // hull
    ctx.beginPath();
    ctx.moveTo(-hullW / 2, -hullH * 0.55);
    ctx.lineTo(hullW / 2, -hullH * 0.55);
    ctx.quadraticCurveTo(hullW * 0.38, hullH * 0.75, hullW * 0.16, hullH * 0.8);
    ctx.lineTo(-hullW * 0.22, hullH * 0.8);
    ctx.quadraticCurveTo(-hullW * 0.42, hullH * 0.6, -hullW / 2, -hullH * 0.55);
    ctx.closePath();
    ctx.fillStyle = card.hullColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,28,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    // deck stripe + portholes
    ctx.fillStyle = COL.gold;
    ctx.fillRect(-hullW / 2 + 4 * s, -hullH * 0.55, hullW - 8 * s, 6 * s);
    if (card.draft >= 4) {
      for (var p = -2; p <= 2; p++) {
        ctx.fillStyle = '#14100c';
        ctx.fillRect(p * hullW * 0.16 - 5 * s, hullH * 0.0, 10 * s, 10 * s);
        ctx.strokeStyle = COL.gold; ctx.lineWidth = 1.2;
        ctx.strokeRect(p * hullW * 0.16 - 5 * s, hullH * 0.0, 10 * s, 10 * s);
      }
    } else {
      ctx.fillStyle = '#ffe9a8';
      for (var p2 = -2; p2 <= 2; p2++) {
        ctx.beginPath();
        ctx.arc(p2 * hullW * 0.16, hullH * 0.08, 4.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (opts.grounded) {
      ctx.fillStyle = 'rgba(76,56,35,0.28)';
      ctx.fillRect(-hullW * 0.55, -hullH * 1.7, hullW * 1.1, hullH * 2.6);
    }
    ctx.restore();
  }

  function drawWaterline(ctx, x, y, w, tide, grounded, t) {
    // mud bed always at the bottom; water height follows the tide 1..5
    ctx.fillStyle = COL.mudDark;
    ctx.fillRect(x, y + 34, w, 14);
    ctx.fillStyle = COL.mud;
    for (var i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(x + 14 + i * (w - 28) / 6, y + 36, 16, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    var level = y + 40 - tide * 7; // tide 5 nearly covers the mud
    ctx.fillStyle = grounded ? 'rgba(27,90,125,0.55)' : 'rgba(27,110,155,0.85)';
    ctx.beginPath();
    ctx.moveTo(x, y + 48);
    ctx.lineTo(x, level);
    for (var px = 0; px <= w; px += 16) {
      ctx.lineTo(x + px, level + Math.sin((px + t * 40) / 26) * 2.4);
    }
    ctx.lineTo(x + w, y + 48);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(207,233,245,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (var qx = 0; qx <= w; qx += 16) {
      var wy = level + Math.sin((qx + t * 40) / 26) * 2.4;
      if (qx === 0) ctx.moveTo(x + qx, wy); else ctx.lineTo(x + qx, wy);
    }
    ctx.stroke();
  }

  // ---- dock plaque ---------------------------------------------------------
  function drawDock(ctx, state, who, lane, viewAs, ui, t) {
    var cx = LANE_X[lane];
    var y = who === viewAs ? PLAYER_Y : ENEMY_Y;
    var x = cx - LANE_W / 2;
    var ship = state.players[who].lanes[lane];
    var tide = R.tideNow(state);
    var ghostAnim = ui.anim && ui.anim[who + ':' + lane];
    if (!ship && ghostAnim && ghostAnim.kind === 'sink' && ghostAnim.ship) ship = ghostAnim.ship;
    var targetable = ui.targetLanes && ui.targetLanes.indexOf(lane) >= 0 && who === viewAs;
    var repairTarget = ui.repairLanes && ui.repairLanes.indexOf(lane) >= 0 && who === viewAs;

    rr(ctx, x, y, LANE_W, PLAQUE_H, 16);
    ctx.fillStyle = ship ? 'rgba(247,239,219,0.97)' : 'rgba(17,64,94,0.55)';
    ctx.fill();
    ctx.strokeStyle = targetable || repairTarget ? COL.gold : (ship ? 'rgba(16,34,46,0.5)' : 'rgba(207,233,245,0.4)');
    ctx.lineWidth = targetable || repairTarget ? 5 : 2;
    if (!ship && !targetable) ctx.setLineDash([8, 7]);
    ctx.stroke(); ctx.setLineDash([]);

    if (!ship) {
      text(ctx, '⚓', cx, y + 52, 44, 'rgba(207,233,245,0.75)', 'center', 400);
      text(ctx, targetable ? 'DEPLOY HERE' : 'EMPTY DOCK', cx, y + 102, 22,
        targetable ? COL.gold : 'rgba(207,233,245,0.8)', 'center', 800);
      return;
    }
    var card = CARD_BY_ID[ship.cardId];
    var realShip = state.players[who].lanes[lane];
    var afloat = realShip ? R.isAfloat(state, who, lane, tide) : ship.draft <= tide;
    var effDraft = realShip ? R.effectiveDraft(state, who, lane) : ship.draft;
    var effPower = realShip ? R.effectivePower(state, who, lane, tide) : ship.power;
    var anim = ui.anim && ui.anim[who + ':' + lane];
    var lunge = 0, shakeX = 0, alpha = 1;
    if (anim) {
      if (anim.kind === 'lunge') lunge = Math.sin(Math.min(1, anim.k) * Math.PI) * 34 * (who === viewAs ? -1 : 1);
      if (anim.kind === 'shake') shakeX = Math.sin(anim.k * 40) * 5 * (1 - anim.k);
      if (anim.kind === 'sink') alpha = Math.max(0, 1 - anim.k);
    }
    ctx.save();
    ctx.globalAlpha = alpha;
    // art window with waterline
    ctx.save();
    rr(ctx, x + 8, y + 8, 150, PLAQUE_H - 16, 12); ctx.clip();
    var grad = ctx.createLinearGradient(0, y, 0, y + PLAQUE_H);
    grad.addColorStop(0, afloat ? '#9fd3e8' : '#c9b48a');
    grad.addColorStop(1, afloat ? '#2e7fa8' : '#8a6f47');
    ctx.fillStyle = grad; ctx.fillRect(x + 8, y + 8, 150, PLAQUE_H - 16);
    var bob = afloat ? Math.sin(t * 2 + lane * 1.7 + who * 3) * 3 : 0;
    drawShip(ctx, card, x + 83 + shakeX, y + 86 + bob + lunge * 0.4 + (anim && anim.kind === 'sink' ? anim.k * 18 : 0), 0.88,
      { grounded: !afloat, tilt: afloat ? Math.sin(t * 1.6 + lane) * 0.02 : 0.07, enemy: who !== viewAs, flip: who !== viewAs });
    drawWaterline(ctx, x + 8, y + PLAQUE_H - 56, 150, tide, !afloat, t + lane);
    ctx.restore();
    // state plate along the water band at the art-window foot, clear of
    // sails, masts and pennants: word + colour + tilt, never colour alone
    rr(ctx, x + 12, y + PLAQUE_H - 34, 142, 22, 8);
    ctx.fillStyle = afloat ? COL.teal : COL.red; ctx.fill();
    text(ctx, afloat ? '≈ AFLOAT' : '▾ GROUNDED', x + 12 + 71, y + PLAQUE_H - 22, 14, '#ffffff', 'center', 800);
    // name + stats, numerals in invariant slots
    var nameSize = 24;
    ctx.font = '800 ' + nameSize + 'px ' + FONT;
    while (ctx.measureText(ship.name).width > LANE_W - 176 && nameSize > 16) {
      nameSize -= 1; ctx.font = '800 ' + nameSize + 'px ' + FONT;
    }
    text(ctx, ship.name, x + 168, y + 24, nameSize, COL.ink, 'left', 800);
    if (card.trait) {
      var traitLabel = { SCOUT: 'SCOUT draw', PILOT: 'PILOT -1≋', RAM: 'RAM +2⚔',
        SHOAL: 'SHOAL +1⚔', BULWARK: 'BULWARK +2♥', REFLOAT: 'REFLOAT +2⚔',
        WAKE: 'WAKE 2♥' }[card.trait] || card.trait;
      rr(ctx, x + 168, y + 38, 132, 22, 8);
      ctx.fillStyle = '#173d57'; ctx.fill();
      text(ctx, traitLabel, x + 168 + 66, y + 50, 14, COL.gold, 'center', 800);
    }
    var rows = [
      ['⚔', 'PWR', effPower, effPower > ship.power ? '#b8860b' : '#b23a2e'],
      ['♥', 'HULL', ship.hull + '/' + ship.maxHull, ship.hull < ship.maxHull ? '#c96a1b' : '#1c6e4e'],
      ['≋', 'DRAFT', effDraft < ship.draft ? ship.draft + '→' + effDraft : ship.draft,
        effDraft < ship.draft ? '#0f766e' : (afloat ? '#14607e' : COL.red)]
    ];
    rows.forEach(function (row, i) {
      var ry = y + 76 + i * 27;
      text(ctx, row[0], x + 170, ry, 22, row[3], 'left', 700);
      text(ctx, row[1], x + 198, ry, 16, '#5a4a33', 'left', 800);
      text(ctx, String(row[2]), x + LANE_W - 14, ry, 28, row[3], 'right', 800);
    });
    if (targetable && realShip) {
      rr(ctx, x + 3, y + 3, LANE_W - 6, PLAQUE_H - 6, 14);
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 5; ctx.setLineDash([10, 7]); ctx.stroke(); ctx.setLineDash([]);
      text(ctx, 'REFIT', x + LANE_W - 42, y + 18, 16, '#8a5a14', 'center', 800);
    }
    if (repairTarget) {
      rr(ctx, x + 3, y + 3, LANE_W - 6, PLAQUE_H - 6, 14);
      ctx.strokeStyle = COL.teal; ctx.lineWidth = 5; ctx.stroke();
    }
    ctx.restore();
  }

  // ---- hand card -----------------------------------------------------------
  function handLayout(count) {
    var spacing = count <= 5 ? 166 : Math.min(166, 800 / Math.max(1, count - 1));
    var total = spacing * (count - 1) + CARD_W;
    var startX = 716 - total / 2;
    var rects = [];
    for (var i = 0; i < count; i++) rects.push({ x: startX + i * spacing, y: HAND_Y, w: CARD_W, h: CARD_H });
    return rects;
  }

  function wrapText(ctx, str, x, y, maxW, size, color, lineH, maxLines) {
    ctx.font = '600 ' + size + 'px ' + FONT;
    var words = str.split(' '), lines = [], line = '';
    words.forEach(function (word) {
      var trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > maxW && line) { lines.push(line); line = word; }
      else line = trial;
    });
    if (line) lines.push(line);
    lines.slice(0, maxLines || 3).forEach(function (l, i) {
      text(ctx, l, x, y + i * lineH, size, color, 'center', 600);
    });
    return Math.min(lines.length, maxLines || 3);
  }

  function drawHandCard(ctx, card, rect, opts) {
    var x = rect.x, y = rect.y - (opts.lift || 0);
    ctx.save();
    if (opts.dim) ctx.globalAlpha = 0.55;
    // shadow + body
    rr(ctx, x + 3, y + 6, CARD_W, CARD_H, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fill();
    rr(ctx, x, y, CARD_W, CARD_H, 14);
    ctx.fillStyle = COL.paper; ctx.fill();
    ctx.strokeStyle = opts.selected ? COL.gold : 'rgba(16,34,46,0.65)';
    ctx.lineWidth = opts.selected ? 6 : 2.5; ctx.stroke();
    // art window
    ctx.save();
    rr(ctx, x + 8, y + 44, CARD_W - 16, 74, 10); ctx.clip();
    var grad = ctx.createLinearGradient(0, y + 44, 0, y + 118);
    grad.addColorStop(0, card.kind === 'ship' ? '#a8d8ec' : '#2a4a6e');
    grad.addColorStop(1, card.kind === 'ship' ? '#2e7fa8' : '#142f47');
    ctx.fillStyle = grad; ctx.fillRect(x + 8, y + 44, CARD_W - 16, 74);
    if (card.kind === 'ship') {
      drawShip(ctx, card, x + CARD_W / 2, y + 78, 0.58, { enemy: false });
      ctx.fillStyle = 'rgba(27,110,155,0.55)';
      ctx.fillRect(x + 8, y + 108, CARD_W - 16, 10);
    } else {
      var glyph = { tideUp: '≋↑', tideDown: '≋↓', storm: '⛈', repair: '✚' }[card.spell] || '✦';
      text(ctx, glyph, x + CARD_W / 2, y + 82, 52, card.spell === 'repair' ? '#7fe3b0' : '#ffe9a8', 'center', 800);
    }
    ctx.restore();
    // name (right of the cost coin)
    var nameSize = 22;
    ctx.font = '800 ' + nameSize + 'px ' + FONT;
    while (ctx.measureText(card.name).width > CARD_W - 60 && nameSize > 14) {
      nameSize -= 1; ctx.font = '800 ' + nameSize + 'px ' + FONT;
    }
    text(ctx, card.name, x + 52, y + 27, nameSize, COL.ink, 'left', 800);
    // cost coin, invariant top-left corner
    ctx.beginPath(); ctx.arc(x + 26, y + 26, 21, 0, Math.PI * 2);
    ctx.fillStyle = opts.affordable ? COL.gold : '#b9a888'; ctx.fill();
    ctx.strokeStyle = '#8a5a14'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, String(card.cost), x + 26, y + 27, 30, '#4a2f05', 'center', 800);
    // rules text, never the only carrier of the decision
    wrapText(ctx, card.text, x + CARD_W / 2, y + 130, CARD_W - 16, 16, '#43505a', 18, 3);
    // stat row: power / hull / draft numerals in fixed slots
    if (card.kind === 'ship') {
      var slots = [
        ['⚔', card.power, '#b23a2e'],
        ['♥', card.hull, '#1c6e4e'],
        ['≋', card.draft, opts.afloatNow ? '#14607e' : COL.red]
      ];
      slots.forEach(function (slot, i) {
        var sx = x + 28 + i * 50;
        text(ctx, slot[0], sx - 13, y + CARD_H - 24, 20, slot[2], 'center', 700);
        text(ctx, String(slot[1]), sx + 11, y + CARD_H - 24, 32, slot[2], 'center', 800);
      });
      // afloat/grounded strip at the art-window foot, hull fully visible
      rr(ctx, x + 8, y + 100, CARD_W - 16, 18, 6);
      ctx.fillStyle = opts.afloatNow ? COL.teal : COL.red; ctx.fill();
      text(ctx, opts.afloatNow ? '≈ AFLOAT' : '▾ GROUNDED', x + CARD_W / 2, y + 110, 13, '#ffffff', 'center', 800);
    } else {
      text(ctx, 'SPELL', x + CARD_W / 2, y + CARD_H - 24, 20, '#6b4a8a', 'center', 800);
    }
    ctx.restore();
    return { x: x, y: y, w: CARD_W, h: CARD_H };
  }

  function drawCardBack(ctx, x, y, w, h) {
    rr(ctx, x, y, w, h, 9);
    ctx.fillStyle = '#173d57'; ctx.fill();
    ctx.strokeStyle = 'rgba(207,233,245,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, x + 5, y + 5, w - 10, h - 10, 7);
    ctx.strokeStyle = 'rgba(242,181,68,0.75)'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, '≋', x + w / 2, y + h / 2 - 6, 30, COL.gold, 'center', 800);
    text(ctx, '⚓', x + w / 2, y + h / 2 + 20, 20, COL.foam, 'center', 400);
  }

  // ---- left rail: the glance band ------------------------------------------
  function drawRail(ctx, state, viewAs, ui, t) {
    var me = state.players[viewAs], foe = state.players[1 - viewAs];
    var tide = R.tideNow(state), forecast = R.tideForecast(state);
    plate(ctx, RAIL_X, 14, RAIL_W, H - 28);
    var cx = RAIL_X + RAIL_W / 2;
    text(ctx, 'DRAFTLINE', cx, 46, 28, COL.foam, 'center', 800);
    text(ctx, 'Big ships need', cx, 76, 19, COL.gold, 'center', 700);
    text(ctx, 'deep water.', cx, 98, 19, COL.gold, 'center', 700);

    // enemy harbour
    text(ctx, 'ENEMY HARBOR', cx, 138, 17, '#f0a49e', 'center', 800);
    text(ctx, '♥ ' + Math.max(0, foe.harbor), cx, 172, 46, foe.harbor <= 6 ? '#ff8a80' : '#ffffff', 'center', 800);

    // tide gauge: five depth segments + forecast numerals
    text(ctx, 'TIDE NOW', cx, 222, 17, COL.foam, 'center', 800);
    for (var i = 0; i < 5; i++) {
      var segY = 316 - i * 17;
      rr(ctx, cx - 72, segY, 88, 13, 5);
      ctx.fillStyle = i < tide ? '#35a6d8' : 'rgba(207,233,245,0.16)';
      ctx.fill();
    }
    text(ctx, String(tide), cx + 50, 282, 54, '#ffffff', 'center', 800);
    var activeMod = (state.tideMods || []).reduce(function (a, m) {
      return state.turn <= m.untilTurn ? a + m.delta : a; }, 0);
    if (activeMod !== 0) {
      rr(ctx, cx - 62, 332, 124, 26, 9);
      ctx.fillStyle = activeMod > 0 ? COL.gold : '#7cc7e8'; ctx.fill();
      text(ctx, (activeMod > 0 ? '+' : '') + activeMod + (activeMod > 0 ? ' SURGE' : ' EBB'),
        cx, 346, 16, '#10222e', 'center', 800);
    }
    text(ctx, 'NEXT TIDES', cx, 372, 16, COL.foam, 'center', 800);
    forecast.forEach(function (f, i) {
      var fx = cx - 60 + i * 60;
      rr(ctx, fx - 22, 386, 44, 52, 10);
      ctx.fillStyle = 'rgba(27,90,125,0.75)'; ctx.fill();
      ctx.strokeStyle = COL.plateLine; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, String(f), fx, 404, 32, '#ffffff', 'center', 800);
      for (var d = 0; d < 5; d++) {
        ctx.beginPath(); ctx.arc(fx - 14 + d * 7, 428, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = d < f ? COL.gold : 'rgba(207,233,245,0.3)'; ctx.fill();
      }
      if (i < 2) text(ctx, '›', fx + 30, 412, 18, COL.foam, 'center', 800);
    });

    // your harbour + coins (glows as a target while Repair is selected)
    var repairSel = ui.selected != null && state.players[viewAs].hand[ui.selected] === 'repair';
    if (repairSel) {
      rr(ctx, RAIL_X + 8, 456, RAIL_W - 16, 82, 12);
      ctx.strokeStyle = COL.gold; ctx.lineWidth = 4; ctx.stroke();
    }
    text(ctx, 'YOUR HARBOR', cx, 474, 17, '#9fe8c9', 'center', 800);
    text(ctx, '♥ ' + Math.max(0, me.harbor), cx, 508, 46, me.harbor <= 6 ? '#ff8a80' : '#ffffff', 'center', 800);
    var coinStr = '';
    for (var c = 0; c < R.COIN_MAX; c++) coinStr += c < me.coins ? '●' : '○';
    text(ctx, coinStr, cx - 34, 552, 22, COL.gold, 'center', 700);
    text(ctx, me.coins + ' coins', cx + 58, 552, 19, COL.foam, 'center', 700);

    // end turn button (hit rect exported via ui.buttons)
    var btn = { x: RAIL_X + 14, y: 580, w: RAIL_W - 28, h: 62 };
    ui.buttons.endTurn = btn;
    var active = ui.screen === 'play' && R.activePlayer(state) === viewAs && !ui.busy;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = active ? COL.gold : 'rgba(207,233,245,0.18)'; ctx.fill();
    ctx.strokeStyle = active ? '#8a5a14' : COL.plateLine; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, active ? 'END TURN ▸' : (ui.busy ? 'ENEMY TURN…' : 'END TURN'),
      cx, btn.y + btn.h / 2, active ? 26 : 20, active ? '#4a2f05' : COL.foam, 'center', 800);
    text(ctx, R.voyageById(state.voyage).name + ' · Round ' + R.roundOf(state), cx, 668, 15, 'rgba(207,233,245,0.8)', 'center', 600);
  }

  // ---- whole table ----------------------------------------------------------
  function drawTable(ctx, state, viewAs, ui, t) {
    // sea backdrop with slow wave bands
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0e324e');
    grad.addColorStop(0.55, COL.sea);
    grad.addColorStop(1, '#0a2a40');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(207,233,245,0.07)'; ctx.lineWidth = 3;
    for (var row = 0; row < 9; row++) {
      ctx.beginPath();
      for (var x = 216; x <= W; x += 24) {
        var y = 40 + row * 82 + Math.sin((x + t * 22 + row * 90) / 70) * 5;
        if (x === 216) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    drawRail(ctx, state, viewAs, ui, t);

    var foe = state.players[1 - viewAs], me = state.players[viewAs];
    // enemy hand backs + deck
    text(ctx, 'ENEMY HAND', 300, 58, 17, 'rgba(207,233,245,0.85)', 'center', 800);
    var backW = 54, backH = 76, n = foe.hand.length;
    var startX = 744 - (n * (backW + 8) - 8) / 2;
    for (var i = 0; i < n; i++) drawCardBack(ctx, startX + i * (backW + 8), 16, backW, backH);
    drawCardBack(ctx, 1198, 16, 48, 68);
    text(ctx, foe.deck.length + ' deck', 1222, 96, 15, COL.foam, 'center', 700);

    // docks
    for (var lane = 0; lane < 3; lane++) {
      drawDock(ctx, state, 1 - viewAs, lane, viewAs, ui, t);
      drawDock(ctx, state, viewAs, lane, viewAs, ui, t);
    }
    // water strip between the fleets: level = tide, mud at the bottom
    var tide = R.tideNow(state);
    rr(ctx, 232, WATER_Y, 1032, WATER_H, 12);
    ctx.fillStyle = 'rgba(8,28,42,0.65)'; ctx.fill();
    ctx.save();
    rr(ctx, 232, WATER_Y, 1032, WATER_H, 12); ctx.clip();
    drawWaterline(ctx, 232, WATER_Y - 2, 1032, tide, false, t);
    ctx.restore();
    rr(ctx, 544, WATER_Y + 7, 400, 34, 17);
    ctx.fillStyle = 'rgba(8,26,40,0.88)'; ctx.fill();
    ctx.strokeStyle = COL.plateLine; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, 'TIDE ' + tide + '  ·  draft ≤ ' + tide + ' attacks', 744, WATER_Y + WATER_H / 2, 24, '#ffffff', 'center', 800);
    // attack vectors: who hits whom across the water, readable at a glance
    for (var vl = 0; vl < 3; vl++) {
      [['me', viewAs, PLAYER_Y + 2, '▲'], ['foe', 1 - viewAs, ENEMY_Y + PLAQUE_H - 2, '▼']].forEach(function (cfg) {
        var who2 = cfg[1];
        if (!state.players[who2].lanes[vl] || !R.isAfloat(state, who2, vl, tide)) return;
        var pw = R.effectivePower(state, who2, vl, tide);
        var empty = !state.players[1 - who2].lanes[vl];
        var label = cfg[3] + ' ' + pw + '⚔' + (empty ? ' → ♥' : '');
        var bw = empty ? 84 : 64;
        rr(ctx, LANE_X[vl] + 100 - bw / 2, cfg[2] - 11, bw, 22, 8);
        ctx.fillStyle = who2 === viewAs ? 'rgba(242,181,68,0.95)' : 'rgba(214,69,65,0.92)'; ctx.fill();
        text(ctx, label, LANE_X[vl] + 100, cfg[2] + 1, 14, who2 === viewAs ? '#4a2f05' : '#ffffff', 'center', 800);
      });
    }

    // message / objective line
    if (ui.message) {
      plate(ctx, 330, 462, 828, 34, 'rgba(8,28,42,0.82)');
      var msgSize = 20;
      ctx.font = '700 ' + msgSize + 'px ' + FONT;
      while (ctx.measureText(ui.message).width > 800 && msgSize > 14) {
        msgSize -= 1; ctx.font = '700 ' + msgSize + 'px ' + FONT;
      }
      text(ctx, ui.message, 744, 480, msgSize, COL.foam, 'center', 700);
    }
    // your hand (hidden behind the end ledger)
    if (ui.hideHand) { ui.handRects = []; }
    var rects = ui.hideHand ? [] : handLayout(me.hand.length);
    ui.handRects = rects;
    me.hand.forEach(function (id, i) {
      var card = CARD_BY_ID[id];
      var selected = ui.selected === i;
      var hover = ui.hover === i;
      drawHandCard(ctx, card, rects[i], {
        lift: selected ? 16 : hover ? 8 : 0,
        selected: selected,
        affordable: card.cost <= me.coins,
        dim: card.cost > me.coins || ui.busy,
        afloatNow: card.kind === 'ship' && card.draft <= tide
      });
      text(ctx, String(i + 1), rects[i].x + CARD_W - 15, rects[i].y + 16 - (selected ? 16 : hover ? 8 : 0),
        13, 'rgba(16,34,46,0.55)', 'center', 800);
    });
    if (!ui.hideHand) {
      drawCardBack(ctx, 1198, HAND_Y + 66, 48, 68);
      text(ctx, me.deck.length + ' deck', 1222, HAND_Y + 146, 15, COL.foam, 'center', 700);
    }

    // floating damage / heal numbers
    (ui.floaters || []).forEach(function (f) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - f.k);
      text(ctx, f.str, f.x, f.y - f.k * 56, f.size || 40, f.color, 'center', 800);
      ctx.restore();
    });
  }

  // ---- title / help / end screens ------------------------------------------
  function drawTitle(ctx, ui, t) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0e324e'); grad.addColorStop(1, '#081f30');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    text(ctx, 'DRAFTLINE', W / 2, 92, 96, '#ffffff', 'center', 800);
    text(ctx, 'Big ships need deep water.', W / 2, 162, 40, COL.gold, 'center', 800);
    text(ctx, 'Every ship attacks only while the tide covers its draft —', W / 2, 208, 24, COL.foam, 'center', 600);
    text(ctx, 'and the next three tides are always on show. Plan, don’t gamble.', W / 2, 240, 24, COL.foam, 'center', 600);
    // voyage selector
    ui.buttons.voyages = [];
    R.VOYAGES.forEach(function (v, i) {
      var bw = 320, bx = W / 2 - bw * 1.5 - 16 + i * (bw + 16), by = 272;
      var sel = (ui.voyage || 'standard') === v.id;
      rr(ctx, bx, by, bw, 56, 14);
      ctx.fillStyle = sel ? 'rgba(242,181,68,0.95)' : 'rgba(17,64,94,0.8)'; ctx.fill();
      ctx.strokeStyle = sel ? '#8a5a14' : COL.plateLine; ctx.lineWidth = sel ? 4 : 2; ctx.stroke();
      text(ctx, (i + 1) + '. ' + v.name, bx + bw / 2, by + 20, 21, sel ? '#4a2f05' : '#ffffff', 'center', 800);
      text(ctx, v.sub, bx + bw / 2, by + 42, 15, sel ? '#6b4a10' : COL.foam, 'center', 600);
      ui.buttons.voyages.push({ x: bx, y: by, w: bw, h: 56, id: v.id });
    });
    var btn = { x: W / 2 - 150, y: 344, w: 300, h: 64 };
    ui.buttons.play = btn;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 16);
    ctx.fillStyle = COL.gold; ctx.fill();
    ctx.strokeStyle = '#8a5a14'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '⚓  SET SAIL', W / 2, btn.y + 33, 32, '#4a2f05', 'center', 800);
    text(ctx, '1-3 voyage · Enter sail · H how to play · M mute', W / 2, 432, 18, 'rgba(207,233,245,0.8)', 'center', 600);
    // waterline cross-section: five draft classes floating on the surface,
    // keels reaching down to their depth lines
    var surface = 548;
    ctx.fillStyle = 'rgba(27,110,155,0.85)';
    ctx.beginPath(); ctx.moveTo(0, H);
    for (var x = 0; x <= W; x += 20) ctx.lineTo(x, surface + Math.sin((x + t * 36) / 60) * 4);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    for (var d = 1; d <= 5; d++) {
      var dy = surface + d * 20;
      ctx.strokeStyle = 'rgba(207,233,245,0.35)'; ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.moveTo(30, dy); ctx.lineTo(W - 30, dy); ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, '≋' + d, 52, dy, 17, COL.foam, 'center', 800);
    }
    var parade = ['reed-skiff', 'lantern-cutter', 'brine-brigantine', 'anchor-galleon', 'leviathan-hulk'];
    parade.forEach(function (id, i) {
      var card = CARD_BY_ID[id];
      var cx = 220 + i * 210;
      var cy = surface - 8 + Math.sin(t * 1.8 + i * 1.4) * 3;
      ctx.fillStyle = 'rgba(10,30,45,0.55)';
      ctx.fillRect(cx - 7, surface, 14, card.draft * 20);
      drawShip(ctx, card, cx, cy, 0.8, {});
      text(ctx, card.name, cx, surface + card.draft * 20 + 16, 15, '#ffffff', 'center', 700);
    });
    text(ctx, 'draft = how deep the water must be', W / 2, 700, 19, COL.foam, 'center', 700);
  }

  function drawHelp(ctx, ui) {
    ctx.fillStyle = 'rgba(4,16,26,0.78)'; ctx.fillRect(0, 0, W, H);
    plate(ctx, 220, 52, 840, 616, 'rgba(10,34,52,0.97)');
    text(ctx, 'HOW TO PLAY', W / 2, 96, 42, '#ffffff', 'center', 800);
    var lines = [
      ['Goal', 'Sink the enemy Harbor to 0 before yours falls.'],
      ['Voyages', 'Three matchups: Harbourmaster, Shoal Raiders (low water,'],
      ['', 'Tide Down ambush), Grand Armada (heavy hulls, king tide).'],
      ['Tide', 'The tide cycles in the open; the next three values are'],
      ['', 'always forecast in the left rail.'],
      ['Draft ≋', 'A ship attacks at the end of your turn only if its draft'],
      ['', 'is no deeper than the tide. Deeper = GROUNDED in the mud,'],
      ['', 'still attackable, dealing nothing.'],
      ['Traits', 'SCOUT draws at low tide · PILOT neighbours -1 draft ·'],
      ['', 'RAM +2 vs grounded · SHOAL +1 at tide ≤ 2 · BULWARK +2'],
      ['', 'Harbor · REFLOAT +2 when rising water lifts it · WAKE'],
      ['', 'splashes 2 into the Harbor through a blocker.'],
      ['Refit', 'All docks full? Deploy over your own GROUNDED ship.'],
      ['Spells', 'Tide Up/Down ±2 for 2 turns — both fleets feel it.'],
      ['', 'Storm hits draft 4+ ships. Repair +3 hull or Harbor.'],
      ['Keys', '1-8 select card · A/S/D or click a dock · Space end turn'],
      ['', 'Esc cancel · H help · M mute']
    ];
    lines.forEach(function (line, i) {
      var y = 142 + i * 29;
      if (line[0]) text(ctx, line[0], 272, y, 20, COL.gold, 'left', 800);
      text(ctx, line[1], 410, y, 20, COL.foam, 'left', 600);
    });
    text(ctx, 'Press H or click to close', W / 2, 640, 18, 'rgba(207,233,245,0.8)', 'center', 600);
  }

  function drawEnd(ctx, state, viewAs, ui, t) {
    ui.hideHand = true;
    drawTable(ctx, state, viewAs, ui, t);
    ui.hideHand = false;
    var won = state.winner === viewAs;
    var draw = state.winner === 'draw';
    // bottom ledger over the hand band: the final board stays fully visible
    plate(ctx, 232, 468, 1032, 238, 'rgba(8,28,44,0.96)');
    text(ctx, draw ? '⚖ DRAW' : won ? '🏆 VICTORY' : '☠ DEFEAT', 748, 532, 64,
      draw ? COL.foam : won ? COL.gold : '#ff8a80', 'center', 800);
    text(ctx, draw ? 'Both harbours fell to the same tide.'
      : won ? 'The enemy Harbor is beneath the waves.'
      : 'Your Harbor is beneath the waves.', 748, 584, 23, COL.foam, 'center', 600);
    text(ctx, 'Round ' + R.roundOf(state) + '   ·   Your Harbor ♥ ' +
      Math.max(0, state.players[viewAs].harbor) + '   ·   Enemy Harbor ♥ ' +
      Math.max(0, state.players[1 - viewAs].harbor) + '   ·   Ships sunk ' +
      state.players[viewAs].shipsSunk,
      748, 620, 21, COL.foam, 'center', 700);
    var btn = { x: 748 - 150, y: 640, w: 300, h: 54 };
    ui.buttons.playAgain = btn;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = COL.gold; ctx.fill();
    ctx.strokeStyle = '#8a5a14'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, '⚓  PLAY AGAIN', 748, btn.y + 28, 27, '#4a2f05', 'center', 800);
  }

  root.DL = root.DL || {};
  root.DL.render = {
    W: W, H: H, LANE_X: LANE_X, LANE_W: LANE_W, PLAQUE_H: PLAQUE_H,
    ENEMY_Y: ENEMY_Y, PLAYER_Y: PLAYER_Y, HAND_Y: HAND_Y, CARD_W: CARD_W, CARD_H: CARD_H,
    handLayout: handLayout, drawTable: drawTable, drawTitle: drawTitle,
    drawHelp: drawHelp, drawEnd: drawEnd, drawShip: drawShip
  };
})(typeof window !== 'undefined' ? window : globalThis);
