/* BLACKOUT: 격리구역 — sound manager (WebAudio buffers + HTMLAudio fallback + BGM loop) */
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

  function safePlay(el) {
    try {
      const p = el.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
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

  function playBuffer(name, vol, rate) {
    if (!ac || !buffers[name]) return false;
    try {
      if (ac.state === 'suspended') ac.resume();
      const src = ac.createBufferSource();
      src.buffer = buffers[name];
      src.playbackRate.value = rate || 1;
      const g = ac.createGain();
      g.gain.value = (vol == null ? (SFX_VOL[name] || 0.6) : vol);
      src.connect(g);
      g.connect(ac.destination);
      src.start(0);
      return true;
    } catch (e) {
      return false;
    }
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
        bgmPaused: bgmEl ? bgmEl.paused : null, bgmTime: bgmEl ? bgmEl.currentTime : 0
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
