/* IRON FIST — game.js : match/round state machine, combat resolution, projectiles, FX, renderer (Canvas 2D, 60Hz fixed step). */
(function () {
  'use strict';
  const IF = window.IF;
  const ATTACKS = IF.ATTACKS;
  const WORLD_H = 540;
  const FLOOR_Y = 470;
  const ROUND_TIME = 99;
  const WINS_NEEDED = 2;
  const NO_INPUT = IF.emptySnap();
  const FRAME_MS = 1000 / 60;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  class Game {
    constructor(canvas, audio, i18n) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio; this.i18n = i18n;
      this.img = {}; this.sprites = null;
      this.state = 'menu'; // menu | intro | fight | ko | roundEnd | matchEnd
      this.frame = 0; this.t = 0; this.stateTimer = 0;
      this.worldW = 960; this.worldH = WORLD_H; this.floorY = FLOOR_Y;
      this.view = { scale: 1, offX: 0, offY: 0, dpr: 1, w: 0, h: 0 };
      this.hitstop = 0; this.slowmo = 0;
      this.shakeT = 0; this.shakeMag = 0; this.shakeX = 0; this.shakeY = 0; this.shakeDir = 0;
      this.flashAlpha = 0; this.flashColor = '#ffffff';
      this.darkAlpha = 0;
      this.fx = []; this.rings = []; this.projectiles = [];
      this.rain = []; this.embers = [];
      this.cfg = { mode: '1p', difficulty: 'normal', stage: 'alley', p1: 'jin', p2: 'kai' };
      this.fighters = [];
      this.adapter = null;
      this.round = 1; this.roundWins = [0, 0]; this.timerFrames = ROUND_TIME * 60;
      this.koInfo = null; this.timeOver = false; this.matchInfo = null;
      this.hooks = { announce: function () {}, result: function () {}, roundReset: function () {} };
      this.parallaxX = 0;
      this._rainStage = null;
      this.ready = false;
      this.paused = false;      // v1.4 — set while the MOVE LIST overlay is open mid-match
      this.tutorial = null;     // v1.4 — IF.Tutorial controller (assigned by UI)
    }

    setAssets(img, sprites) {
      this.img = img; this.sprites = sprites; this.ready = true;
      this.setupFighters();
      this.layoutPositions();
      this.buildAmbient();
    }

    /* ------------------------------------------------------------ layout */
    resize(W, H) {
      // W,H = visible (visual) viewport in CSS px, supplied by UI.applyViewportMetrics().
      // In forced-landscape mode these are the EFFECTIVE (swapped) dims of the rotated stage, so an
      // explicit W,H is trusted as-is; only the no-arg fallback is clamped to innerWidth/innerHeight.
      const vv = window.visualViewport;
      let w = W, h = H;
      if (!(w > 0 && h > 0)) {
        w = (vv && vv.width > 0) ? vv.width : window.innerWidth;
        h = (vv && vv.height > 0) ? vv.height : window.innerHeight;
        const iw = window.innerWidth || w, ih = window.innerHeight || h;
        w = Math.max(1, Math.min(w, iw)); h = Math.max(1, Math.min(h, ih));
      }
      w = Math.max(1, w); h = Math.max(1, h);
      const isMobile = Math.min(w, h) < 700 || (navigator.maxTouchPoints || 0) > 1;
      const dprCap = isMobile ? 1.5 : 2;
      const useDpr = Math.max(0.5, Math.min(window.devicePixelRatio || 1, dprCap));
      this.canvas.width = Math.max(1, Math.round(w * useDpr));
      this.canvas.height = Math.max(1, Math.round(h * useDpr));
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      const aspect = w / h;
      let worldW, scale, offX = 0, offY = 0;
      if (aspect >= 1.35) {
        // contain: the 540-unit-tall world always fits fully inside the visible box (short iPhone
        // landscape 640×280 / 700×310 included), worldW widens to fill the remaining width.
        worldW = clamp(WORLD_H * aspect, 850, 1400);
        scale = Math.min(w / worldW, h / WORLD_H);
        offX = (w - worldW * scale) / 2;
        offY = (h - WORLD_H * scale) / 2;
      } else {
        worldW = 640;
        scale = w / worldW;
        offX = 0;
        offY = (h - WORLD_H * scale) / 2;
      }
      const prevW = this.worldW;
      this.worldW = worldW;
      this.view = { scale: scale, offX: offX, offY: offY, dpr: useDpr, w: w, h: h, mobile: isMobile };
      if (this.state === 'menu') this.layoutPositions();
      else if (prevW !== worldW) this.layoutPositions(true);
    }

    layoutPositions(keepCenter) {
      const c = this.worldW / 2;
      if (!this.fighters.length) return;
      if (this.state === 'menu') {
        this.fighters[0].x = c - 195; this.fighters[1].x = c + 195;
        this.fighters[0].facing = 1; this.fighters[1].facing = -1;
      } else if (keepCenter) {
        this.fighters[0].x = clamp(this.fighters[0].x, 46, this.worldW - 46);
        this.fighters[1].x = clamp(this.fighters[1].x, 46, this.worldW - 46);
      }
    }

    /* ------------------------------------------------------------ setup */
    setupFighters() {
      this.fighters = [new IF.Fighter(this.cfg.p1, 0, this), new IF.Fighter(this.cfg.p2, 1, this)];
      if (this.cfg.mode === '1p') {
        this.fighters[0].controlType = 'human';
        this.fighters[1].controlType = 'ai';
        this.fighters[1].ai = new IF.AIController(this.fighters[1], this.fighters[0], this.cfg.difficulty);
      } else {
        this.fighters[0].controlType = 'human';
        this.fighters[1].controlType = 'human';
      }
    }

    refreshMenu() {
      this.state = 'menu';
      this.projectiles = []; this.fx = []; this.rings = [];
      this.darkAlpha = 0; this.flashAlpha = 0; this.hitstop = 0; this.slowmo = 0;
      this.setupFighters();
      this.layoutPositions();
      this.buildAmbient();
    }

    applyConfig(cfg) {
      Object.assign(this.cfg, cfg);
      if (this.state === 'menu') this.refreshMenu();
    }

    /** Begin a fresh best-of-3 match. */
    startMatch(cfg) {
      if (cfg) Object.assign(this.cfg, cfg);
      this.setupFighters();
      this.round = 1; this.roundWins = [0, 0]; this.matchInfo = null;
      this.startRound();
    }

    startRound() {
      const c = this.worldW / 2;
      this.fighters[0].resetRound(c - 200, 1);
      this.fighters[1].resetRound(c + 200, -1);
      if (this.fighters[1].ai) this.fighters[1].ai.resetRound();
      this.projectiles = []; this.fx = []; this.rings = [];
      this.timerFrames = ROUND_TIME * 60;
      this.hitstop = 0; this.slowmo = 0; this.koInfo = null; this.timeOver = false;
      this.flashAlpha = 0; this.darkAlpha = 0; this.shakeT = 0; this.shakeMag = 0;
      this.state = 'intro'; this.stateTimer = 0;
      this.roundStartAnnounced = false; this.fightAnnounced = false;
      this.hooks.roundReset();
    }

    /* ------------------------------------------------------------ v1.4 tutorial */
    /** Start the 10-second hands-on tutorial: a dummy opponent (no AI) driven by IF.Tutorial. */
    startTutorial() {
      this.setupFighters();
      this.fighters[1].controlType = 'tutorial'; this.fighters[1].ai = null;
      this.round = 1; this.roundWins = [0, 0]; this.matchInfo = null;
      this.startRound();
      this.timerFrames = ROUND_TIME * 60 * 10; // tutorial timer never runs out (HUD shows ∞)
      this.paused = false;
    }

    /* ------------------------------------------------------------ simulation */
    step() {
      if (this.paused) return; // v1.4 — MOVE LIST overlay opened mid-match freezes the fight
      this.frame++;
      this.t += 1 / 60;
      if (this.state === 'menu') { this.updateFx(); return; }

      this.stateTimer++;
      if (this.hitstop > 0) { this.hitstop--; this.updateFx(); return; }
      if (this.slowmo > 0) {
        this.slowmo--;
        this.updateFx();
        if (this.slowmo % 3 !== 0) return; // slow-motion: simulate only every 3rd frame
      }

      if (this.state === 'intro') this.stepIntro();

      // ---- inputs (frame snapshots) ----
      let snaps = this.adapter ? this.adapter.poll(this.frame) : [IF.emptySnap(), IF.emptySnap()];
      const inputs = [snaps[0], snaps[1]];
      if (this.fighters[1].controlType === 'ai') inputs[1] = this.fighters[1].ai.poll(this.frame, this);
      const tutOn = !!(this.tutorial && this.tutorial.active);
      if (tutOn) inputs[1] = this.tutorial.dummyInput(this.frame);
      const active = this.state === 'fight';

      for (let i = 0; i < 2; i++) {
        const f = this.fighters[i], opp = this.fighters[1 - i];
        f.update(active ? inputs[i] : NO_INPUT, opp, this);
      }
      this.separate();

      if (active) {
        this.resolveMelee();
        this.updateProjectiles();
        if (tutOn) this.tutorial.update();
        else {
          this.timerFrames--;
          if (this.timerFrames <= 0) this.onTimeOver();
        }
      } else if (this.state === 'ko' || this.state === 'roundEnd' || this.state === 'matchEnd') {
        // let stray projectiles fly out during KO
        this.updateProjectiles(true);
      }

      // round flow
      if (this.state === 'intro' && this.stateTimer >= 96) { this.state = 'fight'; this.stateTimer = 0; }
      else if (this.state === 'ko' && this.stateTimer >= 150) this.finishRound();
      else if (this.state === 'roundEnd' && this.stateTimer >= 112) { this.round++; this.startRound(); }

      this.updateFx();
    }

    stepIntro() {
      const tutOn = !!(this.tutorial && this.tutorial.active);
      if (!this.roundStartAnnounced) {
        this.roundStartAnnounced = true;
        if (tutOn) {
          this.hooks.announce(this.i18n.t('tutorial'), 'round', 58);
        } else {
          const t = this.i18n;
          const isFinal = this.round >= 3;
          const text = isFinal ? t.t('finalRound') : (t.t('round') + ' ' + this.round);
          this.hooks.announce(text, 'round', 64);
          this.audio.voice(isFinal ? 'vo-final' : (this.round === 1 ? 'vo-round1' : 'vo-round2'));
        }
      }
      if (!this.fightAnnounced && this.stateTimer >= 66) {
        this.fightAnnounced = true;
        if (tutOn) {
          this.hooks.announce(this.i18n.t('tutGo'), 'fight', 34);
        } else {
          this.hooks.announce(this.i18n.t('fight'), 'fight', 42);
          this.audio.voice('vo-fight');
        }
      }
    }

    separate() {
      const a = this.fighters[0], b = this.fighters[1];
      if (a.state === 'ko' && a.y <= 0) return;
      if (b.state === 'ko' && b.y <= 0) return;
      if (Math.abs(a.y - b.y) > 130) return;
      const minDist = 68;
      const dx = b.x - a.x;
      const dist = Math.abs(dx);
      if (dist < minDist) {
        const push = (minDist - dist) / 2;
        const s = dx >= 0 ? 1 : -1;
        a.x -= push * s; b.x += push * s;
        a.x = clamp(a.x, 46, this.worldW - 46);
        b.x = clamp(b.x, 46, this.worldW - 46);
      }
    }

    resolveMelee() {
      for (let i = 0; i < 2; i++) {
        const att = this.fighters[i], def = this.fighters[1 - i];
        if (def.state === 'ko' || att.state === 'ko') continue;
        const hb = att.activeHitbox();
        if (!hb) continue;
        const meta = att.currentAttackMeta();
        if (!meta) continue;
        const hurt = def.hurtbox();
        const overlap = hb.x0 < hurt.x1 && hb.x1 > hurt.x0 && hb.h0 < hurt.h1 && hb.h1 > hurt.h0;
        if (overlap) {
          if (att.state === 'jump') att.airHitDone = true; else att.hitDone = true;
          const hx = clamp((Math.max(hb.x0, hurt.x0) + Math.min(hb.x1, hurt.x1)) / 2, def.x - 26, def.x + 26);
          const hy = clamp((Math.max(hb.h0, hurt.h0) + Math.min(hb.h1, hurt.h1)) / 2, def.y + 60, def.y + 200);
          this.applyHit(att, def, {
            kind: meta.kind, dmg: meta.dmg,
            d: Object.assign({}, meta.d, { gain: meta.d.gain }), hitX: hx, hitH: hy
          });
        }
      }
    }

    spawnProjectile(owner) {
      const ex = owner.ex, power = owner.atkPower;
      if (owner.char.special) { this.spawnChainBurst(owner, ex, power, owner.char.special); return; }
      const p = {
        owner: owner, x: owner.x + owner.facing * 66, h: 146, vx: owner.facing * (ex ? 13.5 : 10.8),
        r: ex ? 32 : 21, ex: ex, power: power, t: 0, dead: false,
        dmg: ex ? 88 : Math.round(78 * power), chip: ex ? 24 : Math.round(11 * power),
        d: ex ? { hitstun: 26, blockstun: 15, push: 14, hitstop: 9, gain: 0, hitSfx: 'sfx-heavy' }
              : { hitstun: 20, blockstun: 12, push: 9.5, hitstop: 6, gain: 0, hitSfx: 'sfx-heavy' }
      };
      this.projectiles.push(p);
      this.audio.sfx('sfx-special');
      // launch burst
      const col = owner.char.color, col2 = owner.char.color2;
      for (let i = 0; i < (ex ? 18 : 10); i++) {
        const a = rand(0, Math.PI * 2), sp = rand(2, 7);
        this.fx.push({ type: 'streak', x: p.x, h: p.h, vx: Math.cos(a) * sp + owner.facing * 3, vh: Math.sin(a) * sp, life: rand(8, 16), max: 16, size: rand(2, 4), color: i % 2 ? col2 : col, grav: 0.05, add: true });
      }
      this.rings.push({ kind: 'ring', x: p.x, h: p.h, t: 0, dur: 14, r0: 6, r1: ex ? 74 : 44, color: col2, thick: 5 });
      if (this.tutorial && this.tutorial.active && owner.index === 0) this.tutorial.event('special', owner);
    }

    /** v1.4 — LIN WEI special 「연환장 (Chain Palm Burst)」: a rapid chain of palm shockwaves.
     *  3 waves on a normal/25% special, 4 stronger waves on EX (100% gauge). Each wave is its own
     *  projectile (staggered height + launch offset) so a close opponent eats a true multi-hit combo. */
    spawnChainBurst(owner, ex, power, sc) {
      const n = ex ? sc.exHits : sc.hits;
      const baseDmg = ex ? sc.exDmg : Math.round(sc.dmg * power);
      const chip = ex ? sc.exChip : Math.max(1, Math.round(sc.chip * power));
      const col = owner.char.color, col2 = owner.char.color2;
      for (let i = 0; i < n; i++) {
        const off = i - (n - 1) / 2;
        const p = {
          owner: owner, x: owner.x + owner.facing * (58 + i * sc.gap), h: 146 + off * sc.spread,
          vx: owner.facing * (ex ? sc.exSpeed : sc.speed) * (1 + i * 0.02), r: ex ? sc.exR : sc.r,
          ex: ex, power: power, t: 0, dead: false, chain: i, chainN: n, dmg: baseDmg, chip: chip,
          d: ex ? { hitstun: sc.hitstun + 6, blockstun: sc.blockstun + 4, push: sc.exPush, hitstop: sc.hitstop + 2, gain: 0, hitSfx: 'sfx-light' }
                : { hitstun: sc.hitstun, blockstun: sc.blockstun, push: sc.push, hitstop: sc.hitstop, gain: 0, hitSfx: 'sfx-light' }
        };
        this.projectiles.push(p);
        this.rings.push({ kind: 'ring', x: p.x, h: p.h, t: 0, dur: 12, r0: 4, r1: ex ? 52 : 34, color: col2, thick: 4 });
        for (let k = 0; k < 5; k++) {
          const a = rand(0, Math.PI * 2), sp = rand(1.5, 5);
          this.fx.push({ type: 'streak', x: p.x, h: p.h, vx: Math.cos(a) * sp + owner.facing * 2.5, vh: Math.sin(a) * sp, life: rand(7, 13), max: 13, size: rand(1.8, 3.4), color: k % 2 ? col2 : col, grav: 0.04, add: true });
        }
      }
      this.audio.sfx('sfx-special');
      if (this.tutorial && this.tutorial.active && owner.index === 0) this.tutorial.event('special', owner);
    }

    updateProjectiles(ghostMode) {
      for (const p of this.projectiles) {
        if (p.dead) continue;
        p.t++; p.x += p.vx;
        if (p.x < -80 || p.x > this.worldW + 80 || p.t > 320) { p.dead = true; continue; }
        if (p.t % 2 === 0) {
          const col = p.owner.char.color, col2 = p.owner.char.color2;
          this.fx.push({ type: 'dot', x: p.x - p.vx * 0.6 + rand(-p.r * 0.4, p.r * 0.4), h: p.h + rand(-p.r * 0.5, p.r * 0.5), vx: -p.vx * 0.08 + rand(-0.6, 0.6), vh: rand(-0.4, 1.0), life: rand(8, 16), max: 16, size: rand(2.2, 5), color: Math.random() < 0.5 ? col : col2, grav: -0.02, add: true });
        }
        if (ghostMode) continue;
        const def = this.fighters[1 - p.owner.index];
        if (def.state === 'ko') continue;
        const hurt = def.hurtbox();
        const rr = p.r * 0.72;
        if (p.x + rr > hurt.x0 && p.x - rr < hurt.x1 && p.h + rr > hurt.h0 && p.h - rr < hurt.h1) {
          p.dead = true;
          this.applyHit(p.owner, def, { kind: 'special', proj: true, ex: p.ex, dmg: p.dmg, chip: p.chip, d: p.d, hitX: p.x - Math.sign(p.vx) * 12, hitH: p.h });
        }
      }
      if (!ghostMode) {
        for (let i = 0; i < this.projectiles.length; i++) {
          const a = this.projectiles[i]; if (a.dead) continue;
          for (let j = i + 1; j < this.projectiles.length; j++) {
            const b = this.projectiles[j]; if (b.dead || b.owner === a.owner) continue;
            if (Math.abs(a.x - b.x) < a.r * 0.8 + b.r * 0.8 && Math.abs(a.h - b.h) < a.r + b.r) {
              const bx = (a.x + b.x) / 2, bh = (a.h + b.h) / 2;
              if (a.ex && !b.ex) { b.dead = true; }
              else if (b.ex && !a.ex) { a.dead = true; }
              else { a.dead = true; b.dead = true; }
              this.rings.push({ kind: 'ring', x: bx, h: bh, t: 0, dur: 14, r0: 8, r1: 64, color: '#ffffff', thick: 5 });
              for (let k = 0; k < 8; k++) { const an = rand(0, 6.28), sp = rand(2, 6); this.fx.push({ type: 'streak', x: bx, h: bh, vx: Math.cos(an) * sp, vh: Math.sin(an) * sp, life: 12, max: 12, size: 2.5, color: '#ffe9a8', grav: 0.1, add: true }); }
              this.audio.sfx('sfx-guard');
              break;
            }
          }
        }
      }
      this.projectiles = this.projectiles.filter(p => !p.dead);
    }

    applyHit(att, def, spec) {
      const dir = (def.x >= att.x) ? 1 : -1;
      const px = spec.hitX != null ? spec.hitX : def.x - dir * 18;
      const ph = spec.hitH != null ? spec.hitH : def.y + 140;
      const blocking = def.isBlocking() || def.state === 'blockstun';
      att.connected = true;
      const tutOn = !!(this.tutorial && this.tutorial.active);
      if (blocking) {
        if (spec.chip) def.hp = Math.max(0, def.hp - Math.round(spec.chip));
        def.state = 'blockstun'; def.blockstun = spec.d.blockstun; def.vx = dir * spec.d.push * 0.55; def.guarding = true; def.stateFrame = 0;
        att.super = Math.min(100, att.super + (spec.d.gain || 0) * 0.5); def.super = Math.min(100, def.super + 2);
        this.hitstop = Math.max(this.hitstop, Math.ceil(spec.d.hitstop * 0.55));
        this.spawnBlockSpark(px, ph, dir);
        this.addShake(spec.d.hitstop * 0.5, dir);
        this.audio.sfx('sfx-guard');
        if (tutOn) { if (def.hp < 1) def.hp = 1; this.tutorial.event('block', def, att, spec); }
        if (def.hp <= 0) this.onKO(def, att);
        return;
      }
      // clean hit
      let combo = 1;
      if (def.state === 'hitstun' && att.comboTimer > 0) combo = att.comboCount + 1; else combo = 1;
      att.comboCount = combo; att.comboTimer = 50;
      const scale = Math.max(0.42, 1 - 0.085 * (combo - 1));
      const dmg = Math.max(1, Math.round(spec.dmg * scale));
      def.hp = Math.max(0, def.hp - dmg);
      def.state = 'hitstun'; def.stun = spec.d.hitstun; def.vx = dir * spec.d.push; def.guarding = false;
      def.atk = null; def.hitDone = false; def.airAttackUsed = false; def.flash = 4; def.stateFrame = 0;
      def.buffered = null; def.bufferFrames = 0;
      att.super = Math.min(100, att.super + (spec.d.gain || 0)); def.super = Math.min(100, def.super + 6);
      this.hitstop = Math.max(this.hitstop, spec.d.hitstop);
      this.spawnHitSpark(px, ph, dir, spec);
      this.addShake(spec.d.hitstop * (spec.ex ? 1.5 : 1), dir);
      this.audio.sfx(spec.d.hitSfx || (spec.kind === 'heavy' ? 'sfx-heavy' : 'sfx-light'));
      att.damageDealt += dmg;
      if (att.comboCount >= 2 && this.hooks.onCombo) this.hooks.onCombo(att.index, att.comboCount);
      if (tutOn) {
        // tutorial: nobody can be KO'd; the step controller watches clean hits/blocked hits
        if (def.hp < 1) def.hp = 1;
        this.tutorial.event('hit', def, att, spec);
        return;
      }
      if (def.hp <= 0) this.onKO(def, att);
    }

    onKO(def, att) {
      if (this.state !== 'fight') return;
      this.state = 'ko'; this.stateTimer = 0;
      this.koInfo = { loser: def.index, winner: att.index };
      def.state = 'ko'; def.koTime = 0; def.stateFrame = 0;
      def.vx = (def.x >= att.x ? 1 : -1) * 10.5; def.vy = 8.2; def.y = Math.max(def.y, 0.01);
      def.flash = 6; def.atk = null; def.guarding = false; def.buffered = null; def.bufferFrames = 0;
      att.comboTimer = 0;
      this.slowmo = 48; this.hitstop = 12;
      this.addShake(18, 1);
      this.flashAlpha = 0.9; this.flashColor = '#ffffff';
      this.darkAlpha = 0.42;
      this.audio.voice('vo-ko'); this.audio.sfx('sfx-ko');
      this.hooks.announce(this.i18n.t('ko'), 'ko', 120);
    }

    onTimeOver() {
      if (this.state !== 'fight') return;
      const a = this.fighters[0], b = this.fighters[1];
      let w = -1;
      if (a.hp > b.hp) w = 0; else if (b.hp > a.hp) w = 1;
      this.state = 'ko'; this.stateTimer = 0; this.timeOver = true;
      this.koInfo = w >= 0 ? { loser: 1 - w, winner: w } : { loser: -1, winner: -1 };
      this.slowmo = 20;
      this.hooks.announce(this.i18n.t('timeOver'), 'ko', 104);
      this.audio.voice('vo-ko');
    }

    finishRound() {
      const info = this.koInfo || { loser: -1, winner: -1 };
      const t = this.i18n;
      if (info.loser >= 0) {
        const w = info.winner;
        this.roundWins[w]++;
        const perfect = this.fighters[w].hp >= this.fighters[w].maxHp;
        if (this.roundWins[w] >= WINS_NEEDED) {
          this.state = 'matchEnd'; this.stateTimer = 0;
          this.matchInfo = { winner: w, perfect: perfect, score: this.roundWins.slice() };
          this.fighters[w].state = 'win';
          const text = this.cfg.mode === '1p' ? (w === 0 ? t.t('youWin') : t.t('youLose')) : (w === 0 ? t.t('p1Win') : t.t('p2Win'));
          this.hooks.announce(text + (perfect ? '  ' + t.t('perfect') : ''), 'win', 170);
          this.audio.voice(this.cfg.mode === '1p' ? (w === 0 ? 'vo-youwin' : 'vo-youlose') : 'vo-youwin');
          this.hooks.result(this.matchInfo);
          return;
        }
        this.state = 'roundEnd'; this.stateTimer = 0;
        const text = this.cfg.mode === '1p' ? (w === 0 ? t.t('youWin') : t.t('youLose')) : (w === 0 ? t.t('p1Win') : t.t('p2Win'));
        this.hooks.announce(text, 'win', 104);
        this.fighters[w].state = 'win';
      } else {
        // draw on time over → replay the round
        this.state = 'roundEnd'; this.stateTimer = 0;
        this.hooks.announce(t.t('draw'), 'win', 100);
      }
    }

    startSuperFlash(fighter) {
      this.darkAlpha = 0.86;
      this.flashAlpha = 0.4; this.flashColor = fighter.char.color2;
      this.slowmo = 26; this.hitstop = 6;
      this.addShake(11, 1);
      this.audio.duck(0.55, 0.5);
      // expanding aura ring
      const sx = fighter.x + fighter.facing * 40, sh = 136;
      this.rings.push({ kind: 'ring', x: sx, h: sh, t: 0, dur: 22, r0: 10, r1: 120, color: fighter.char.color2, thick: 8 });
      for (let i = 0; i < 26; i++) {
        const a = rand(0, 6.28), sp = rand(4, 13);
        this.fx.push({ type: 'streak', x: sx, h: sh, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp, life: rand(10, 22), max: 22, size: rand(2.5, 5), color: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? fighter.char.color : fighter.char.color2), grav: 0.02, add: true });
      }
    }

    /* ------------------------------------------------------------ FX */
    addShake(mag, dir) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeT = Math.max(this.shakeT, Math.ceil(6 + mag * 0.5));
      this.shakeDir = dir || 0;
    }

    spawnHitSpark(x, h, dir, spec) {
      const heavy = spec.kind === 'heavy' || spec.kind === 'air' || spec.ex;
      const col = spec.proj ? (spec.ex ? '#ffffff' : '#ffd66b') : '#ffe36b';
      const col2 = '#ffffff';
      const baseR = heavy ? 66 : 42;
      this.rings.push({ kind: 'star', x: x, h: h, t: 0, dur: heavy ? 15 : 11, r0: heavy ? 14 : 8, r1: baseR, color: col, thick: 4, rot: rand(0, 3.14) });
      this.rings.push({ kind: 'ring', x: x, h: h, t: 0, dur: heavy ? 16 : 12, r0: 5, r1: baseR * 1.25, color: col2, thick: heavy ? 5 : 3.5 });
      const n = heavy ? 16 : 9;
      for (let i = 0; i < n; i++) {
        const a = rand(-0.9, 0.9) + (dir >= 0 ? 0 : Math.PI);
        const sp = rand(4, heavy ? 17 : 11);
        this.fx.push({ type: 'streak', x: x, h: h, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp + rand(-1, 3), life: rand(8, heavy ? 20 : 13), max: 20, size: rand(2, heavy ? 5 : 3.5), color: i % 3 === 0 ? col2 : col, grav: 0.42, add: true });
      }
      if (heavy) for (let i = 0; i < 6; i++) this.fx.push({ type: 'dot', x: x + rand(-14, 14), h: h + rand(-12, 12), vx: rand(-2, 2), vh: rand(1, 5), life: rand(14, 26), max: 26, size: rand(2, 4), color: col, grav: 0.12, add: true });
    }

    spawnBlockSpark(x, h, dir) {
      this.rings.push({ kind: 'ring', x: x, h: h, t: 0, dur: 11, r0: 6, r1: 34, color: '#9fe8ff', thick: 4 });
      this.rings.push({ kind: 'ring', x: x, h: h, t: 0, dur: 9, r0: 2, r1: 22, color: '#ffffff', thick: 2.5 });
      for (let i = 0; i < 7; i++) {
        const a = rand(-1.0, 1.0) + (dir >= 0 ? Math.PI : 0);
        const sp = rand(3, 9);
        this.fx.push({ type: 'streak', x: x, h: h, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp + rand(-0.5, 2), life: rand(6, 12), max: 12, size: rand(1.6, 3), color: i % 2 ? '#bfeeff' : '#ffffff', grav: 0.2, add: true });
      }
    }

    addDust(x, n, kind) {
      const count = n || 5;
      for (let i = 0; i < count; i++) {
        this.fx.push({
          type: 'dot', x: x + rand(-22, 22), h: rand(2, 8), vx: rand(-1.8, 1.8) + (kind === 'dash' ? 0 : 0), vh: rand(0.6, 2.2),
          life: rand(14, 28), max: 28, size: rand(3, 7), color: '#b9ad9a', grav: 0.02, add: false, alpha: 0.5
        });
      }
    }

    updateFx() {
      // shake
      if (this.shakeT > 0) {
        this.shakeT--;
        const amp = this.shakeMag * (this.shakeT / 14);
        this.shakeX = rand(-1, 1) * amp;
        this.shakeY = rand(-1, 1) * amp * 0.6;
        if (this.shakeT === 0) { this.shakeMag = 0; this.shakeX = 0; this.shakeY = 0; }
      }
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - 0.075);
      if (this.darkAlpha > 0) this.darkAlpha = Math.max(0, this.darkAlpha - 0.028);

      // particles
      for (const p of this.fx) {
        p.x += p.vx; p.h += p.vh; p.vh -= p.grav || 0; p.life--;
      }
      if (this.fx.length) this.fx = this.fx.filter(p => p.life > 0);
      for (const r of this.rings) r.t++;
      if (this.rings.length) this.rings = this.rings.filter(r => r.t < r.dur);

      // ambient
      if (this.cfg.stage === 'alley') {
        for (const d of this.rain) {
          d.y += d.sp; d.x += d.sp * 0.22;
          if (d.y > 560) { d.y = rand(-40, -5); d.x = rand(-40, this.worldW + 20); }
          if (d.x > this.worldW + 20) d.x -= this.worldW + 40;
        }
      } else {
        for (const e of this.embers) {
          e.ph += e.pf; e.x += e.vx + Math.sin(e.ph) * 0.5; e.y += e.vy;
          if (e.y < -20 || e.x < -30) { e.x = rand(0, this.worldW); e.y = rand(420, 560); }
        }
      }
      // aura wisps when gauge is MAX
      if (this.state !== 'menu' && this.frame % 4 === 0) {
        for (const f of this.fighters) {
          if (f.super >= 100 && f.state !== 'ko') {
            this.fx.push({ type: 'dot', x: f.x + rand(-46, 46), h: rand(6, 200), vx: rand(-0.5, 0.5), vh: rand(1.4, 3.2), life: rand(16, 30), max: 30, size: rand(2, 4.5), color: Math.random() < 0.5 ? f.char.color : f.char.color2, grav: -0.03, add: true });
          }
        }
      }
      // parallax target
      if (this.fighters.length === 2) {
        const mid = (this.fighters[0].x + this.fighters[1].x) / 2;
        this.parallaxX = lerp(this.parallaxX, (mid - this.worldW / 2) * 0.035, 0.05);
      }
    }

    buildAmbient() {
      this.rain = []; this.embers = [];
      const W = this.worldW || 960;
      if (this.cfg.stage === 'alley') {
        for (let i = 0; i < 120; i++) this.rain.push({ x: rand(-40, W + 20), y: rand(0, 540), len: rand(12, 26), sp: rand(15, 23), a: rand(0.10, 0.30) });
      } else {
        for (let i = 0; i < 46; i++) this.embers.push({ x: rand(0, W), y: rand(0, 540), vx: rand(-0.7, -0.15), vy: rand(-1.1, -0.35), ph: rand(0, 6.28), pf: rand(0.02, 0.06), size: rand(1.2, 3.2), a: rand(0.25, 0.7), hue: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a' });
      }
    }

    /* ------------------------------------------------------------ rendering */
    render() {
      const ctx = this.ctx; const v = this.view;
      ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
      ctx.fillStyle = '#05060c';
      ctx.fillRect(0, 0, v.w, v.h);
      ctx.save();
      ctx.translate(v.offX + this.shakeX * v.scale, v.offY + this.shakeY * v.scale);
      ctx.scale(v.scale, v.scale);
      ctx.beginPath(); ctx.rect(0, 0, this.worldW, WORLD_H); ctx.clip();
      this.drawStage(ctx);
      this.drawFighters(ctx);
      this.drawProjectiles(ctx);
      this.drawFx(ctx);
      this.drawFront(ctx);
      ctx.restore();
      // screen-space flash / dark overlays (also over letterbox bars)
      if (this.darkAlpha > 0.005) { ctx.fillStyle = 'rgba(2,3,10,' + this.darkAlpha.toFixed(3) + ')'; ctx.fillRect(0, 0, v.w, v.h); }
      if (this.flashAlpha > 0.005) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, this.flashAlpha);
        ctx.fillStyle = this.flashColor; ctx.fillRect(0, 0, v.w, v.h); ctx.restore();
      }
      // decorative letterbox glow for portrait / ultrawide
      if (v.offY > 2 || v.offX > 2) {
        ctx.save();
        const g1 = ctx.createLinearGradient(0, v.offY - 40, 0, v.offY + 2);
        g1.addColorStop(0, 'rgba(0,0,0,0)'); g1.addColorStop(1, 'rgba(0,0,0,0.6)');
        ctx.fillStyle = g1; ctx.fillRect(0, v.offY - 40, v.w, 42);
        const g2 = ctx.createLinearGradient(0, v.offY + 540 * v.scale - 2, 0, v.offY + 540 * v.scale + 40);
        g2.addColorStop(0, 'rgba(0,0,0,0.6)'); g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g2; ctx.fillRect(0, v.offY + 540 * v.scale - 2, v.w, 42);
        ctx.restore();
      }
    }

    drawStage(ctx) {
      const key = 'stage-' + this.cfg.stage;
      const img = this.img[key];
      const W = this.worldW;
      if (img) {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const sc = Math.max(W / iw, (WORLD_H + 10) / ih);
        const dw = iw * sc, dh = ih * sc;
        const dx = (W - dw) / 2 - this.parallaxX;
        const dy = WORLD_H - dh; // bottom anchored so the street/deck stays at the bottom
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = '#10131c'; ctx.fillRect(0, 0, W, WORLD_H);
      }
      // depth gradient toward the floor
      const grd = ctx.createLinearGradient(0, 240, 0, WORLD_H);
      if (this.cfg.stage === 'alley') {
        grd.addColorStop(0, 'rgba(4,8,20,0)'); grd.addColorStop(0.55, 'rgba(4,8,20,0.20)'); grd.addColorStop(1, 'rgba(2,4,12,0.62)');
      } else {
        grd.addColorStop(0, 'rgba(30,8,4,0)'); grd.addColorStop(0.55, 'rgba(30,8,4,0.14)'); grd.addColorStop(1, 'rgba(12,4,2,0.55)');
      }
      ctx.fillStyle = grd; ctx.fillRect(0, 240, W, WORLD_H - 240);
      // floor contact line glow
      const fl = ctx.createLinearGradient(0, FLOOR_Y - 14, 0, FLOOR_Y + 26);
      fl.addColorStop(0, 'rgba(255,255,255,0)');
      fl.addColorStop(0.45, this.cfg.stage === 'alley' ? 'rgba(120,200,255,0.10)' : 'rgba(255,180,90,0.14)');
      fl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fl; ctx.fillRect(0, FLOOR_Y - 14, W, 40);
    }

    drawFighters(ctx) {
      const list = this.fighters.slice().sort((a, b) => {
        const pa = (a.state === 'attack' || (a.state === 'jump' && a.airAttackUsed)) ? 1 : 0;
        const pb = (b.state === 'attack' || (b.state === 'jump' && b.airAttackUsed)) ? 1 : 0;
        if (pa !== pb) return pa - pb;
        return a.y - b.y;
      });
      for (const f of list) {
        // gauge MAX aura glow behind the fighter
        if (f.super >= 100 && f.state !== 'ko') {
          const feetY = this.floorY - f.y;
          const pulse = 0.75 + 0.25 * Math.sin(this.t * 7 + f.index * 2);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(f.x, feetY - 110, 10, f.x, feetY - 110, 150 * pulse);
          g.addColorStop(0, this.hexA(f.char.color, 0.42)); g.addColorStop(0.55, this.hexA(f.char.color, 0.18)); g.addColorStop(1, this.hexA(f.char.color, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, feetY - 108, 105 * pulse, 140 * pulse, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        f.draw(ctx, this);
      }
    }

    hexA(hex, a) {
      const h = hex.replace('#', '');
      const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    drawProjectiles(ctx) {
      for (const p of this.projectiles) {
        const sx = p.x, sy = this.floorY - p.h, r = p.r;
        const c1 = p.owner.char.color, c2 = p.owner.char.color2;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        // trailing tail
        const tailLen = r * (p.ex ? 5.2 : 4.0);
        const tg = ctx.createLinearGradient(sx, sy, sx - Math.sign(p.vx) * tailLen, sy);
        tg.addColorStop(0, this.hexA(c2, 0.85)); tg.addColorStop(0.4, this.hexA(c1, 0.5)); tg.addColorStop(1, this.hexA(c1, 0));
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r * 0.78);
        ctx.lineTo(sx - Math.sign(p.vx) * tailLen, sy);
        ctx.lineTo(sx, sy + r * 0.78);
        ctx.closePath(); ctx.fill();
        // outer glow
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.5);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.22, this.hexA(c2, 0.95));
        g.addColorStop(0.5, this.hexA(c1, 0.72));
        g.addColorStop(1, this.hexA(c1, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, r * 2.5, 0, Math.PI * 2); ctx.fill();
        // inner core
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, r * 0.52, 0, Math.PI * 2); ctx.fill();
        // v1.4 — 연환장 (Chain Palm Burst) waves: crisp spinning palm ring + flat elliptical shock ring
        if (p.chain != null) {
          ctx.strokeStyle = c2; ctx.lineWidth = p.ex ? 3.6 : 2.6; ctx.globalAlpha = 0.92;
          ctx.beginPath(); ctx.arc(sx, sy, r * 0.94, 0, Math.PI * 2); ctx.stroke();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = p.ex ? 2.2 : 1.6; ctx.globalAlpha = 0.78;
          ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.32, r * 0.56, 0, 0, Math.PI * 2); ctx.stroke();
        }
        // swirling arcs / lightning
        ctx.strokeStyle = c2; ctx.lineWidth = p.ex ? 4.5 : 3; ctx.lineCap = 'round';
        for (let i = 0; i < (p.ex ? 5 : 3); i++) {
          const a0 = this.t * (6 + i * 1.7) + i * 2.1;
          const rr = r * (0.82 + 0.2 * i);
          ctx.globalAlpha = 0.85 - i * 0.12;
          ctx.beginPath(); ctx.arc(sx, sy, rr, a0, a0 + 1.5 + (p.ex ? 0.9 : 0.4)); ctx.stroke();
        }
        if (p.ex) {
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2; ctx.globalAlpha = 0.8;
          for (let i = 0; i < 3; i++) {
            const a = this.t * 13 + i * 2.2; const r1 = r * 1.15; const r2 = r * 1.7;
            ctx.beginPath(); ctx.moveTo(sx + Math.cos(a) * r1, sy + Math.sin(a) * r1);
            ctx.lineTo(sx + Math.cos(a + 0.5) * ((r1 + r2) / 2), sy + Math.sin(a + 0.5) * ((r1 + r2) / 2));
            ctx.lineTo(sx + Math.cos(a + 0.25) * r2, sy + Math.sin(a + 0.25) * r2); ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    drawFx(ctx) {
      // rings & stars
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const r of this.rings) {
        const p = r.t / r.dur;
        const e = 1 - Math.pow(1 - p, 3);
        const rad = r.r0 + (r.r1 - r.r0) * e;
        const a = Math.max(0, 1 - p);
        const sy = this.floorY - r.h;
        if (r.kind === 'ring') {
          ctx.globalAlpha = a * 0.9;
          ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(1, r.thick * (1 - p * 0.7));
          ctx.beginPath(); ctx.arc(r.x, sy, rad, 0, Math.PI * 2); ctx.stroke();
        } else if (r.kind === 'star') {
          ctx.globalAlpha = a;
          const spikes = 9, rot = (r.rot || 0) + p * 0.6;
          ctx.beginPath();
          for (let i = 0; i < spikes * 2; i++) {
            const ang = rot + (i * Math.PI) / spikes;
            const rr = (i % 2 === 0) ? rad : rad * 0.4;
            const px = r.x + Math.cos(ang) * rr, py = sy + Math.sin(ang) * rr;
            if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = r.color; ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
        }
      }
      // particles
      for (const p of this.fx) {
        const k = Math.max(0, p.life / p.max);
        const sy = this.floorY - p.h;
        ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
        ctx.globalAlpha = k * (p.alpha != null ? p.alpha : 1);
        if (p.type === 'streak') {
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size * (0.5 + k * 0.5); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, sy); ctx.lineTo(p.x - p.vx * 1.6, sy + p.vh * 1.6); ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, sy, p.size * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    drawFront(ctx) {
      const W = this.worldW;
      if (this.cfg.stage === 'alley') {
        // rain streaks
        ctx.save();
        ctx.strokeStyle = 'rgba(175,205,255,1)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
        for (const d of this.rain) {
          ctx.globalAlpha = d.a;
          ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * 0.22, d.y + d.len); ctx.stroke();
        }
        ctx.restore();
        // wet neon ground reflection glow (subtle animated)
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const pulse = 0.05 + 0.02 * Math.sin(this.t * 1.3);
        const g = ctx.createLinearGradient(0, FLOOR_Y - 10, 0, 540);
        g.addColorStop(0, 'rgba(255,80,170,0)'); g.addColorStop(0.5, 'rgba(255,90,170,' + pulse + ')'); g.addColorStop(1, 'rgba(90,160,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, FLOOR_Y - 10, W, 80);
        ctx.restore();
      } else {
        // embers
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        for (const e of this.embers) {
          const fl = 0.55 + 0.45 * Math.sin(e.ph * 3.1);
          ctx.globalAlpha = e.a * fl;
          const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.size * 4);
          g.addColorStop(0, e.hue); g.addColorStop(1, 'rgba(255,120,40,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, e.size * 4, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
      // vignette + subtle top darkening under HUD
      const vg = ctx.createRadialGradient(W / 2, 250, 180, W / 2, 270, Math.max(W, 760) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.46)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, WORLD_H);
      const tg = ctx.createLinearGradient(0, 0, 0, 92);
      tg.addColorStop(0, 'rgba(0,0,0,0.55)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 92);
    }
  }

  window.IF = window.IF || {};
  window.IF.Game = Game;
  window.IF.WORLD_H = WORLD_H;
  window.IF.FLOOR_Y = FLOOR_Y;
})();
