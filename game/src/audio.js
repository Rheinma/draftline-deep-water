// DRAFTLINE sound: every effect is synthesised with WebAudio, no audio files.
// Gentle filtered-noise waves under the table, wooden thocks for deployments,
// a low boom for harbour hits, and a rising/falling arpeggio at the end.
(function (root) {
  'use strict';
  var ctx = null, master = null, muted = false, wavesStarted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + dur + 0.02);
  }

  function noise(dur, vol, filterFreq, delay) {
    if (!ensure()) return;
    var t = ctx.currentTime + (delay || 0);
    var len = Math.max(1, (ctx.sampleRate * dur) | 0);
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var src = ctx.createBufferSource(); src.buffer = buffer;
    var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = filterFreq || 800;
    var gain = ctx.createGain(); gain.gain.value = vol || 0.15;
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(t);
  }

  function startWaves() {
    if (wavesStarted || !ensure()) return;
    wavesStarted = true;
    var len = ctx.sampleRate * 4;
    var buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = buffer.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { // brown-ish noise, looped
      var white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    var src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true;
    var filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    var gain = ctx.createGain(); gain.gain.value = 0.05;
    var lfo = ctx.createOscillator(); lfo.frequency.value = 0.09;
    var lfoGain = ctx.createGain(); lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain); lfoGain.connect(gain.gain);
    src.connect(filter); filter.connect(gain); gain.connect(master);
    src.start(); lfo.start();
  }

  var api = {
    unlock: function () { ensure(); startWaves(); },
    toggleMute: function () {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    isMuted: function () { return muted; },
    select: function () { tone(660, 0.07, 'triangle', 0.08); },
    deploy: function () { noise(0.18, 0.22, 500); tone(140, 0.16, 'sine', 0.22, 70); },
    splash: function () { noise(0.4, 0.16, 1200); },
    attack: function () { noise(0.25, 0.28, 700); tone(110, 0.3, 'sawtooth', 0.1, 45); },
    harborHit: function () { tone(70, 0.55, 'sine', 0.4, 38); noise(0.5, 0.3, 400); },
    sink: function () { tone(300, 0.7, 'sine', 0.16, 60); noise(0.7, 0.14, 600, 0.05); },
    coin: function () { tone(1180, 0.09, 'square', 0.05); tone(1560, 0.12, 'square', 0.05, null, 0.07); },
    spell: function () { tone(420, 0.35, 'sine', 0.14, 880); noise(0.3, 0.08, 1800); },
    grounded: function () { tone(120, 0.25, 'triangle', 0.14, 80); noise(0.2, 0.1, 300); },
    error: function () { tone(180, 0.15, 'square', 0.07, 140); },
    win: function () { [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0.4, 'triangle', 0.16, null, i * 0.14); }); },
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone(f, 0.45, 'triangle', 0.16, null, i * 0.16); }); }
  };
  root.DL = root.DL || {};
  root.DL.audio = api;
})(typeof window !== 'undefined' ? window : globalThis);
