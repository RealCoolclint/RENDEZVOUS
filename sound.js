(function() {
  var STORAGE_KEY = 'ts_rdv_son';
  var MUSIC_LEVEL = 0.111;
  var UI_LEVEL = 0.5;
  var FADE_IN = 3;
  var FADE_OUT = 0.8;
  var FADE_HIDDEN = 0.5;

  var on = false;
  var ctx = null;
  var musicEl = null;
  var musicGain = null;
  var uiGain = null;
  var fadeToken = 0;
  var armed = false;

  function readStored() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function writeStored(active) {
    try {
      localStorage.setItem(STORAGE_KEY, active ? '1' : '0');
    } catch (e) {}
  }

  function soundButton() {
    return document.getElementById('sound-toggle');
  }

  function updateButton() {
    var btn = soundButton();
    if (!btn) return;
    btn.textContent = on ? 'SON : ACTIF' : 'SON : COUPÉ';
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function ensureGraph() {
    if (ctx) return true;
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      var audioCtx = new AudioCtx();
      var music = audioCtx.createGain();
      music.gain.value = 0;
      music.connect(audioCtx.destination);
      var ui = audioCtx.createGain();
      ui.gain.value = UI_LEVEL;
      ui.connect(audioCtx.destination);
      var el = new Audio('assets/ambiance_RENDEZVOUS_loop_v2.mp3');
      el.loop = true;
      el.preload = 'auto';
      audioCtx.createMediaElementSource(el).connect(music);
      ctx = audioCtx;
      musicGain = music;
      uiGain = ui;
      musicEl = el;
      return true;
    } catch (e) {
      return false;
    }
  }

  function fadeMusicTo(target, seconds, after) {
    if (!ctx || !musicGain) return;
    fadeToken += 1;
    var token = fadeToken;
    var now = ctx.currentTime;
    var param = musicGain.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + seconds);
    if (!after) return;
    setTimeout(function() {
      if (token !== fadeToken) return;
      after();
    }, seconds * 1000);
  }

  function startMusic() {
    if (!ctx || !musicEl || !on || document.hidden) return;
    var pending = musicEl.play();
    if (pending && typeof pending.catch === 'function') {
      pending.catch(function() {});
    }
    fadeMusicTo(MUSIC_LEVEL, FADE_IN);
  }

  function beginAudio() {
    if (!ensureGraph()) return;
    var pending = ctx.resume();
    if (pending && typeof pending.catch === 'function') {
      pending.catch(function() {});
    }
    startMusic();
  }

  function removeArm() {
    if (!armed) return;
    document.removeEventListener('pointerdown', onFirstGesture, true);
    document.removeEventListener('keydown', onFirstGesture, true);
    armed = false;
  }

  function isSoundButton(target) {
    var btn = soundButton();
    return !!(btn && target && (target === btn || btn.contains(target)));
  }

  function onFirstGesture(event) {
    if (isSoundButton(event.target)) return;
    removeArm();
    if (!on || ctx) return;
    beginAudio();
  }

  function armFirstGesture() {
    if (armed || ctx || !on) return;
    armed = true;
    document.addEventListener('pointerdown', onFirstGesture, true);
    document.addEventListener('keydown', onFirstGesture, true);
  }

  function toggle() {
    on = !on;
    writeStored(on);
    updateButton();
    removeArm();
    if (on) {
      beginAudio();
    } else {
      fadeMusicTo(0, FADE_OUT, function() {
        if (!on && musicEl) musicEl.pause();
      });
    }
  }

  function tone(freq, start, dur, peak, type, freqEnd) {
    var osc = ctx.createOscillator();
    var gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(freqEnd, start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(uiGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function noise(start, dur, peak, f1, f2) {
    var rate = ctx.sampleRate;
    var length = Math.max(1, Math.floor(rate * dur));
    var buffer = ctx.createBuffer(1, length, rate);
    var data = buffer.getChannelData(0);
    var i;
    for (i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    var src = ctx.createBufferSource();
    src.buffer = buffer;
    var filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(f1, start);
    filter.frequency.exponentialRampToValueAtTime(f2, start + dur);
    var gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + dur * 0.45);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(uiGain);
    src.start(start);
    src.stop(start + dur);
  }

  function play(name) {
    if (!on || !ctx || !uiGain) return;
    var t = ctx.currentTime + 0.01;
    var freqs;
    var n;
    if (name === 'tic') {
      tone(2200, t, 0.045, 0.08, 'sine', 1500);
    } else if (name === 'ouvrir') {
      noise(t, 0.28, 0.12, 350, 1800);
    } else if (name === 'fermer') {
      noise(t, 0.24, 0.1, 1800, 350);
    } else if (name === 'lancer') {
      freqs = [523, 659, 784, 1047];
      for (n = 0; n < freqs.length; n++) {
        tone(freqs[n], t + n * 0.035, 0.75, 0.05);
      }
    }
  }

  document.addEventListener('visibilitychange', function() {
    if (!ctx) return;
    if (document.hidden) {
      fadeMusicTo(0, FADE_HIDDEN, function() {
        if ((document.hidden || !on) && musicEl) musicEl.pause();
      });
    } else if (on) {
      var pending = ctx.resume();
      if (pending && typeof pending.catch === 'function') {
        pending.catch(function() {});
      }
      startMusic();
    }
  });

  function init() {
    on = readStored();
    updateButton();
    var btn = soundButton();
    if (btn) btn.addEventListener('click', toggle);
    if (on) armFirstGesture();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.RdvSound = {
    isOn: function() { return on; },
    toggle: toggle,
    play: play
  };
})();
