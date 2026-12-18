// DRAFTLINE rendering: one 1280x720 canvas, layout bands reserved before any
// decoration. Left rail = hook, harbours, tide forecast, coins, End Turn (the
// glance band). Table = enemy hand, three docks, the water channel, your
// docks, the message banner, then your hand. Attack badges live inside the
// water channel on their lane centres; the tide rule and any tide-spell
// modifier sit in the gaps between lanes, clear of every dock plaque.
// A grounded ship reads three ways at once: tilted hull sitting in mud
// mounds, a low waterline, and a red GROUNDED plate. An afloat ship bobs on
// blue water with a teal AFLOAT plate. Colour is never the only signal.
// Ship illustration lives in ships.js; this file owns layout and labels.
(function (root) {
  'use strict';
  var R = root.DL.rules, CARD_BY_ID = root.DL.CARD_BY_ID, SHIPS = root.DL.ships;

  var W = 1280, H = 720;
  var LANE_X = [397, 744, 1091];       // dock centres
  var LANE_W = 330, PLAQUE_H = 144;
  var ENEMY_Y = 94, WATER_Y = 244, WATER_H = 62, PLAYER_Y = 312;
  var BANNER_Y = 462, BANNER_H = 30;
  var HAND_Y = 510, CARD_W = 156, CARD_H = 204;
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

  // Shrink the font to minSize, then squeeze horizontally if still too wide,
  // so a long name can never spill past its reserved slot.
  function fitText(ctx, str, x, y, maxW, size, minSize, color, align, weight) {
    var fitted = size;
    ctx.font = (weight || 700) + ' ' + fitted + 'px ' + FONT;
    while (ctx.measureText(str).width > maxW && fitted > minSize) {
      fitted -= 1;
      ctx.font = (weight || 700) + ' ' + fitted + 'px ' + FONT;
    }
    var width = ctx.measureText(str).width;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    if (width <= maxW) {
      ctx.fillText(str, x, y);
    } else {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(maxW / width, 1);
      ctx.fillText(str, 0, 0);
      ctx.restore();
    }
    return fitted;
  }

  function plate(ctx, x, y, w, h, fill) {
    rr(ctx, x, y, w, h, 14);
    ctx.fillStyle = fill || COL.plate;
    ctx.fill();
    ctx.strokeStyle = COL.plateLine;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function pill(ctx, cx, cy, w, h, fill, label, size, color) {
    rr(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    fitText(ctx, label, cx, cy + 1, w - 16, size, 12, color, 'center', 800);
  }

  // ---- nautical chart dressing ---------------------------------------------
  function drawCompass(ctx, cx, cy, radius, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = COL.foam;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.68, 0, Math.PI * 2);
    ctx.stroke();
    for (var i = 0; i < 8; i++) {
      var angle = i * Math.PI / 4;
      var long = i % 2 === 0;
      var inner = radius * (long ? 0.18 : 0.42);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
      ctx.lineTo(cx + Math.cos(angle) * radius * 0.92,
        cy + Math.sin(angle) * radius * 0.92);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy - radius * 0.92);
    ctx.lineTo(cx + radius * 0.16, cy);
    ctx.lineTo(cx - radius * 0.16, cy);
    ctx.closePath();
    ctx.fillStyle = COL.gold;
    ctx.fill();
    text(ctx, 'N', cx, cy - radius - 9, Math.max(12, radius * 0.42), COL.foam,
      'center', 800);
    ctx.restore();
  }

  function drawChartContours(ctx, cx, cy) {
    ctx.save();
    ctx.strokeStyle = 'rgba(207,233,245,0.09)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 9]);
    [[270, 96], [450, 158], [630, 220]].forEach(function (radii) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, radii[0], radii[1], 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Water and mud inside a clipped rectangle: the surface height follows the
  // tide, the mud bed always waits at the bottom.
  function drawWaterBody(ctx, x, y, w, h, tide, t, surfaceY) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    var mudTop = y + h - 16;
    ctx.fillStyle = COL.mudDark;
    ctx.fillRect(x, mudTop, w, 16);
    ctx.fillStyle = COL.mud;
    var mounds = Math.max(3, Math.round(w / 46));
    for (var i = 0; i < mounds; i++) {
      ctx.beginPath();
      ctx.ellipse(x + (i + 0.5) * w / mounds, mudTop + 2, w / mounds * 0.62, 7,
        0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(27,110,155,0.82)';
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, surfaceY);
    for (var px = 0; px <= w; px += 16) {
      ctx.lineTo(x + px, surfaceY + Math.sin((px + t * 40) / 26) * 2.2);
    }
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(207,233,245,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (var qx = 0; qx <= w; qx += 16) {
      var wy = surfaceY + Math.sin((qx + t * 40) / 26) * 2.2;
      if (qx === 0) ctx.moveTo(x + qx, wy);
      else ctx.lineTo(x + qx, wy);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ---- dock plaque -----------------------------------------------------------
  function drawDock(ctx, state, who, lane, viewAs, ui, t) {
    var cx = LANE_X[lane];
    var y = who === viewAs ? PLAYER_Y : ENEMY_Y;
    var x = cx - LANE_W / 2;
    var ship = state.players[who].lanes[lane];
    var tide = R.tideNow(state);
    var ghostAnim = ui.anim && ui.anim[who + ':' + lane];
    if (!ship && ghostAnim && ghostAnim.kind === 'sink' && ghostAnim.ship) {
      ship = ghostAnim.ship;
    }
    var targetable = ui.targetLanes && ui.targetLanes.indexOf(lane) >= 0 && who === viewAs;
    var repairTarget = ui.repairLanes && ui.repairLanes.indexOf(lane) >= 0 && who === viewAs;
    var preview = ui.previewLanes && who === viewAs ? ui.previewLanes[lane] : null;
    var stormHit = ui.stormPreview && ship && ship.draft >= 4 &&
      ui.screen === 'play';

    rr(ctx, x, y, LANE_W, PLAQUE_H, 16);
    ctx.fillStyle = ship ? 'rgba(247,239,219,0.97)' : 'rgba(17,64,94,0.55)';
    ctx.fill();
    ctx.strokeStyle = targetable || repairTarget ? COL.gold
      : (ship ? 'rgba(16,34,46,0.5)' : 'rgba(207,233,245,0.4)');
    ctx.lineWidth = targetable || repairTarget ? 5 : 2;
    if (!ship && !targetable) ctx.setLineDash([8, 7]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!ship) {
      text(ctx, '⚓', cx, y + 44, 42, 'rgba(207,233,245,0.75)', 'center', 400);
      text(ctx, targetable ? 'DEPLOY HERE' : 'EMPTY DOCK', cx, y + 84, 22,
        targetable ? COL.gold : 'rgba(207,233,245,0.8)', 'center', 800);
      if (preview != null) {
        pill(ctx, cx, y + 118, 132, 24, preview ? COL.teal : COL.red,
          preview ? '≈ FLOATS' : '▾ GROUNDS', 15, '#ffffff');
      }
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
      if (anim.kind === 'lunge') {
        lunge = Math.sin(Math.min(1, anim.k) * Math.PI) * 26 * (who === viewAs ? -1 : 1);
      }
      if (anim.kind === 'shake') shakeX = Math.sin(anim.k * 40) * 5 * (1 - anim.k);
      if (anim.kind === 'sink') alpha = Math.max(0, 1 - anim.k);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    // art window: chart sky, tide water over a mud bed, then the ship
    ctx.save();
    rr(ctx, x + 8, y + 8, 150, PLAQUE_H - 16, 12);
    ctx.clip();
    var grad = ctx.createLinearGradient(0, y, 0, y + PLAQUE_H);
    grad.addColorStop(0, afloat ? '#9fd3e8' : '#c9b48a');
    grad.addColorStop(1, afloat ? '#2e7fa8' : '#8a6f47');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 8, y + 8, 150, PLAQUE_H - 16);
    ctx.strokeStyle = 'rgba(16,34,46,0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    [34, 58].forEach(function (radius) {
      ctx.beginPath();
      ctx.ellipse(x + 83, y + 92, radius * 1.5, radius * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    drawWaterBody(ctx, x + 8, y + 8, 150, PLAQUE_H - 16, tide, t + lane,
      y + 118 - tide * 5);
    var bob = afloat ? Math.sin(t * 2 + lane * 1.7 + who * 3) * 3 : 0;
    SHIPS.drawShip(ctx, card,
      x + 81 + shakeX,
      y + 92 + bob + lunge * 0.35 + (anim && anim.kind === 'sink' ? anim.k * 16 : 0),
      SHIPS.dockScale(card),
      { grounded: !afloat, tilt: afloat ? Math.sin(t * 1.6 + lane) * 0.02 : 0.07,
        enemy: who !== viewAs, flip: who !== viewAs, t: t });
    ctx.restore();

    // state plate along the art-window foot: word + colour + tilt together
    rr(ctx, x + 12, y + PLAQUE_H - 32, 142, 22, 8);
    ctx.fillStyle = afloat ? COL.teal : COL.red;
    ctx.fill();
    text(ctx, afloat ? '≈ AFLOAT' : '▾ GROUNDED', x + 83, y + PLAQUE_H - 20, 14,
      '#ffffff', 'center', 800);

    // name + trait + stats, numerals in invariant slots
    fitText(ctx, ship.name, x + 168, y + 24, LANE_W - 176, 24, 16, COL.ink,
      'left', 800);
    if (card.trait) {
      var traitLabel = { SCOUT: 'SCOUT draw', PILOT: 'PILOT -1≋', RAM: 'RAM +2⚔',
        SHOAL: 'SHOAL +1⚔', BULWARK: 'BULWARK +2♥', REFLOAT: 'REFLOAT +2⚔',
        WAKE: 'WAKE 2♥' }[card.trait] || card.trait;
      rr(ctx, x + 168, y + 38, 132, 22, 8);
      ctx.fillStyle = '#173d57';
      ctx.fill();
      text(ctx, traitLabel, x + 234, y + 50, 14, COL.gold, 'center', 800);
    }
    var rows = [
      ['⚔', 'PWR', effPower, effPower > ship.power ? '#b8860b' : '#b23a2e'],
      ['♥', 'HULL', ship.hull + '/' + ship.maxHull,
        ship.hull < ship.maxHull ? '#c96a1b' : '#1c6e4e'],
      ['≋', 'DRAFT', effDraft < ship.draft ? ship.draft + '→' + effDraft : ship.draft,
        effDraft < ship.draft ? '#0f766e' : (afloat ? '#14607e' : COL.red)]
    ];
    rows.forEach(function (row, i) {
      var ry = y + 76 + i * 25;
      text(ctx, row[0], x + 170, ry, 22, row[3], 'left', 700);
      text(ctx, row[1], x + 198, ry, 16, '#5a4a33', 'left', 800);
      text(ctx, String(row[2]), x + LANE_W - 14, ry, 28, row[3], 'right', 800);
    });

    if (targetable && realShip) {
      rr(ctx, x + 3, y + 3, LANE_W - 6, PLAQUE_H - 6, 14);
      ctx.strokeStyle = COL.gold;
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'REFIT', x + LANE_W - 42, y + 18, 16, '#8a5a14', 'center', 800);
    }
    if (repairTarget) {
      rr(ctx, x + 3, y + 3, LANE_W - 6, PLAQUE_H - 6, 14);
      ctx.strokeStyle = COL.teal;
      ctx.lineWidth = 5;
      ctx.stroke();
      if (realShip && realShip.hull < realShip.maxHull) {
        pill(ctx, x + 83, y + 20, 104, 22, COL.teal, '✚ +3 HULL', 14, '#ffffff');
      }
    }
    if (preview != null && targetable && realShip) {
      pill(ctx, x + 83, y + 20, 118, 22, preview ? COL.teal : COL.red,
        preview ? '≈ FLOATS' : '▾ GROUNDS', 14, '#ffffff');
    }
    if (stormHit) {
      rr(ctx, x + 3, y + 3, LANE_W - 6, PLAQUE_H - 6, 14);
      ctx.strokeStyle = '#e8873a';
      ctx.lineWidth = 5;
      ctx.setLineDash([10, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
      pill(ctx, x + 83, y + 20, 128, 22, '#b85c14',
        ship.hull <= 2 ? '⛈ STORM · SUNK' : '⛈ STORM −2', 14, '#ffffff');
    }
    ctx.restore();
  }

  // ---- hand card -------------------------------------------------------------
  function handLayout(count) {
    var spacing = count <= 5 ? 166 : Math.min(166, 800 / Math.max(1, count - 1));
    var total = spacing * (count - 1) + CARD_W;
    var startX = 716 - total / 2;
    var rects = [];
    for (var i = 0; i < count; i++) {
      rects.push({ x: startX + i * spacing, y: HAND_Y, w: CARD_W, h: CARD_H });
    }
    return rects;
  }

  function wrapText(ctx, str, x, y, maxW, size, color, lineH, maxLines) {
    ctx.font = '600 ' + size + 'px ' + FONT;
    var words = str.split(' '), lines = [], line = '';
    words.forEach(function (word) {
      var trial = line ? line + ' ' + word : word;
      if (ctx.measureText(trial).width > maxW && line) {
        lines.push(line);
        line = word;
      } else {
        line = trial;
      }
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
    rr(ctx, x + 3, y + 6, CARD_W, CARD_H, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    rr(ctx, x, y, CARD_W, CARD_H, 14);
    ctx.fillStyle = COL.paper;
    ctx.fill();
    ctx.strokeStyle = opts.selected ? COL.gold : 'rgba(16,34,46,0.65)';
    ctx.lineWidth = opts.selected ? 6 : 2.5;
    ctx.stroke();

    // art window
    ctx.save();
    rr(ctx, x + 8, y + 44, CARD_W - 16, 74, 10);
    ctx.clip();
    var grad = ctx.createLinearGradient(0, y + 44, 0, y + 118);
    grad.addColorStop(0, card.kind === 'ship' ? '#a8d8ec' : '#2a4a6e');
    grad.addColorStop(1, card.kind === 'ship' ? '#2e7fa8' : '#142f47');
    ctx.fillStyle = grad;
    ctx.fillRect(x + 8, y + 44, CARD_W - 16, 74);
    if (card.kind === 'ship') {
      drawWaterBody(ctx, x + 8, y + 44, CARD_W - 16, 74, opts.tide || 3,
        opts.t || 0, y + 112 - (opts.tide || 3) * 3);
      SHIPS.drawShip(ctx, card, x + 78, y + 84, SHIPS.handScale(card),
        { grounded: opts.afloatState === false, enemy: false, t: opts.t || 0,
          tilt: opts.afloatState === false ? 0.06 : 0 });
    } else {
      var glyph = { tideUp: '≋↑', tideDown: '≋↓', storm: '⛈', repair: '✚' }[card.spell] || '✦';
      text(ctx, glyph, x + CARD_W / 2, y + 82, 52,
        card.spell === 'repair' ? '#7fe3b0' : '#ffe9a8', 'center', 800);
    }
    ctx.restore();

    // hotkey chip straddling the art window corner, clear of the title
    if (opts.hotkey != null) {
      ctx.beginPath();
      ctx.arc(x + CARD_W - 16, y + 44, 11, 0, Math.PI * 2);
      ctx.fillStyle = '#173d57';
      ctx.fill();
      ctx.strokeStyle = COL.paper;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, String(opts.hotkey), x + CARD_W - 16, y + 45, 13, '#ffffff',
        'center', 800);
    }

    // name right of the cost coin, shrunk to fit its slot
    fitText(ctx, card.name, x + 52, y + 27, CARD_W - 58, 22, 12, COL.ink,
      'left', 800);
    ctx.beginPath();
    ctx.arc(x + 26, y + 26, 21, 0, Math.PI * 2);
    ctx.fillStyle = opts.affordable ? COL.gold : '#b9a888';
    ctx.fill();
    ctx.strokeStyle = '#8a5a14';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, String(card.cost), x + 26, y + 27, 30, '#4a2f05', 'center', 800);

    wrapText(ctx, card.text, x + CARD_W / 2, y + 124, CARD_W - 16, 15,
      '#43505a', 17, 3);

    if (card.kind === 'ship') {
      var slots = [
        ['⚔', card.power, '#b23a2e'],
        ['♥', card.hull, '#1c6e4e'],
        ['≋', card.draft, opts.afloatState ? '#14607e' : COL.red]
      ];
      slots.forEach(function (slot, i) {
        var sx = x + 28 + i * 50;
        text(ctx, slot[0], sx - 13, y + CARD_H - 20, 20, slot[2], 'center', 700);
        text(ctx, String(slot[1]), sx + 11, y + CARD_H - 20, 32, slot[2],
          'center', 800);
      });
      // deploy preview strip: would this ship float if launched now?
      rr(ctx, x + 8, y + 100, CARD_W - 16, 18, 6);
      ctx.fillStyle = opts.afloatState === true ? COL.teal
        : opts.afloatState === false ? COL.red : '#7a6a4f';
      ctx.fill();
      text(ctx, opts.afloatState === true ? '≈ FLOATS'
        : opts.afloatState === false ? '▾ GROUNDS' : 'NO DOCK',
        x + CARD_W / 2, y + 110, 13, '#ffffff', 'center', 800);
    } else {
      text(ctx, 'SPELL', x + CARD_W / 2, y + CARD_H - 20, 20, '#6b4a8a',
        'center', 800);
    }
    ctx.restore();
    return { x: x, y: y, w: CARD_W, h: CARD_H };
  }

  function drawCardBack(ctx, x, y, w, h) {
    rr(ctx, x, y, w, h, 9);
    ctx.fillStyle = '#173d57';
    ctx.fill();
    ctx.strokeStyle = 'rgba(207,233,245,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    rr(ctx, x + 5, y + 5, w - 10, h - 10, 7);
    ctx.strokeStyle = 'rgba(242,181,68,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, '≋', x + w / 2, y + h / 2 - 6, 30, COL.gold, 'center', 800);
    text(ctx, '⚓', x + w / 2, y + h / 2 + 20, 20, COL.foam, 'center', 400);
  }

  // ---- left rail: the glance band --------------------------------------------
  function drawRail(ctx, state, viewAs, ui, t) {
    var me = state.players[viewAs], foe = state.players[1 - viewAs];
    var tide = R.tideNow(state), forecast = R.tideForecast(state);
    plate(ctx, RAIL_X, 14, RAIL_W, H - 28);
    var cx = RAIL_X + RAIL_W / 2;
    text(ctx, 'DRAFTLINE', cx, 46, 28, COL.foam, 'center', 800);
    text(ctx, 'Big ships need', cx, 76, 19, COL.gold, 'center', 700);
    text(ctx, 'deep water.', cx, 98, 19, COL.gold, 'center', 700);

    text(ctx, 'ENEMY HARBOR', cx, 138, 17, '#f0a49e', 'center', 800);
    text(ctx, '♥ ' + Math.max(0, foe.harbor), cx, 172, 46,
      foe.harbor <= 6 ? '#ff8a80' : '#ffffff', 'center', 800);

    // tide gauge: five depth segments + forecast numerals
    text(ctx, 'TIDE NOW', cx, 222, 17, COL.foam, 'center', 800);
    for (var i = 0; i < 5; i++) {
      var segY = 316 - i * 17;
      rr(ctx, cx - 72, segY, 88, 13, 5);
      ctx.fillStyle = i < tide ? '#35a6d8' : 'rgba(207,233,245,0.16)';
      ctx.fill();
    }
    text(ctx, String(tide), cx + 50, 282, 54, '#ffffff', 'center', 800);
    var mod = R.activeTideMod(state);
    if (mod && mod.delta !== 0) {
      pill(ctx, cx, 345, 144, 26, mod.delta > 0 ? COL.gold : '#7cc7e8',
        (mod.delta > 0 ? '+' : '') + mod.delta +
          (mod.delta > 0 ? ' SURGE' : ' EBB') + ' (' + mod.turnsLeft + 't)',
        16, '#10222e');
    }
    text(ctx, 'CHART AHEAD', cx, 372, 16, COL.foam, 'center', 800);
    forecast.forEach(function (f, i) {
      var fx = cx - 60 + i * 60;
      rr(ctx, fx - 22, 386, 44, 52, 10);
      ctx.fillStyle = 'rgba(27,90,125,0.75)';
      ctx.fill();
      ctx.strokeStyle = COL.plateLine;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, String(f), fx, 404, 32, '#ffffff', 'center', 800);
      for (var d = 0; d < 5; d++) {
        ctx.beginPath();
        ctx.arc(fx - 14 + d * 7, 428, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = d < f ? COL.gold : 'rgba(207,233,245,0.3)';
        ctx.fill();
      }
      if (i < 2) text(ctx, '›', fx + 30, 412, 18, COL.foam, 'center', 800);
    });

    // your harbour + coins (glows as a target while Repair is selected)
    var repairSel = ui.selected != null &&
      state.players[viewAs].hand[ui.selected] === 'repair' && ui.screen === 'play';
    if (repairSel) {
      rr(ctx, RAIL_X + 8, 456, RAIL_W - 16, 82, 12);
      ctx.strokeStyle = COL.gold;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    text(ctx, 'YOUR HARBOR', cx, 474, 17, '#9fe8c9', 'center', 800);
    text(ctx, '♥ ' + Math.max(0, me.harbor), cx, 508, 46,
      me.harbor <= 6 ? '#ff8a80' : '#ffffff', 'center', 800);
    var coinStr = '';
    for (var c = 0; c < R.COIN_MAX; c++) coinStr += c < me.coins ? '●' : '○';
    text(ctx, coinStr, cx - 34, 552, 22, COL.gold, 'center', 700);
    text(ctx, me.coins + ' coins', cx + 58, 552, 19, COL.foam, 'center', 700);

    var btn = { x: RAIL_X + 14, y: 580, w: RAIL_W - 28, h: 62 };
    ui.buttons.endTurn = btn;
    var active = ui.screen === 'play' && R.activePlayer(state) === viewAs && !ui.busy;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = active ? COL.gold : 'rgba(207,233,245,0.18)';
    ctx.fill();
    ctx.strokeStyle = active ? '#8a5a14' : COL.plateLine;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, active ? 'END TURN ▸' : (ui.busy ? 'ENEMY TURN…' : 'END TURN'),
      cx, btn.y + btn.h / 2, active ? 26 : 20,
      active ? '#4a2f05' : COL.foam, 'center', 800);
    fitText(ctx, R.voyageById(state.voyage).name + ' · Round ' + R.roundOf(state),
      cx, 668, RAIL_W - 16, 15, 12, 'rgba(207,233,245,0.8)', 'center', 600);
  }

  // ---- whole table -------------------------------------------------------------
  function drawTable(ctx, state, viewAs, ui, t) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0e324e');
    grad.addColorStop(0.55, COL.sea);
    grad.addColorStop(1, '#0a2a40');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(207,233,245,0.07)';
    ctx.lineWidth = 3;
    for (var row = 0; row < 9; row++) {
      ctx.beginPath();
      for (var x = 216; x <= W; x += 24) {
        var y = 40 + row * 82 + Math.sin((x + t * 22 + row * 90) / 70) * 5;
        if (x === 216) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    drawChartContours(ctx, 744, 275);
    drawCompass(ctx, 1228, 526, 27, 0.55);
    drawRail(ctx, state, viewAs, ui, t);

    var foe = state.players[1 - viewAs], me = state.players[viewAs];
    var tide = R.tideNow(state);

    // enemy hand backs + deck, clear of the enemy docks below
    text(ctx, 'ENEMY HAND', 300, 44, 17, 'rgba(207,233,245,0.85)', 'center', 800);
    var backW = 54, backH = 68, n = foe.hand.length;
    var startX = 744 - (n * (backW + 8) - 8) / 2;
    for (var i = 0; i < n; i++) {
      drawCardBack(ctx, startX + i * (backW + 8), 10, backW, backH);
    }
    drawCardBack(ctx, 1202, 10, 44, 62);
    text(ctx, foe.deck.length + ' deck', 1224, 84, 14, COL.foam, 'center', 700);

    for (var lane = 0; lane < 3; lane++) {
      drawDock(ctx, state, 1 - viewAs, lane, viewAs, ui, t);
      drawDock(ctx, state, viewAs, lane, viewAs, ui, t);
    }

    // water channel between the fleets, clipped to its rounded band
    rr(ctx, 232, WATER_Y, 1032, WATER_H, 12);
    ctx.fillStyle = 'rgba(8,28,42,0.65)';
    ctx.fill();
    ctx.save();
    rr(ctx, 232, WATER_Y, 1032, WATER_H, 12);
    ctx.clip();
    drawWaterBody(ctx, 232, WATER_Y, 1032, WATER_H, tide, t,
      WATER_Y + 56 - tide * 6);
    ctx.strokeStyle = 'rgba(207,233,245,0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 6]);
    LANE_X.forEach(function (laneX) {
      ctx.beginPath();
      ctx.moveTo(laneX, WATER_Y + 4);
      ctx.lineTo(laneX, WATER_Y + WATER_H - 4);
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
    rr(ctx, 232, WATER_Y, 1032, WATER_H, 12);
    ctx.strokeStyle = COL.plateLine;
    ctx.lineWidth = 2;
    ctx.stroke();

    // tide rule pill in the left inter-lane gap, modifier pill in the right
    pill(ctx, 570, WATER_Y + WATER_H / 2, 264, 34, 'rgba(8,26,40,0.92)',
      'TIDE ' + tide + ' · draft ≤ ' + tide + ' attacks', 20, '#ffffff');
    var mod = R.activeTideMod(state);
    if (mod && mod.delta !== 0) {
      pill(ctx, 917, WATER_Y + WATER_H / 2, 264, 34,
        mod.delta > 0 ? 'rgba(242,181,68,0.96)' : 'rgba(124,199,232,0.96)',
        (mod.delta > 0 ? '+' : '') + mod.delta +
          (mod.delta > 0 ? ' SURGE' : ' EBB') + ' (' + mod.turnsLeft +
          't) · both fleets',
        19, '#10222e');
    }

    // attack badges inside the channel on their lane centres: enemy badges
    // in the upper half pointing down, yours in the lower half pointing up.
    // The end screen shows the final board without attack badges.
    if (ui.screen !== 'end' && !ui.hideHand) {
      for (var vl = 0; vl < 3; vl++) {
        [['foe', 1 - viewAs, WATER_Y + 15, '▼'],
         ['me', viewAs, WATER_Y + WATER_H - 13, '▲']].forEach(function (cfg) {
          var who2 = cfg[1];
          if (!state.players[who2].lanes[vl] ||
              !R.isAfloat(state, who2, vl, tide)) return;
          var pw = R.effectivePower(state, who2, vl, tide);
          var empty = !state.players[1 - who2].lanes[vl];
          var label = cfg[3] + ' ' + pw + '⚔' + (empty ? ' →♥' : '');
          pill(ctx, LANE_X[vl], cfg[2], 76, 22,
            who2 === viewAs ? 'rgba(242,181,68,0.97)' : 'rgba(214,69,65,0.94)',
            label, 14, who2 === viewAs ? '#4a2f05' : '#ffffff');
        });
      }
    }

    // message / objective banner in its reserved band
    if (ui.message && ui.screen === 'play') {
      plate(ctx, 232, BANNER_Y, 1032, BANNER_H, 'rgba(8,28,42,0.82)');
      fitText(ctx, ui.message, 744, BANNER_Y + BANNER_H / 2 + 1, 1000, 20, 14,
        COL.foam, 'center', 700);
    }

    // your hand (hidden behind the end ledger)
    var rects = ui.hideHand ? [] : handLayout(me.hand.length);
    ui.handRects = rects;
    if (!ui.hideHand) {
      me.hand.forEach(function (id, i) {
        var card = CARD_BY_ID[id];
        var selected = ui.selected === i;
        var hover = ui.hover === i;
        drawHandCard(ctx, card, rects[i], {
          lift: selected ? 12 : hover ? 6 : 0,
          selected: selected,
          affordable: card.cost <= me.coins,
          dim: card.cost > me.coins || ui.busy,
          afloatState: card.kind === 'ship'
            ? R.canDeployAfloat(state, viewAs, id) : null,
          tide: tide,
          t: t,
          hotkey: i + 1
        });
      });
      drawCardBack(ctx, 1202, HAND_Y + 58, 44, 62);
      text(ctx, me.deck.length + ' deck', 1224, HAND_Y + 134, 14, COL.foam,
        'center', 700);
    }

    (ui.floaters || []).forEach(function (f) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - f.k);
      text(ctx, f.str, f.x, f.y - f.k * 56, f.size || 40, f.color, 'center', 800);
      ctx.restore();
    });
  }

  // ---- title / help / end screens ----------------------------------------------
  var VOYAGE_DECK_NOTE = {
    standard: 'mirror deck',
    raiders: 'shallow Tide Down deck',
    armada: 'heavy Tide Up deck'
  };

  function drawTitle(ctx, ui, t) {
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#0e324e');
    grad.addColorStop(1, '#081f30');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    drawChartContours(ctx, 180, 120);
    drawCompass(ctx, 1152, 116, 40, 0.6);
    text(ctx, 'DRAFTLINE', W / 2, 78, 88, '#ffffff', 'center', 800);
    text(ctx, 'Big ships need deep water.', W / 2, 142, 38, COL.gold, 'center', 800);
    text(ctx, 'Every ship attacks only while the tide covers its draft —',
      W / 2, 182, 23, COL.foam, 'center', 600);
    text(ctx, 'and the next three tides are always on show. Plan, don’t gamble.',
      W / 2, 212, 23, COL.foam, 'center', 600);

    // voyage selector: tide mini-graph and enemy Harbor on every card
    ui.buttons.voyages = [];
    R.VOYAGES.forEach(function (v, i) {
      var bw = 320, bx = W / 2 - bw * 1.5 - 16 + i * (bw + 16), by = 232, bh = 116;
      var sel = (ui.voyage || 'standard') === v.id;
      rr(ctx, bx, by, bw, bh, 14);
      ctx.fillStyle = sel ? 'rgba(242,181,68,0.95)' : 'rgba(17,64,94,0.8)';
      ctx.fill();
      ctx.strokeStyle = sel ? '#8a5a14' : COL.plateLine;
      ctx.lineWidth = sel ? 4 : 2;
      ctx.stroke();
      text(ctx, (i + 1) + '. ' + v.name, bx + bw / 2, by + 20, 21,
        sel ? '#4a2f05' : '#ffffff', 'center', 800);
      text(ctx, v.sub, bx + bw / 2, by + 40, 15,
        sel ? '#6b4a10' : COL.foam, 'center', 600);
      // tide cycle mini-graph with a numeral under every point
      var graphX = bx + 30, graphW = bw - 60;
      var graphTop = by + 56, graphBottom = by + 80;
      ctx.strokeStyle = sel ? '#6b4a10' : COL.gold;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      v.tideCycle.forEach(function (value, step) {
        var px = graphX + step * graphW / (v.tideCycle.length - 1);
        var py = graphBottom - (value - 1) / 4 * (graphBottom - graphTop);
        if (step === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      v.tideCycle.forEach(function (value, step) {
        var px = graphX + step * graphW / (v.tideCycle.length - 1);
        var py = graphBottom - (value - 1) / 4 * (graphBottom - graphTop);
        ctx.beginPath();
        ctx.arc(px, py, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = sel ? '#4a2f05' : '#ffffff';
        ctx.fill();
        text(ctx, String(value), px, by + 92, 12,
          sel ? '#6b4a10' : COL.foam, 'center', 700);
      });
      fitText(ctx, 'Enemy ♥ ' + v.enemyHarbor + ' · ' + VOYAGE_DECK_NOTE[v.id],
        bx + bw / 2, by + 108, bw - 24, 15, 12,
        sel ? '#4a2f05' : COL.foam, 'center', 700);
      ui.buttons.voyages.push({ x: bx, y: by, w: bw, h: bh, id: v.id });
    });

    var btn = { x: W / 2 - 150, y: 362, w: 300, h: 60 };
    ui.buttons.play = btn;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 16);
    ctx.fillStyle = COL.gold;
    ctx.fill();
    ctx.strokeStyle = '#8a5a14';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '⚓  SET SAIL', W / 2, btn.y + 31, 32, '#4a2f05', 'center', 800);
    text(ctx, '1-3 voyage · Enter sail · H how to play · M mute',
      W / 2, 438, 18, 'rgba(207,233,245,0.8)', 'center', 600);

    // seabed cross-section: five draft classes on the surface, a stepped
    // mud terrace under each keel at its own depth, dashed depth lines and
    // a measure bracket from the surface down to each terrace
    var surface = 532, depthUnit = 24;
    ctx.fillStyle = 'rgba(27,110,155,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (var x = 0; x <= W; x += 20) {
      ctx.lineTo(x, surface + Math.sin((x + t * 36) / 60) * 4);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
    for (var d = 1; d <= 5; d++) {
      var dy = surface + d * depthUnit;
      ctx.strokeStyle = 'rgba(207,233,245,0.35)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(30, dy);
      ctx.lineTo(W - 30, dy);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    var parade = ['reed-skiff', 'lantern-cutter', 'brine-brigantine',
      'anchor-galleon', 'leviathan-hulk'];
    var bounds = [0, 325, 535, 745, 955, W];
    ctx.beginPath();
    parade.forEach(function (id, i) {
      var terrace = surface + CARD_BY_ID[id].draft * depthUnit;
      if (i === 0) ctx.moveTo(bounds[i], terrace);
      else ctx.lineTo(bounds[i], terrace);
      ctx.lineTo(bounds[i + 1], terrace);
    });
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fillStyle = COL.mudDark;
    ctx.fill();
    ctx.strokeStyle = COL.mud;
    ctx.lineWidth = 4;
    ctx.beginPath();
    parade.forEach(function (id, i) {
      var terrace = surface + CARD_BY_ID[id].draft * depthUnit;
      if (i === 0) ctx.moveTo(bounds[i], terrace);
      else ctx.lineTo(bounds[i], terrace);
      ctx.lineTo(bounds[i + 1], terrace);
    });
    ctx.stroke();
    // shells and stones in the mud, placed deterministically
    for (var speck = 0; speck < 46; speck++) {
      var sx = (speck * 173) % W;
      var seg = Math.min(4, Math.floor(sx / 256));
      var segTerrace = surface + CARD_BY_ID[parade[seg]].draft * depthUnit;
      var sy = segTerrace + 14 + (speck * 37) % 54;
      if (sy < H - 26) {
        ctx.beginPath();
        ctx.ellipse(sx, sy, 5, 3, 0, 0, Math.PI * 2);
        ctx.fillStyle = speck % 3 ? 'rgba(201,168,106,0.5)' : 'rgba(207,233,245,0.35)';
        ctx.fill();
      }
    }
    for (var label = 1; label <= 5; label++) {
      text(ctx, '≋' + label, 52, surface + label * depthUnit, 17, COL.foam,
        'center', 800);
    }
    parade.forEach(function (id, i) {
      var card = CARD_BY_ID[id];
      var cx = 220 + i * 210;
      var terrace = surface + card.draft * depthUnit;
      var cy = surface - 14 + Math.sin(t * 1.8 + i * 1.4) * 3;
      // draft measure bracket beside the hull
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(cx + 58, surface);
      ctx.lineTo(cx + 58, terrace);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(cx + 50, surface);
      ctx.lineTo(cx + 66, surface);
      ctx.moveTo(cx + 50, terrace);
      ctx.lineTo(cx + 66, terrace);
      ctx.stroke();
      text(ctx, '≋' + card.draft, cx + 82, (surface + terrace) / 2, 16,
        '#ffffff', 'center', 800);
      SHIPS.drawShip(ctx, card, cx, cy, 0.62 * Math.sqrt(card.scale || 1),
        { t: t });
      fitText(ctx, card.name, cx, terrace + 20, 196, 16, 12, '#ffffff',
        'center', 700);
    });
    text(ctx, 'draft = how deep the water must be', W / 2, 702, 19, COL.foam,
      'center', 700);
  }

  function drawHelp(ctx, ui) {
    ctx.fillStyle = 'rgba(4,16,26,0.78)';
    ctx.fillRect(0, 0, W, H);
    plate(ctx, 220, 52, 840, 616, 'rgba(10,34,52,0.97)');
    text(ctx, 'HOW TO PLAY', W / 2, 96, 42, '#ffffff', 'center', 800);
    var lines = [
      ['Goal', 'Sink the enemy Harbor to 0 before yours falls.'],
      ['Voyages', 'Harbourmaster (mirror deck), Shoal Raiders (low water,'],
      ['', 'Tide Down), Grand Armada (heavy hulls, king tide).'],
      ['Tide', 'The tide cycles in the open; CHART AHEAD in the left rail'],
      ['', 'always forecasts the next three values.'],
      ['Draft ≋', 'A ship attacks at the end of your turn only if its draft'],
      ['', 'is no deeper than the tide. Deeper = GROUNDED in the mud,'],
      ['', 'still attackable, dealing nothing.'],
      ['Traits', 'SCOUT draws at low tide · PILOT neighbours -1 draft ·'],
      ['', 'RAM +2 vs grounded · SHOAL +1 at tide ≤ 2 · BULWARK +2'],
      ['', 'Harbor · REFLOAT +2 when rising water lifts a grounded'],
      ['', 'Galleon (lost if it grounds again) · WAKE splashes 2.'],
      ['Refit', 'All docks full? Deploy over your own GROUNDED ship.'],
      ['Spells', 'Tide Up/Down ±2 for 2 turns — both fleets feel it.'],
      ['', 'Storm hits draft 4+ ships. Repair +3 hull or Harbor.'],
      ['Repair', 'With Repair selected: R or Enter repairs your Harbor,'],
      ['', 'A/S/D or click repairs a ship. A full target keeps the card.'],
      ['Keys', '1-8 select card · A/S/D or click a dock · Space end turn'],
      ['', 'Esc cancel · H help · M mute']
    ];
    lines.forEach(function (line, i) {
      var y = 138 + i * 25;
      if (line[0]) text(ctx, line[0], 272, y, 20, COL.gold, 'left', 800);
      fitText(ctx, line[1], 410, y, 620, 20, 15, COL.foam, 'left', 600);
    });
    text(ctx, 'Press H or click to close', W / 2, 640, 18,
      'rgba(207,233,245,0.8)', 'center', 600);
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
    fitText(ctx, 'Round ' + R.roundOf(state) + '   ·   Your Harbor ♥ ' +
      Math.max(0, state.players[viewAs].harbor) + '   ·   Enemy Harbor ♥ ' +
      Math.max(0, state.players[1 - viewAs].harbor) + '   ·   Ships sunk ' +
      state.players[viewAs].shipsSunk,
      748, 620, 980, 21, 15, COL.foam, 'center', 700);
    var btn = { x: 748 - 150, y: 640, w: 300, h: 54 };
    ui.buttons.playAgain = btn;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 14);
    ctx.fillStyle = COL.gold;
    ctx.fill();
    ctx.strokeStyle = '#8a5a14';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, '⚓  PLAY AGAIN', 748, btn.y + 28, 27, '#4a2f05', 'center', 800);
  }

  root.DL = root.DL || {};
  root.DL.render = {
    W: W, H: H, LANE_X: LANE_X, LANE_W: LANE_W, PLAQUE_H: PLAQUE_H,
    ENEMY_Y: ENEMY_Y, WATER_Y: WATER_Y, WATER_H: WATER_H, PLAYER_Y: PLAYER_Y,
    BANNER_Y: BANNER_Y, HAND_Y: HAND_Y, CARD_W: CARD_W, CARD_H: CARD_H,
    handLayout: handLayout, drawTable: drawTable, drawTitle: drawTitle,
    drawHelp: drawHelp, drawEnd: drawEnd, drawShip: SHIPS.drawShip
  };
})(typeof window !== 'undefined' ? window : globalThis);
