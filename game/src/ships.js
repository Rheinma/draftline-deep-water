// DRAFTLINE ship illustration: every hull is drawn procedurally on canvas,
// no image assets. Each card gets its own silhouette and deck furniture so
// draft class reads at a glance: reed bundles and a lateen sail on the
// Skiff, a draped net on the Dory, a lit lantern on the PILOT Cutter, a
// brass ram on the Sloop, coral trim on the Reef Runner, a shield rail on
// the Brigantine, tiered stern castles on the Galleon and Hulk.
//
// Geometry contract: drawShip takes a ready-made scale s. The hull spans
// 150s wide, mast tops stay within 80s above the centre point and the keel
// within 26s below it, so callers can place ships without clipping masts.
// dockScale / handScale keep the dock and hand sizes in one place.
(function (root) {
  'use strict';

  function dockScale(card) {
    return 0.68 * Math.pow(card.scale || 1, 0.55);
  }

  function handScale(card) {
    return 0.42 * Math.pow(card.scale || 1, 0.42);
  }

  function line(ctx, x1, y1, x2, y2, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function ellipse(ctx, cx, cy, rx, ry, color) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // One billowing square sail hanging from a yard at (mx, topY).
  function drawSail(ctx, card, mx, topY, width, height, s, grounded) {
    var billow = (grounded ? 4 : 11) * s;
    ctx.beginPath();
    ctx.moveTo(mx - width / 2, topY);
    ctx.lineTo(mx + width / 2, topY);
    ctx.quadraticCurveTo(mx + width / 2 + billow, topY + height * 0.55,
      mx + width * 0.34, topY + height);
    ctx.quadraticCurveTo(mx, topY + height + billow * 0.7,
      mx - width * 0.34, topY + height);
    ctx.quadraticCurveTo(mx - width / 2 + billow * 0.4, topY + height * 0.5,
      mx - width / 2, topY);
    ctx.closePath();
    ctx.fillStyle = card.sailColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(16,34,46,0.4)';
    ctx.lineWidth = Math.max(1, 1.6 * s);
    ctx.stroke();
    // cloth seams and a shaded foot
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = 'rgba(16,34,46,0.16)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(mx + i * width * 0.26, topY);
      ctx.quadraticCurveTo(mx + i * width * 0.26 + billow, topY + height * 0.55,
        mx + i * width * 0.2, topY + height);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(16,34,46,0.10)';
    ctx.fillRect(mx - width / 2, topY + height * 0.68, width + billow, height * 0.4);
    if (card.id === 'reef-runner') {
      ctx.fillStyle = 'rgba(46,125,116,0.55)';
      ctx.fillRect(mx - width / 2, topY + height * 0.3, width + billow, height * 0.16);
    }
    if (card.id === 'brine-brigantine') {
      ctx.fillStyle = 'rgba(74,63,107,0.5)';
      ctx.fillRect(mx - width / 2, topY + height * 0.42, width + billow, height * 0.14);
    }
    ctx.restore();
    // yard
    line(ctx, mx - width / 2 - 4 * s, topY, mx + width / 2 + 4 * s, topY,
      '#3d2c1c', Math.max(1.6, 3.2 * s));
  }

  function drawPennant(ctx, x, y, s, color, grounded, t) {
    var droop = grounded ? 7 * s : Math.sin(t * 3 + x) * 2 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 13 * s, y + 2 * s + droop, x + 24 * s, y + 6 * s + droop);
    ctx.quadraticCurveTo(x + 12 * s, y + 8 * s + droop, x, y + 11 * s);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawMastsAndSails(ctx, card, s, opts) {
    var deckY = -14 * s;
    var sails = card.sails || 2;
    var t = opts.t || 0;

    if (card.id === 'reed-skiff') {
      // lateen yard with a triangular woven sail
      line(ctx, -34 * s, deckY, 30 * s, -72 * s, '#3d2c1c', Math.max(2, 3.6 * s));
      ctx.beginPath();
      ctx.moveTo(-30 * s, deckY - 4 * s);
      ctx.lineTo(28 * s, -70 * s);
      ctx.quadraticCurveTo(6 * s, -34 * s, 34 * s, deckY - 2 * s);
      ctx.closePath();
      ctx.fillStyle = card.sailColor;
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,34,46,0.4)';
      ctx.lineWidth = Math.max(1, 1.6 * s);
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(138,107,63,0.45)';
      for (var w = 0; w < 5; w++) {
        line(ctx, -34 * s, deckY - w * 13 * s, 38 * s, deckY - w * 13 * s,
          'rgba(138,107,63,0.45)', Math.max(1, 1.4 * s));
      }
      ctx.restore();
      drawPennant(ctx, 30 * s, -72 * s, s, opts.enemy ? '#d64541' : '#1f9d8a',
        opts.grounded, t);
      return;
    }

    var spread = sails >= 4 ? 34 : 40;
    var masts = [];
    for (var i = 0; i < sails; i++) {
      var offset = i - (sails - 1) / 2;
      masts.push({
        x: offset * spread * s,
        top: deckY - (66 - Math.abs(offset) * 9) * s,
        main: Math.abs(offset) < 0.6
      });
    }
    // rigging behind the sails
    ctx.strokeStyle = 'rgba(30,42,52,0.38)';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    masts.forEach(function (mast) {
      ctx.beginPath();
      ctx.moveTo(mast.x, mast.top + 4 * s);
      ctx.lineTo(72 * s, deckY + 2 * s);
      ctx.moveTo(mast.x, mast.top + 4 * s);
      ctx.lineTo(-72 * s, deckY + 2 * s);
      ctx.stroke();
    });
    masts.forEach(function (mast) {
      var sailH = (mast.main ? 42 : 36) * s;
      var sailW = (sails >= 4 ? 30 : 36) * s;
      drawSail(ctx, card, mast.x, mast.top + 8 * s, sailW, sailH, s, opts.grounded);
      line(ctx, mast.x, deckY, mast.x, mast.top, '#3d2c1c', Math.max(2, 4 * s));
      if (mast.main) {
        drawPennant(ctx, mast.x, mast.top, s,
          opts.enemy ? '#d64541' : '#1f9d8a', opts.grounded, t);
      }
    });
    // bowsprit on the lighter hulls
    if (card.draft <= 3) {
      line(ctx, 58 * s, deckY, 86 * s, deckY - 22 * s, '#3d2c1c',
        Math.max(1.8, 3.4 * s));
    }
  }

  function drawSternCastle(ctx, card, s) {
    if (card.draft < 4) return;
    var tiers = card.id === 'leviathan-hulk' ? 3 : 2;
    for (var i = 0; i < tiers; i++) {
      var w = (38 - i * 8) * s;
      var h = 17 * s;
      var x = -74 * s + i * 4 * s;
      var y = -14 * s - (i + 1) * h + 4 * s;
      ctx.fillStyle = card.hullColor;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = 'rgba(10,20,28,0.55)';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.strokeRect(x, y, w, h);
      ctx.fillStyle = '#f2b544';
      ctx.fillRect(x, y, w, 3.5 * s);
      ctx.fillStyle = '#ffe9a8';
      for (var win = 0; win < 3 - i; win++) {
        ctx.fillRect(x + (6 + win * 11) * s, y + 7 * s, 6 * s, 7 * s);
      }
    }
  }

  function drawDeckFurniture(ctx, card, s, opts) {
    var deckY = -14 * s;
    if (card.id === 'net-dory') {
      // fishing net draped over the rail, cork buoys along its foot
      ctx.strokeStyle = 'rgba(70,90,60,0.75)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      for (var i = 0; i < 6; i++) {
        line(ctx, (-52 + i * 17) * s, deckY + 2 * s,
          (-44 + i * 17) * s, deckY + 24 * s, 'rgba(70,90,60,0.75)',
          Math.max(1, 1.4 * s));
        line(ctx, (-44 + i * 17) * s, deckY + 2 * s,
          (-52 + i * 17) * s, deckY + 24 * s, 'rgba(70,90,60,0.55)',
          Math.max(1, 1.2 * s));
      }
      for (var b = 0; b < 5; b++) {
        ellipse(ctx, (-46 + b * 22) * s, deckY + 26 * s, 4.5 * s, 4.5 * s, '#e8f0d8');
      }
    }
    if (card.id === 'lantern-cutter') {
      // stern lantern post with a warm glow: the PILOT light
      line(ctx, -62 * s, deckY, -62 * s, deckY - 34 * s, '#3d2c1c',
        Math.max(2, 3.4 * s));
      var flicker = 0.32 + Math.sin((opts.t || 0) * 5) * 0.05;
      ellipse(ctx, -62 * s, deckY - 40 * s, 15 * s, 15 * s,
        'rgba(255,214,90,' + flicker.toFixed(3) + ')');
      ellipse(ctx, -62 * s, deckY - 40 * s, 6.5 * s, 7.5 * s, '#ffd65a');
      ctx.strokeStyle = '#8a5a14';
      ctx.lineWidth = Math.max(1, 1.6 * s);
      ctx.strokeRect(-68 * s, deckY - 48 * s, 12 * s, 16 * s);
    }
    if (card.id === 'salt-sloop') {
      // salt sacks heaped on deck
      ellipse(ctx, -34 * s, deckY - 4 * s, 15 * s, 9 * s, '#f4efe2');
      ellipse(ctx, -12 * s, deckY - 6 * s, 13 * s, 10 * s, '#e9e2cf');
      ellipse(ctx, 8 * s, deckY - 3 * s, 12 * s, 8 * s, '#f4efe2');
    }
    if (card.id === 'brine-brigantine') {
      // shield rail: the BULWARK made visible
      for (var sh = -3; sh <= 3; sh++) {
        var sx = sh * 19 * s;
        ctx.beginPath();
        ctx.moveTo(sx - 8 * s, deckY - 16 * s);
        ctx.lineTo(sx + 8 * s, deckY - 16 * s);
        ctx.lineTo(sx + 8 * s, deckY - 2 * s);
        ctx.quadraticCurveTo(sx, deckY + 6 * s, sx - 8 * s, deckY - 2 * s);
        ctx.closePath();
        ctx.fillStyle = sh % 2 ? '#4a3f6b' : '#ddd6f5';
        ctx.fill();
        ctx.strokeStyle = 'rgba(16,34,46,0.5)';
        ctx.lineWidth = Math.max(1, 1.4 * s);
        ctx.stroke();
        ellipse(ctx, sx, deckY - 9 * s, 3 * s, 3 * s, '#f2b544');
      }
    }
    if (card.id === 'reef-runner') {
      // coral sprigs lashed to the rail
      ctx.strokeStyle = '#e88ca0';
      ctx.lineWidth = Math.max(1.6, 2.6 * s);
      [-44, 40].forEach(function (baseX) {
        for (var branch = -1; branch <= 1; branch++) {
          ctx.beginPath();
          ctx.moveTo(baseX * s, deckY);
          ctx.quadraticCurveTo((baseX + branch * 7) * s, deckY - 10 * s,
            (baseX + branch * 11) * s, deckY - 18 * s);
          ctx.stroke();
        }
      });
    }
    if (card.id === 'reed-skiff') {
      ellipse(ctx, -30 * s, deckY - 3 * s, 14 * s, 8 * s, '#c9a86a');
      ellipse(ctx, 26 * s, deckY - 2 * s, 11 * s, 7 * s, '#b8945a');
    }
  }

  function drawHull(ctx, card, s, opts) {
    var deckY = -14 * s;
    // keel fin, deeper with draft class
    ctx.beginPath();
    ctx.moveTo(-26 * s, 16 * s);
    ctx.lineTo(30 * s, 16 * s);
    ctx.lineTo(10 * s, (18 + card.draft * 1.8) * s);
    ctx.lineTo(-12 * s, (18 + card.draft * 1.8) * s);
    ctx.closePath();
    ctx.fillStyle = 'rgba(16,34,46,0.55)';
    ctx.fill();
    // rudder
    ctx.fillStyle = 'rgba(16,34,46,0.7)';
    ctx.fillRect(-72 * s, 2 * s, 7 * s, 20 * s);

    // main hull: raised bow to the right, curved belly, flat stern
    ctx.beginPath();
    ctx.moveTo(-75 * s, deckY);
    ctx.quadraticCurveTo(-40 * s, deckY - 5 * s, 30 * s, deckY - 4 * s);
    ctx.quadraticCurveTo(66 * s, deckY - 8 * s, 78 * s, deckY - 16 * s);
    ctx.quadraticCurveTo(74 * s, 6 * s, 48 * s, 16 * s);
    ctx.quadraticCurveTo(0, 25 * s, -46 * s, 18 * s);
    ctx.quadraticCurveTo(-72 * s, 12 * s, -75 * s, deckY);
    ctx.closePath();
    ctx.fillStyle = card.hullColor;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,20,28,0.6)';
    ctx.lineWidth = Math.max(1.4, 2.2 * s);
    ctx.stroke();

    ctx.save();
    ctx.clip();
    // plank seams following the belly
    ctx.strokeStyle = 'rgba(10,20,28,0.28)';
    ctx.lineWidth = Math.max(1, 1.5 * s);
    [2, 10].forEach(function (offsetY) {
      ctx.beginPath();
      ctx.moveTo(-76 * s, offsetY * s);
      ctx.quadraticCurveTo(0, (offsetY + 9) * s, 76 * s, (offsetY - 4) * s);
      ctx.stroke();
    });
    if (card.id === 'reed-skiff') {
      // bound reed tubes
      ctx.strokeStyle = 'rgba(76,56,35,0.5)';
      for (var tube = -6; tube <= 6; tube++) {
        line(ctx, tube * 11 * s, deckY, tube * 10 * s, 20 * s,
          'rgba(76,56,35,0.5)', Math.max(1, 1.6 * s));
      }
    }
    if (card.id === 'leviathan-hulk') {
      // barnacle speckle below the waterline
      ctx.fillStyle = 'rgba(207,233,245,0.5)';
      for (var barn = 0; barn < 14; barn++) {
        var bx = (-58 + (barn * 37) % 116) * s;
        var by = (10 + (barn * 13) % 10) * s;
        ellipse(ctx, bx, by, 2.4 * s, 1.8 * s, 'rgba(207,233,245,0.5)');
      }
    }
    ctx.restore();

    // gold rail stripe
    ctx.beginPath();
    ctx.moveTo(-75 * s, deckY);
    ctx.quadraticCurveTo(-40 * s, deckY - 5 * s, 30 * s, deckY - 4 * s);
    ctx.quadraticCurveTo(66 * s, deckY - 8 * s, 78 * s, deckY - 16 * s);
    ctx.strokeStyle = '#f2b544';
    ctx.lineWidth = Math.max(2, 4.5 * s);
    ctx.stroke();

    // portholes on light hulls, gunports on heavy hulls
    if (card.draft >= 4) {
      for (var port = -2; port <= 2; port++) {
        var px = port * 24 * s;
        ctx.fillStyle = '#14100c';
        ctx.fillRect(px - 5.5 * s, -2 * s, 11 * s, 11 * s);
        ctx.strokeStyle = '#f2b544';
        ctx.lineWidth = Math.max(1, 1.4 * s);
        ctx.strokeRect(px - 5.5 * s, -2 * s, 11 * s, 11 * s);
      }
    } else if (card.id !== 'net-dory') {
      for (var hole = -2; hole <= 2; hole++) {
        ellipse(ctx, hole * 24 * s, 4 * s, 4.4 * s, 4.4 * s, '#ffe9a8');
        ctx.strokeStyle = 'rgba(10,20,28,0.5)';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.beginPath();
        ctx.arc(hole * 24 * s, 4 * s, 4.4 * s, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (card.id === 'salt-sloop') {
      // brass RAM at the waterline
      ctx.beginPath();
      ctx.moveTo(62 * s, 8 * s);
      ctx.lineTo(92 * s, 15 * s);
      ctx.lineTo(60 * s, 19 * s);
      ctx.closePath();
      ctx.fillStyle = '#c9973f';
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,20,0.7)';
      ctx.lineWidth = Math.max(1, 1.4 * s);
      ctx.stroke();
    }
    if (card.id === 'anchor-galleon') {
      // anchor emblem painted on the hull side
      ctx.strokeStyle = '#f2b544';
      ctx.lineWidth = Math.max(1.8, 3 * s);
      ctx.beginPath();
      ctx.arc(0, -6 * s, 4.5 * s, 0, Math.PI * 2);
      ctx.stroke();
      line(ctx, 0, -2 * s, 0, 14 * s, '#f2b544', Math.max(1.8, 3 * s));
      line(ctx, -8 * s, 2 * s, 8 * s, 2 * s, '#f2b544', Math.max(1.8, 3 * s));
      ctx.beginPath();
      ctx.arc(0, 6 * s, 10 * s, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
    }
    if (card.id === 'leviathan-hulk') {
      // watchful eye at the bow
      ellipse(ctx, 58 * s, -8 * s, 7 * s, 5 * s, '#cfe3ef');
      ellipse(ctx, 59 * s, -8 * s, 3 * s, 3 * s, '#10222e');
    }
  }

  function drawWaterContact(ctx, card, s, opts) {
    if (opts.grounded) {
      // mud mounds heaped against the hull, splashes on the planks
      ellipse(ctx, -46 * s, 20 * s, 34 * s, 10 * s, '#6b5136');
      ellipse(ctx, 6 * s, 23 * s, 42 * s, 11 * s, '#7a5c3d');
      ellipse(ctx, 52 * s, 20 * s, 30 * s, 9 * s, '#6b5136');
      ellipse(ctx, -18 * s, 17 * s, 22 * s, 7 * s, '#4c3823');
      ctx.fillStyle = 'rgba(107,81,54,0.8)';
      for (var splash = 0; splash < 9; splash++) {
        ellipse(ctx, (-56 + (splash * 29) % 112) * s,
          (8 + (splash * 17) % 10) * s, 3 * s, 2.2 * s, 'rgba(107,81,54,0.8)');
      }
    } else {
      // foam collar and a short wake astern
      ctx.strokeStyle = 'rgba(207,233,245,0.85)';
      ctx.lineWidth = Math.max(1.6, 3 * s);
      ctx.beginPath();
      ctx.moveTo(-78 * s, 20 * s);
      ctx.quadraticCurveTo(0, 29 * s, 80 * s, 18 * s);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(207,233,245,0.45)';
      ctx.beginPath();
      ctx.moveTo(-96 * s, 24 * s);
      ctx.quadraticCurveTo(-60 * s, 30 * s, -30 * s, 26 * s);
      ctx.stroke();
      if (card.id === 'leviathan-hulk') {
        ctx.beginPath();
        ctx.moveTo(80 * s, 20 * s);
        ctx.quadraticCurveTo(96 * s, 26 * s, 90 * s, 32 * s);
        ctx.stroke();
      }
    }
  }

  function drawShip(ctx, card, cx, cy, s, opts) {
    opts = opts || {};
    ctx.save();
    ctx.translate(cx, cy);
    if (opts.tilt) ctx.rotate(opts.tilt);
    if (opts.flip) ctx.scale(-1, 1);
    drawMastsAndSails(ctx, card, s, opts);
    drawSternCastle(ctx, card, s);
    drawDeckFurniture(ctx, card, s, opts);
    drawHull(ctx, card, s, opts);
    drawWaterContact(ctx, card, s, opts);
    ctx.restore();
  }

  root.DL = root.DL || {};
  root.DL.ships = {
    drawShip: drawShip,
    dockScale: dockScale,
    handScale: handScale
  };
})(typeof window !== 'undefined' ? window : globalThis);
