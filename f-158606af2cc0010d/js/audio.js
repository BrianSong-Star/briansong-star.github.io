/* IRON FIST — WebAudio engine: BGM loop, pooled SFX, announcer voice, mute, iOS unlock */
(function () {
  'use strict';
  class GameAudio {
    constructor() {
      this.ctx = null;
      this.buffers = {};
      this.master = null;
      this.bgmBus = null;
      this.sfxBus = null;
      this.bgmNode = null;
      this.bgmGain = null;
      this.muted = false;
      this.unlocked = false;
      this.wantBgm = false;
      this.supported = true;
      try { this.muted = localStorage.getItem('ironfist_muted') === '1'; } catch (e) {}
    }
    ensure() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.supported = false; return; }
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.9;
        this.master.connect(this.ctx.destination);
        this.bgmBus = this.ctx.createGain(); this.bgmBus.gain.value = 0.40; this.bgmBus.connect(this.master);
        this.sfxBus = this.ctx.createGain(); this.sfxBus.gain.value = 1.0; this.sfxBus.connect(this.master);
      } catch (e) { this.supported = false; this.ctx = null; }
    }
    async decode(name, arrayBuffer) {
      this.ensure();
      if (!this.ctx) return;
      const buf = await new Promise((resolve, reject) => {
        try { this.ctx.decodeAudioData(arrayBuffer, resolve, reject); } catch (e) { reject(e); }
      });
      this.buffers[name] = buf;
    }
    /** Call from the first real user gesture (pointerdown / keydown / touchend) — required on iOS Safari. */
    unlock() {
      this.ensure();
      if (this.ctx && this.ctx.state !== 'running') { try { this.ctx.resume().catch(() => {}); } catch (e) {} }
      this.unlocked = true;
      if (this.wantBgm && !this.bgmNode) this._startBgm();
    }
    play(name, opts) {
      if (!this.unlocked || !this.ctx || !this.buffers[name]) return;
      const o = opts || {};
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers[name];
        src.playbackRate.value = o.rate || 1;
        if (o.rateVar) src.playbackRate.value *= 1 + (Math.random() * 2 - 1) * o.rateVar;
        const g = this.ctx.createGain();
        g.gain.value = o.vol == null ? 1 : o.vol;
        src.connect(g); g.connect(this.sfxBus);
        src.start(0);
      } catch (e) {}
    }
    voice(name) { this.play(name, { vol: 0.95, rate: 0.94 }); }
    sfx(name) { this.play(name, { vol: 0.9, rateVar: 0.06 }); }
    startBgm() {
      this.wantBgm = true;
      if (this.unlocked) this._startBgm();
    }
    _startBgm() {
      if (this.bgmNode || !this.ctx || !this.buffers['bgm-fight']) return;
      try {
        const src = this.ctx.createBufferSource();
        src.buffer = this.buffers['bgm-fight'];
        src.loop = true;
        const g = this.ctx.createGain();
        g.gain.value = 0.0001;
        src.connect(g); g.connect(this.bgmBus);
        src.start(0);
        g.gain.exponentialRampToValueAtTime(1.0, this.ctx.currentTime + 0.5);
        this.bgmNode = src; this.bgmGain = g;
      } catch (e) {}
    }
    stopBgm() {
      this.wantBgm = false;
      if (this.bgmNode) {
        try { this.bgmNode.stop(); } catch (e) {}
        this.bgmNode = null; this.bgmGain = null;
      }
    }
    setMuted(m) {
      this.muted = !!m;
      try { localStorage.setItem('ironfist_muted', this.muted ? '1' : '0'); } catch (e) {}
      if (this.ctx && this.master) {
        try { this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02); } catch (e) { this.master.gain.value = this.muted ? 0 : 0.9; }
      }
    }
    toggleMute() { this.setMuted(!this.muted); return this.muted; }
    /** brief loudness dip during big hitstop / super freeze */
    duck(amount, seconds) {
      if (!this.ctx || !this.bgmBus) return;
      try {
        const t = this.ctx.currentTime;
        this.bgmBus.gain.cancelScheduledValues(t);
        this.bgmBus.gain.setTargetAtTime(0.40 * (1 - amount), t, 0.02);
        this.bgmBus.gain.setTargetAtTime(0.40, t + seconds, 0.08);
      } catch (e) {}
    }
  }
  window.IF = window.IF || {};
  window.IF.GameAudio = GameAudio;
})();
