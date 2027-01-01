/* BLACKOUT: 격리구역 — sound manager (WebAudio buffers + HTMLAudio fallback + BGM loop)
   v3.1: per-weapon gunshot synthesis (P226 / M870 shotgun boom / MP5 tight auto tick)
   built by pitch-shifting + filtering the local shot.mp3 sample and layering short noise bursts. */
(function (global) {
  'use strict';

  const SFX_FILES = {
    shot: 'assets/audio/shot.mp3',
    reload: 'assets/audio/reload.mp3',
    headshot: 'assets/audio/headshot.mp3',
    'boss-roar': 'assets/audio/boss-roar.mp3',
    'boss-hit': 'assets/audio/boss-hit.mp3',
    warn: 'assets/audio/warn.mp3',
    hurt: 'assets/audio/hurt.mp3',
    cancel: 'assets/audio/cancel.mp3',
    empty: 'assets/audio/empty.mp3',
    clear: 'assets/audio/clear.mp3',
    gameover: 'assets/audio/gameover.mp3',
    start: 'assets/audio/start.mp3',
    'grenade-throw': 'assets/audio/grenade-throw.mp3',
    explosion: 'assets/audio/explosion.mp3',
    'knife-slash': 'assets/audio/knife-slash.mp3'
  };
  const SFX_VOL = {
    shot: 0.62, reload: 0.58, headshot: 0.74, 'boss-roar': 0.8, 'boss-hit': 0.62, warn: 0.3,
    hurt: 0.66, cancel: 0.62, empty: 0.34, clear: 0.62, gameover: 0.62, start: 0.58,
    'grenade-throw': 0.7, explosion: 0.92, 'knife-slash': 0.76
  };
  const BGM_SRC = 'assets/audio/bgm.mp3';

  let ac = null;
  let buffers = {};          // decoded AudioBuffers
  let pools = {};            // fallback HTMLAudio pools
  let poolIdx = {};
  let unlocked = false;
  let muted = false;
  let bgmEl = null;
  let bgmWanted = false;     // wants to be playing (in gameplay)
  let bgmVol = 0.42;
  let bgmCurVol = 0;
  let bgmFadeTimer = null;
  let noiseBuf = null;

  function safePlay(el) {
    try {
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
  }

  function makeNoise() {
    if (!ac || noiseBuf) return;
    const len = Math.floor(ac.sampleRate * 0.5);
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  function buildPools() {
    for (const k in SFX_FILES) {
      const arr = [];
      for (let i = 0; i < 4; i++) {
        const a = new Audio(SFX_FILES[k]);
        a.preload = 'auto';
        a.volume = SFX_VOL[k] || 0.6;
        arr.push(a);
      }
      pools[k] = arr;
      poolIdx[k] = 0;
    }
  }

  function loadBuffers() {
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return;
    try {
      ac = new AC();
    } catch (e) {
      ac = null;
      return;
    }
    makeNoise();
    for (const k in SFX_FILES) {
      (function (key) {
        fetch(SFX_FILES[key])
          .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.arrayBuffer(); })
          .then(function (ab) {
            return new Promise(function (res, rej) {
              const p = ac.decodeAudioData(ab, res, rej);
              if (p && p.catch) p.catch(rej);
            });
          })
          .then(function (buf) { buffers[key] = buf; })
          .catch(function () { /* fallback pool still works */ });
      })(k);
    }
  }

  // opts: { type:'lowpass'|'highpass', freq, Q }
  function playBuffer(name, vol, rate, opts) {
    if (!ac || !buffers[name]) return false;
    try {
      if (ac.state === 'suspended') ac.resume();
      const src = ac.createBufferSource();
      src.buffer = buffers[name];
      src.playbackRate.value = rate || 1;
      const g = ac.createGain();
      g.gain.value = (vol == null ? (SFX_VOL[name] || 0.6) : vol);
      if (opts && opts.type) {
        const f = ac.createBiquadFilter();
        f.type = opts.type; f.frequency.value = opts.freq || 1200; f.Q.value = opts.Q || 0.7;
        src.connect(f); f.connect(g);
      } else src.connect(g);
      g.connect(ac.destination);
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
  }

  // short filtered noise layer (shotgun thump / smg snap / shell click)
  function noiseLayer(vol, dur, freq, type, rate) {
    if (!ac || !noiseBuf || muted) return false;
    try {
      if (ac.state === 'suspended') ac.resume();
      const src = ac.createBufferSource();
      src.buffer = noiseBuf;
      src.playbackRate.value = rate || 1;
      const f = ac.createBiquadFilter();
      f.type = type || 'lowpass'; f.frequency.value = freq || 900; f.Q.value = 0.8;
      const g = ac.createGain();
      const t0 = ac.currentTime;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
      src.connect(f); f.connect(g); g.connect(ac.destination);
      src.start(t0); src.stop(t0 + dur + 0.02);
      return true;
    } catch (e) { return false; }
  }

  function playPool(name, vol, rate) {
    const arr = pools[name];
    if (!arr) return;
    const i = poolIdx[name] % arr.length;
    poolIdx[name]++;
    const a = arr[i];
    try {
      a.pause();
      a.currentTime = 0;
      a.volume = Math.max(0, Math.min(1, (vol == null ? (SFX_VOL[name] || 0.6) : vol) * (muted ? 0 : 1)));
      a.playbackRate = rate || 1;
      a.preservesPitch = false;
      a.mozPreservesPitch = false;
      a.webkitPreservesPitch = false;
    } catch (e) {}
    safePlay(a);
  }

  const Sound = {
    init: function () {
      buildPools();
      bgmEl = new Audio(BGM_SRC);
      bgmEl.loop = true;
      bgmEl.preload = 'auto';
      bgmEl.volume = 0;
    },
    // must be called inside a user gesture (tap/click)
    unlock: function () {
      if (unlocked) return;
      unlocked = true;
      loadBuffers();
      if (bgmWanted) Sound.bgmStart();
      else if (ac && ac.state === 'suspended') { try { ac.resume(); } catch (e) {} }
    },
    isUnlocked: function () { return unlocked; },
    play: function (name, vol, rate) {
      if (muted) return;
      if (!unlocked) return;
      if (!playBuffer(name, vol, rate)) playPool(name, vol, rate);
    },
    /* weapon-specific gunshots — clearly different timbre per gun */
    playShot: function (kind) {
      if (muted || !unlocked) return;
      if (kind === 'shotgun') {
        // deep double-layered boom: sample pitched way down + low thump + mid crack
        if (!playBuffer('shot', 0.95, 0.58, { type: 'lowpass', freq: 2600, Q: 0.6 })) playPool('shot', 0.95, 0.6);
        noiseLayer(0.72, 0.24, 340, 'lowpass', 0.7);
        noiseLayer(0.30, 0.07, 2400, 'bandpass', 1.2);
      } else if (kind === 'smg') {
        // tight, snappy, higher-pitched tick
        if (!playBuffer('shot', 0.40, 1.62 + Math.random() * 0.08, { type: 'highpass', freq: 380, Q: 0.7 })) playPool('shot', 0.42, 1.55);
        noiseLayer(0.20, 0.035, 2800, 'bandpass', 2.2);
      } else {
        if (!playBuffer('shot', 0.62, 0.97 + Math.random() * 0.07, { type: 'lowpass', freq: 6500 })) playPool('shot', 0.62, 1.0);
      }
    },
    setMuted: function (m) {
      muted = !!m;
      if (bgmEl) bgmEl.muted = muted;
      if (muted) {
        for (const k in pools) pools[k].forEach(function (a) { try { a.pause(); } catch (e) {} });
      }
    },
    isMuted: function () { return muted; },
    // BGM
    bgmStart: function () {
      bgmWanted = true;
      if (!unlocked || !bgmEl) return;
      bgmEl.volume = muted ? 0 : Math.max(bgmCurVol, 0.12);
      safePlay(bgmEl);
    },
    bgmSetDuck: function (duck) {
      bgmVol = duck ? 0.14 : 0.42;
    },
    bgmStop: function () {
      bgmWanted = false;
      if (bgmEl) { try { bgmEl.pause(); } catch (e) {} }
    },
    stats: function () {
      return {
        unlocked: unlocked, webAudio: !!ac, ctxState: ac ? ac.state : null,
        buffers: Object.keys(buffers).length, muted: muted, bgmWanted: bgmWanted,
        bgmPaused: bgmEl ? bgmEl.paused : null, bgmTime: bgmEl ? bgmEl.currentTime : 0,
        noise: !!noiseBuf
      };
    }
  };

  // gentle volume ramp toward target each 100ms
  bgmFadeTimer = setInterval(function () {
    if (!bgmEl) return;
    const target = (bgmWanted && unlocked && !muted) ? bgmVol : 0;
    bgmCurVol += (target - bgmCurVol) * 0.25;
    if (Math.abs(target - bgmCurVol) < 0.01) bgmCurVol = target;
    try { bgmEl.volume = Math.max(0, Math.min(1, bgmCurVol)); } catch (e) {}
    if (bgmWanted && unlocked && bgmEl.paused) safePlay(bgmEl);
  }, 100);

  global.Sound = Sound;
})(window);
