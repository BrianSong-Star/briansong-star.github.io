/* WORLD MARTIAL ARTS : LEGACY — game.js
 * Match/round state machine, 60Hz deterministic combat resolution, grab/throw sync, projectiles, FX,
 * Canvas 2D renderer. Simulation and visuals are separated: hit results are computed here, FX only read them.
 */
(function () {
  'use strict';
  const WM = window.WM;
  const ATTACKS = WM.ATTACKS;
  const WORLD_H = 540;
  const FLOOR_Y = 470;
  const ROUND_TIME = 99;
  const WINS_NEEDED = 2;
  const NO_INPUT = WM.emptySnap();

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  class Game {
    constructor(canvas, audio, i18n) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.audio = audio; this.i18n = i18n;
      this.img = {}; this.sprites = null; this.combatants = {};
      this.state = 'menu'; // menu | intro | fight | ko | roundEnd | matchEnd
      this.frame = 0; this.t = 0; this.stateTimer = 0;
      this.worldW = 960; this.worldH = WORLD_H; this.floorY = FLOOR_Y;
      this.view = { scale: 1, offX: 0, offY: 0, dpr: 1, w: 0, h: 0 };
      this.hitstop = 0; this.slowmo = 0;
      this.shakeT = 0; this.shakeMag = 0; this.shakeX = 0; this.shakeY = 0;
      this.flashAlpha = 0; this.flashColor = '#ffffff';
      this.darkAlpha = 0;
      this.fx = []; this.rings = []; this.projectiles = [];
      this.rain = []; this.embers = [];
      this.cfg = { mode: 'free', sub: '1p', difficulty: 'normal', aiArchetype: 'pressure', stage: 'seoul-rooftop', p1: 'doyun', p2: 'ren', bodyWear: false, dummyGuard: false };
      this.fighters = [];
      this.adapter = null;
      this.round = 1; this.roundWins = [0, 0]; this.timerFrames = ROUND_TIME * 60;
      this.koInfo = null; this.timeOver = false; this.matchInfo = null;
      this.lastFrameData = null;
      this.hooks = { announce: function () {}, result: function () {}, roundReset: function () {}, onCombo: function () {}, onFrameData: function () {} };
      this.parallaxX = 0;
      this.ready = false;
      // v1.4 online P2P: net = active NetSession (host: authoritative sim, client: snapshot renderer)
      this.net = null; this.netEmit = null;
    }

    setAssets(img, sprites) {
      this.img = img; this.sprites = sprites; this.ready = true;
      this.buildAmbient();
    }
    setCombatants(map) { this.combatants = map; }
    getCombatant(key) { return this.combatants[key] || this.combatants.doyun; }

    /* ------------------------------------------------------------ layout */
    resize(W, H) {
      const vv = window.visualViewport;
      let w = W, h = H;
      if (!(w > 0 && h > 0)) {
        w = (vv && vv.width > 0) ? vv.width : window.innerWidth;
        h = (vv && vv.height > 0) ? vv.height : window.innerHeight;
      }
      const iw = window.innerWidth || w, ih = window.innerHeight || h;
      w = Math.max(1, Math.min(w, iw)); h = Math.max(1, Math.min(h, ih));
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
      this.fighters = [new WM.Fighter(this.getCombatant(this.cfg.p1), 0, this), new WM.Fighter(this.getCombatant(this.cfg.p2), 1, this)];
      const f0 = this.fighters[0], f1 = this.fighters[1];
      f0.controlType = 'human';
      if ((this.cfg.mode === 'free' && this.cfg.sub === '2p') || this.cfg.mode === 'online') {
        f1.controlType = 'human';
      } else if (this.cfg.mode === 'training') {
        f1.controlType = 'ai'; f1.ai = new WM.DummyController(f1);
      } else {
        f1.controlType = 'ai'; f1.ai = new WM.AIController(f1, f0, this.cfg.difficulty, this.cfg.aiArchetype);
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

    applyMenuConfig(cfg) {
      const prevP1 = this.cfg.p1, prevP2 = this.cfg.p2;
      Object.assign(this.cfg, cfg);
      if (this.state === 'menu' && (this.cfg.p1 !== prevP1 || this.cfg.p2 !== prevP2 || this.cfg.mode !== 'menu' )) this.refreshMenu();
    }

    /** Begin a fresh best-of-3 match. */
    startMatch(cfg) {
      if (cfg) Object.assign(this.cfg, cfg);
      this.setupFighters();
      this.round = 1; this.roundWins = [0, 0]; this.matchInfo = null; this.lastFrameData = null;
      this.startRound();
    }

    startRound() {
      const c = this.worldW / 2;
      const wear = !!this.cfg.bodyWear;
      this.fighters[0].resetRound(c - 200, 1, wear);
      this.fighters[1].resetRound(c + 200, -1, wear);
      if (wear) {
        // carry body damage across rounds (Article 13 career wear)
        for (const f of this.fighters) { if (!f._wearInit) { f._wearInit = true; } }
      }
      if (this.fighters[1].ai && this.fighters[1].ai.resetRound) this.fighters[1].ai.resetRound();
      this.projectiles = []; this.fx = []; this.rings = [];
      this.timerFrames = ROUND_TIME * 60;
      this.hitstop = 0; this.slowmo = 0; this.koInfo = null; this.timeOver = false;
      this.flashAlpha = 0; this.darkAlpha = 0; this.shakeT = 0; this.shakeMag = 0;
      this.state = 'intro'; this.stateTimer = 0;
      this.roundStartAnnounced = false; this.fightAnnounced = false;
      this.hooks.roundReset();
    }

    /* ------------------------------------------------------------ simulation */
    step() {
      this.frame++;
      this.t += 1 / 60;
      // v1.4 online client: no local simulation — apply the host's snapshots + interpolate
      if (this.net && this.net.role === 'client') { this.net.clientStep(); return; }
      if (this.state === 'menu') { this.updateFx(); return; }

      this.stateTimer++;
      if (this.hitstop > 0) { this.hitstop--; this.updateFx(); return; }
      if (this.slowmo > 0) {
        this.slowmo--;
        this.updateFx();
        if (this.slowmo % 3 !== 0) return;
      }

      if (this.state === 'intro') this.stepIntro();

      let snaps = this.adapter ? this.adapter.poll(this.frame) : [WM.emptySnap(), WM.emptySnap()];
      const inputs = [snaps[0], snaps[1]];
      if (this.fighters[1].controlType === 'ai') inputs[1] = this.fighters[1].ai.poll(this.frame, this);
      const active = this.state === 'fight';

      for (let i = 0; i < 2; i++) {
        const f = this.fighters[i], opp = this.fighters[1 - i];
        f.update(active ? inputs[i] : NO_INPUT, opp, this);
      }
      this.separate();

      if (active) {
        this.resolveMelee();
        this.updateProjectiles();
        if (this.cfg.mode !== 'training') {
          this.timerFrames--;
          if (this.timerFrames <= 0) this.onTimeOver();
        }
      } else if (this.state === 'ko' || this.state === 'roundEnd' || this.state === 'matchEnd') {
        this.updateProjectiles(true);
      }

      if (this.state === 'intro' && this.stateTimer >= 96) { this.state = 'fight'; this.stateTimer = 0; if (this.fighters[1].ai) this.fighters[1].ai.resetRound && this.fighters[1].ai.resetRound(); }
      else if (this.state === 'ko' && this.stateTimer >= 150) this.finishRound();
      else if (this.state === 'roundEnd' && this.stateTimer >= 112) { this.round++; this.startRound(); }

      this.updateFx();
    }

    stepIntro() {
      if (this.cfg.mode === 'training') {
        if (!this.fightAnnounced && this.stateTimer >= 20) { this.fightAnnounced = true; this.state = 'fight'; this.stateTimer = 0; }
        return;
      }
      if (!this.roundStartAnnounced) {
        this.roundStartAnnounced = true;
        const t = this.i18n;
        const isFinal = this.round >= 3;
        const text = isFinal ? t.t('combat.finalRound') : (t.t('combat.round') + ' ' + this.round);
        this.hooks.announce(text, 'round', 64);
        this.audio.voice(isFinal ? 'vo-final' : (this.round === 1 ? 'vo-round1' : 'vo-round2'));
      }
      if (!this.fightAnnounced && this.stateTimer >= 66) {
        this.fightAnnounced = true;
        this.hooks.announce(this.i18n.t('combat.fight'), 'fight', 42);
        this.audio.voice('vo-fight');
      }
    }

    separate() {
      const a = this.fighters[0], b = this.fighters[1];
      if (a.state === 'ko' && a.y <= 0) return;
      if (b.state === 'ko' && b.y <= 0) return;
      for (const f of [a, b]) if (f.state === 'throw' || f.state === 'thrown' || f.state === 'dodge') return;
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
        if (def.state === 'throw' || def.state === 'thrown' || att.state === 'throw' || att.state === 'thrown') continue;
        if (def.isInvulnerable()) continue;
        const hb = att.activeHitbox();
        if (!hb) continue;
        const meta = att.currentAttackMeta();
        if (!meta) continue;
        const hurt = def.hurtbox();
        const overlap = hb.x0 < hurt.x1 && hb.x1 > hurt.x0 && hb.h0 < hurt.h1 && hb.h1 > hurt.h0;
        if (!overlap) continue;
        if (meta.grab) {
          if (def.state === 'jump' && def.y > 60) continue; // airborne targets escape throws
          att.hitDone = true;
          this.applyGrab(att, def);
          continue;
        }
        if (att.state === 'jump') att.airHitDone = true; else att.hitDone = true;
        const hx = clamp((Math.max(hb.x0, hurt.x0) + Math.min(hb.x1, hurt.x1)) / 2, def.x - 26, def.x + 26);
        const hy = clamp((Math.max(hb.h0, hurt.h0) + Math.min(hb.h1, hurt.h1)) / 2, def.y + 60, def.y + 200);
        this.applyHit(att, def, {
          kind: meta.kind, dmg: meta.dmg, zone: meta.zone,
          d: Object.assign({}, meta.d, { gain: meta.d.gain }), hitX: hx, hitH: hy
        });
      }
    }

    /* ---------------- grab / throw (잡기·메치기) with synchronised positions ---------------- */
    applyGrab(att, def) {
      const g = att.attacks.grab;
      att.connected = true;
      att.state = 'throw'; att.throwFrame = 0; att.throwTarget = def; att.stateFrame = 0; att.atk = null;
      def.state = 'thrown'; def.throwFrame = 0; def.thrownBy = att; def.stateFrame = 0;
      def.atk = null; def.guarding = false; def.buffered = null; def.bufferFrames = 0; def.vx = 0; def.vy = 0; def.y = 0;
      const tx = Math.max(46, Math.min(this.worldW - 46, att.x + att.facing * 34));
      def.x = tx; def.facing = -att.facing;
      att.gainSuper(3);
      this.audio.sfx('sfx-grab');
      this.rings.push({ kind: 'ring', x: def.x, h: 120, t: 0, dur: 10, r0: 8, r1: 46, color: '#ffe36b', thick: 4 });
      if (this.netEmit) this.netEmit('grab', { x: Math.round(def.x), h: 120 });
      if (this.cfg.mode === 'training') this.hooks.onFrameData(this.recordFrameData('grab', 'grab', 0, Math.round(g.dmg * att.stats.power * att.dmgMul()), att));
    }

    throwImpact(att, def) {
      const g = att.attacks.grab;
      const dmg = Math.round(g.dmg * att.stats.power * att.dmgMul() * (def.stats.defense ? (2 - def.stats.defense) : 1));
      def.hp = Math.max(this.cfg.mode === 'training' ? 1 : 0, def.hp - dmg);
      def.state = 'hitstun'; def.stun = g.hitstun; def.vx = att.facing * g.push; def.vy = 8.4; def.y = 0.01; def.facing = -att.facing;
      def.flash = 5; def.thrownBy = null; def.stateFrame = 0;
      def.partDamage.torso += dmg;
      att.damageDealt += dmg;
      att.gainSuper(g.gain); def.gainSuper(6);
      this.hitstop = Math.max(this.hitstop, g.hitstop);
      this.addShake(13, att.facing);
      this.spawnHitSpark(def.x, 150, att.facing, { kind: 'heavy', ex: false });
      this.addDust(def.x, 10, 'ko');
      this.audio.sfx('sfx-heavy');
      const fd = this.recordFrameData('grab', 'hit', 30, dmg, att);
      if (this.cfg.mode === 'training') this.hooks.onFrameData(fd);
      this.checkKO(def, att, dmg);
    }

    spawnProjectile(owner) {
      const ex = owner.ex, power = owner.atkPowerMul;
      const sp = owner.attacks.special;
      const prof = ex ? sp.prof.ex : sp.prof.normal;
      const base = (prof.baseDmg || 74) * owner.stats.power * owner.dmgMul();
      const p = {
        owner: owner, x: owner.x + owner.facing * 66, h: prof.h, vx: owner.facing * prof.speed,
        r: prof.r, ex: ex, power: power, t: 0, dead: false, range: prof.range || 99999, spawnX: owner.x,
        dmg: Math.round(base * power * (prof.dmgMul || 1)),
        chip: ex ? Math.round(prof.chip) : Math.round(11 * power * (prof.chipMul || 1)),
        d: { hitstun: prof.hitstun, blockstun: prof.blockstun, push: prof.push, hitstop: prof.hitstop, gain: 0, hitSfx: 'sfx-heavy', zone: 'torso' }
      };
      this.projectiles.push(p);
      this.audio.sfx('sfx-special');
      const col = owner.color, col2 = owner.color2;
      for (let i = 0; i < (ex ? 18 : 10); i++) {
        const a = rand(0, Math.PI * 2), sp = rand(2, 7);
        this.fx.push({ type: 'streak', x: p.x, h: p.h, vx: Math.cos(a) * sp + owner.facing * 3, vh: Math.sin(a) * sp, life: rand(8, 16), max: 16, size: rand(2, 4), color: i % 2 ? col2 : col, grav: 0.05, add: true });
      }
      this.rings.push({ kind: 'ring', x: p.x, h: p.h, t: 0, dur: 14, r0: 6, r1: ex ? 74 : 44, color: col2, thick: 5 });
      if (this.netEmit) this.netEmit('proj', { o: owner.index, x: Math.round(p.x), h: Math.round(p.h), ex: ex ? 1 : 0 });
    }

    updateProjectiles(ghostMode) {
      for (const p of this.projectiles) {
        if (p.dead) continue;
        p.t++; p.x += p.vx;
        if (p.x < -80 || p.x > this.worldW + 80 || p.t > 320 || Math.abs(p.x - (p.spawnX || 0)) > p.range) { p.dead = true; continue; }
        if (p.t % 2 === 0) {
          const col = p.owner.color, col2 = p.owner.color2;
          this.fx.push({ type: 'dot', x: p.x - p.vx * 0.6 + rand(-p.r * 0.4, p.r * 0.4), h: p.h + rand(-p.r * 0.5, p.r * 0.5), vx: -p.vx * 0.08 + rand(-0.6, 0.6), vh: rand(-0.4, 1.0), life: rand(8, 16), max: 16, size: rand(2.2, 5), color: Math.random() < 0.5 ? col : col2, grav: -0.02, add: true });
        }
        if (ghostMode) continue;
        const def = this.fighters[1 - p.owner.index];
        if (def.state === 'ko' || def.state === 'throw' || def.state === 'thrown' || def.isInvulnerable()) continue;
        const hurt = def.hurtbox();
        const rr = p.r * 0.72;
        if (p.x + rr > hurt.x0 && p.x - rr < hurt.x1 && p.h + rr > hurt.h0 && p.h - rr < hurt.h1) {
          p.dead = true;
          this.applyHit(p.owner, def, { kind: 'special', proj: true, ex: p.ex, dmg: p.dmg, chip: p.chip, zone: 'torso', d: p.d, hitX: p.x - Math.sign(p.vx) * 12, hitH: p.h });
        }
      }
      if (!ghostMode) {
        for (let i = 0; i < this.projectiles.length; i++) {
          const a = this.projectiles[i]; if (a.dead) continue;
          for (let j = i + 1; j < this.projectiles.length; j++) {
            const b = this.projectiles[j]; if (b.dead || b.owner === a.owner) continue;
            if (Math.abs(a.x - b.x) < a.r * 0.8 + b.r * 0.8 && Math.abs(a.h - b.h) < a.r + b.r) {
              const bx = (a.x + b.x) / 2, bh = (a.h + b.h) / 2;
              if (a.ex && !b.ex) { b.dead = true; } else if (b.ex && !a.ex) { a.dead = true; } else { a.dead = true; b.dead = true; }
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

    recordFrameData(kind, result, advantage, dmg, att) {
      const tbl = (att && att.attacks) ? att.attacks : ATTACKS;
      let d, startup, active, recovery;
      if (kind === 'grab') { d = tbl.grab; startup = d.startup; active = d.active; recovery = d.recovery; }
      else if (kind === 'special') { d = tbl.special; startup = (att && att.ex) ? d.startupEX : d.startup; active = 0; recovery = d.recovery; }
      else { d = tbl[kind]; startup = d.startup; active = d.active; recovery = d.recovery; }
      const fd = {
        kind: kind, result: result, startup: startup, active: active, recovery: recovery, total: startup + active + recovery,
        advantage: advantage, dmg: dmg, frame: this.frame,
        hitstun: d.hitstun || 0, blockstun: d.blockstun || 0
      };
      this.lastFrameData = fd;
      return fd;
    }

    applyHit(att, def, spec) {
      const dir = (def.x >= att.x) ? 1 : -1;
      const px = spec.hitX != null ? spec.hitX : def.x - dir * 18;
      const ph = spec.hitH != null ? spec.hitH : def.y + 140;
      const blocking = (def.isBlocking() || def.state === 'blockstun') && !spec.grab;
      att.connected = true;
      const zone = spec.zone || 'torso';
      const kindForData = spec.kind === 'special' ? 'special' : spec.kind;
      const attA = att.attacks;
      let remainingRecovery;
      if (att.state === 'attack' && att.atk && att.atk !== 'special') { const dd = attA[att.atk]; remainingRecovery = Math.max(0, dd.startup + dd.active + dd.recovery - att.atkFrame); }
      else if (att.state === 'attack' && att.atk === 'special') { remainingRecovery = Math.max(0, (att.ex ? attA.special.startupEX : attA.special.startup) + attA.special.recovery - att.atkFrame); }
      else remainingRecovery = 4;

      if (blocking) {
        // PARRY: guard raised within the last 4 frames → attacker staggered, defender gains meter
        const parry = def.isNeutral() && (this.frame - def.guardPressFrame <= 4);
        if (parry) {
          def.gainSuper(10); def.guardPressFrame = -999;
          att.state = 'hitstun'; att.stun = 14; att.vx = -dir * 5.5; att.guarding = false; att.atk = null; att.hitDone = false; att.stateFrame = 0;
          att.super = Math.max(0, att.super - 5);
          this.hitstop = Math.max(this.hitstop, 8);
          this.addShake(8, dir);
          this.spawnParrySpark(px, ph, dir);
          if (this.netEmit) this.netEmit('parry', { x: Math.round(px), h: Math.round(ph), dir: dir });
          this.audio.sfx('sfx-parry');
          const fd = this.recordFrameData(kindForData, 'parry', 14 - remainingRecovery, 0, att);
          if (this.cfg.mode === 'training') this.hooks.onFrameData(fd);
          return;
        }
        const gd = attA.guard || { chipMul: 1, staminaCost: 6, pushMul: 1 };
        if (spec.chip) def.hp = Math.max(this.cfg.mode === 'training' ? 1 : 0, def.hp - Math.round(spec.chip * gd.chipMul));
        if (def.stamina > 0) def.stamina = Math.max(0, def.stamina - gd.staminaCost);
        def.state = 'blockstun'; def.blockstun = spec.d.blockstun; def.vx = dir * spec.d.push * 0.55 * gd.pushMul; def.guarding = true; def.stateFrame = 0;
        att.gainSuper((spec.d.gain || 0) * 0.5); def.gainSuper(2);
        this.hitstop = Math.max(this.hitstop, Math.ceil(spec.d.hitstop * 0.55));
        this.spawnBlockSpark(px, ph, dir);
        if (this.netEmit) this.netEmit('block', { x: Math.round(px), h: Math.round(ph), dir: dir });
        this.addShake(spec.d.hitstop * 0.5, dir);
        this.audio.sfx('sfx-guard');
        const fd = this.recordFrameData(kindForData, 'block', spec.d.blockstun - remainingRecovery, 0, att);
        if (this.cfg.mode === 'training') this.hooks.onFrameData(fd);
        this.checkKO(def, att, 0);
        return;
      }
      // clean hit
      let combo;
      if (def.state === 'hitstun' && att.comboTimer > 0) combo = att.comboCount + 1; else combo = 1;
      att.comboCount = combo; att.comboTimer = 50;
      const scale = Math.max(0.42, 1 - 0.085 * (combo - 1));
      const defMul = def.stats.defense ? (2 - def.stats.defense) : 1;
      const dmg = Math.max(1, Math.round(spec.dmg * scale * defMul));
      def.hp = Math.max(0, def.hp - dmg);
      def.partDamage[zone] = (def.partDamage[zone] || 0) + dmg;
      def.state = 'hitstun'; def.stun = spec.d.hitstun; def.vx = dir * spec.d.push; def.guarding = false;
      def.atk = null; def.hitDone = false; def.airAttackUsed = false; def.flash = 4; def.stateFrame = 0;
      def.buffered = null; def.bufferFrames = 0;
      att.gainSuper(spec.d.gain || 0); def.gainSuper(6);
      this.hitstop = Math.max(this.hitstop, spec.d.hitstop);
      this.spawnHitSpark(px, ph, dir, spec);
      if (this.netEmit) this.netEmit('hit', { x: Math.round(px), h: Math.round(ph), dir: dir, kind: spec.kind, ex: !!spec.ex, proj: !!spec.proj });
      this.addShake(spec.d.hitstop * (spec.ex ? 1.5 : 1), dir);
      this.audio.sfx(spec.d.hitSfx || (spec.kind === 'heavy' ? 'sfx-heavy' : 'sfx-light'));
      att.damageDealt += dmg;
      if (att.comboCount >= 2 && this.hooks.onCombo) this.hooks.onCombo(att.index, att.comboCount);
      const fd = this.recordFrameData(kindForData, 'hit', spec.d.hitstun - remainingRecovery, dmg, att);
      if (this.cfg.mode === 'training') this.hooks.onFrameData(fd);
      this.checkKO(def, att, dmg);
    }

    checkKO(def, att, dmg) {
      if (this.cfg.mode === 'training') {
        if (def.hp <= 0) { def.hp = def.maxHp; }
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
      if (this.netEmit) this.netEmit('ko', {});
      this.hooks.announce(this.i18n.t('combat.ko'), 'ko', 120);
    }

    onTimeOver() {
      if (this.state !== 'fight') return;
      const a = this.fighters[0], b = this.fighters[1];
      let w = -1;
      if (a.hp > b.hp) w = 0; else if (b.hp > a.hp) w = 1;
      this.state = 'ko'; this.stateTimer = 0; this.timeOver = true;
      this.koInfo = w >= 0 ? { loser: 1 - w, winner: w } : { loser: -1, winner: -1 };
      this.slowmo = 20;
      this.hooks.announce(this.i18n.t('combat.timeOver'), 'ko', 104);
      this.audio.voice('vo-timeover');
    }

    finishRound() {
      const info = this.koInfo || { loser: -1, winner: -1 };
      const t = this.i18n;
      if (info.loser >= 0) {
        const w = info.winner;
        this.roundWins[w]++;
        const perfect = this.fighters[w].hp >= this.fighters[w].maxHp;
        const twoP = (this.cfg.mode === 'free' && this.cfg.sub === '2p') || this.cfg.mode === 'online';
        if (this.roundWins[w] >= WINS_NEEDED) {
          this.state = 'matchEnd'; this.stateTimer = 0;
          this.matchInfo = { winner: w, perfect: perfect, score: this.roundWins.slice(), mode: this.cfg.mode, sub: this.cfg.sub };
          this.fighters[w].state = 'win';
          const text = !twoP ? (w === 0 ? t.t('combat.youWin') : t.t('combat.youLose')) : (w === 0 ? t.t('combat.p1Win') : t.t('combat.p2Win'));
          this.hooks.announce(text + (perfect ? '  ' + t.t('combat.perfect') : ''), 'win', 170);
          this.audio.voice(!twoP ? (w === 0 ? 'vo-youwin' : 'vo-youlose') : 'vo-youwin');
          this.hooks.result(this.matchInfo);
          return;
        }
        this.state = 'roundEnd'; this.stateTimer = 0;
        const text = !twoP ? (w === 0 ? t.t('combat.youWin') : t.t('combat.youLose')) : (w === 0 ? t.t('combat.p1Win') : t.t('combat.p2Win'));
        this.hooks.announce(text, 'win', 104);
        this.fighters[w].state = 'win';
      } else {
        this.state = 'roundEnd'; this.stateTimer = 0;
        this.hooks.announce(t.t('combat.draw'), 'win', 100);
      }
    }

    startSuperFlash(fighter) {
      this.darkAlpha = 0.86;
      this.flashAlpha = 0.4; this.flashColor = fighter.color2;
      this.slowmo = 26; this.hitstop = 6;
      this.addShake(11, 1);
      this.audio.duck(0.55, 0.5);
      if (this.netEmit) this.netEmit('super', { o: fighter.index });
      const sx = fighter.x + fighter.facing * 40, sh = 136;
      this.rings.push({ kind: 'ring', x: sx, h: sh, t: 0, dur: 22, r0: 10, r1: 120, color: fighter.color2, thick: 8 });
      for (let i = 0; i < 26; i++) {
        const a = rand(0, 6.28), sp = rand(4, 13);
        this.fx.push({ type: 'streak', x: sx, h: sh, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp, life: rand(10, 22), max: 22, size: rand(2.5, 5), color: i % 3 === 0 ? '#ffffff' : (i % 3 === 1 ? fighter.color : fighter.color2), grav: 0.02, add: true });
      }
    }

    /* ------------------------------------------------------------ FX */
    addShake(mag, dir) {
      this.shakeMag = Math.max(this.shakeMag, mag);
      this.shakeT = Math.max(this.shakeT, Math.ceil(6 + mag * 0.5));
    }

    spawnHitSpark(x, h, dir, spec) {
      const heavy = spec.kind === 'heavy' || spec.kind === 'air' || spec.ex || spec.kind === 'grab';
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

    spawnParrySpark(x, h, dir) {
      this.rings.push({ kind: 'star', x: x, h: h, t: 0, dur: 14, r0: 10, r1: 58, color: '#fff2a8', thick: 4, rot: rand(0, 3.14) });
      this.rings.push({ kind: 'ring', x: x, h: h, t: 0, dur: 13, r0: 6, r1: 72, color: '#ffffff', thick: 4 });
      for (let i = 0; i < 12; i++) {
        const a = rand(0, 6.28), sp = rand(5, 13);
        this.fx.push({ type: 'streak', x: x, h: h, vx: Math.cos(a) * sp, vh: Math.sin(a) * sp, life: rand(8, 16), max: 16, size: rand(2, 4), color: i % 2 ? '#fff2a8' : '#ffffff', grav: 0.12, add: true });
      }
    }

    addDust(x, n, kind) {
      const count = n || 5;
      for (let i = 0; i < count; i++) {
        this.fx.push({
          type: 'dot', x: x + rand(-22, 22), h: rand(2, 8), vx: rand(-1.8, 1.8), vh: rand(0.6, 2.2),
          life: rand(14, 28), max: 28, size: rand(3, 7), color: '#b9ad9a', grav: 0.02, add: false, alpha: 0.5
        });
      }
    }

    updateFx() {
      if (this.shakeT > 0) {
        this.shakeT--;
        const amp = this.shakeMag * (this.shakeT / 14);
        this.shakeX = rand(-1, 1) * amp;
        this.shakeY = rand(-1, 1) * amp * 0.6;
        if (this.shakeT === 0) { this.shakeMag = 0; this.shakeX = 0; this.shakeY = 0; }
      }
      if (this.flashAlpha > 0) this.flashAlpha = Math.max(0, this.flashAlpha - 0.075);
      if (this.darkAlpha > 0) this.darkAlpha = Math.max(0, this.darkAlpha - 0.028);

      for (const p of this.fx) { p.x += p.vx; p.h += p.vh; p.vh -= p.grav || 0; p.life--; }
      if (this.fx.length) this.fx = this.fx.filter(p => p.life > 0);
      for (const r of this.rings) r.t++;
      if (this.rings.length) this.rings = this.rings.filter(r => r.t < r.dur);

      // Seoul rooftop ambient: light rain + floating embers from lanterns
      for (const d of this.rain) {
        d.y += d.sp; d.x += d.sp * 0.22;
        if (d.y > 560) { d.y = rand(-40, -5); d.x = rand(-40, this.worldW + 20); }
        if (d.x > this.worldW + 20) d.x -= this.worldW + 40;
      }
      for (const e of this.embers) {
        e.ph += e.pf; e.x += e.vx + Math.sin(e.ph) * 0.5; e.y += e.vy;
        if (e.y < -20 || e.x < -30) { e.x = rand(0, this.worldW); e.y = rand(420, 560); }
      }
      if (this.state !== 'menu' && this.frame % 4 === 0) {
        for (const f of this.fighters) {
          if (f.super >= 100 && f.state !== 'ko') {
            this.fx.push({ type: 'dot', x: f.x + rand(-46, 46), h: rand(6, 200), vx: rand(-0.5, 0.5), vh: rand(1.4, 3.2), life: rand(16, 30), max: 30, size: rand(2, 4.5), color: Math.random() < 0.5 ? f.color : f.color2, grav: -0.03, add: true });
          }
        }
      }
      if (this.fighters.length === 2) {
        const mid = (this.fighters[0].x + this.fighters[1].x) / 2;
        this.parallaxX = lerp(this.parallaxX, (mid - this.worldW / 2) * 0.035, 0.05);
      }
    }

    buildAmbient() {
      this.rain = []; this.embers = [];
      const W = this.worldW || 960;
      for (let i = 0; i < 90; i++) this.rain.push({ x: rand(-40, W + 20), y: rand(0, 540), len: rand(10, 22), sp: rand(13, 20), a: rand(0.07, 0.22) });
      for (let i = 0; i < 36; i++) this.embers.push({ x: rand(0, W), y: rand(0, 540), vx: rand(-0.7, -0.15), vy: rand(-1.0, -0.3), ph: rand(0, 6.28), pf: rand(0.02, 0.06), size: rand(1.2, 3.0), a: rand(0.22, 0.6), hue: Math.random() < 0.5 ? '#ffb347' : '#ff7a2a' });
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
      if (this.darkAlpha > 0.005) { ctx.fillStyle = 'rgba(2,3,10,' + this.darkAlpha.toFixed(3) + ')'; ctx.fillRect(0, 0, v.w, v.h); }
      if (this.flashAlpha > 0.005) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, this.flashAlpha);
        ctx.fillStyle = this.flashColor; ctx.fillRect(0, 0, v.w, v.h); ctx.restore();
      }
    }

    drawStage(ctx) {
      const img = this.img['stage-' + this.cfg.stage];
      const W = this.worldW;
      if (img) {
        const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
        const sc = Math.max(W / iw, (WORLD_H + 10) / ih);
        const dw = iw * sc, dh = ih * sc;
        const dx = (W - dw) / 2 - this.parallaxX;
        const dy = WORLD_H - dh;
        ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = '#10131c'; ctx.fillRect(0, 0, W, WORLD_H);
      }
      const grd = ctx.createLinearGradient(0, 240, 0, WORLD_H);
      grd.addColorStop(0, 'rgba(4,8,20,0)'); grd.addColorStop(0.55, 'rgba(4,8,20,0.20)'); grd.addColorStop(1, 'rgba(2,4,12,0.62)');
      ctx.fillStyle = grd; ctx.fillRect(0, 240, W, WORLD_H - 240);
      const fl = ctx.createLinearGradient(0, FLOOR_Y - 14, 0, FLOOR_Y + 26);
      fl.addColorStop(0, 'rgba(255,255,255,0)');
      fl.addColorStop(0.45, 'rgba(255,150,90,0.12)');
      fl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = fl; ctx.fillRect(0, FLOOR_Y - 14, W, 40);
    }

    hexA(hex, a) {
      const h = hex.replace('#', '');
      const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
      return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
    }

    drawFighters(ctx) {
      const list = this.fighters.slice().sort((a, b) => {
        const pa = (a.state === 'attack' || a.state === 'throw' || (a.state === 'jump' && a.airAttackUsed)) ? 1 : 0;
        const pb = (b.state === 'attack' || b.state === 'throw' || (b.state === 'jump' && b.airAttackUsed)) ? 1 : 0;
        if (pa !== pb) return pa - pb;
        return a.y - b.y;
      });
      for (const f of list) {
        if (f.super >= 100 && f.state !== 'ko') {
          const feetY = this.floorY - f.y;
          const pulse = 0.75 + 0.25 * Math.sin(this.t * 7 + f.index * 2);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createRadialGradient(f.x, feetY - 110, 10, f.x, feetY - 110, 150 * pulse);
          g.addColorStop(0, this.hexA(f.color, 0.42)); g.addColorStop(0.55, this.hexA(f.color, 0.18)); g.addColorStop(1, this.hexA(f.color, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(f.x, feetY - 108, 105 * pulse, 140 * pulse, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        // v1.5 cosmetic aura (shop item) — render-only glow, zero combat stat change
        const vz = window.WM.Monetization;
        const aura = (vz && vz.auraForFighter) ? vz.auraForFighter(f, this) : null;
        if (aura) {
          const aFeet = this.floorY - f.y;
          const aPulse = 0.86 + 0.14 * Math.sin(this.t * 5 + f.index * 2.2);
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const ag = ctx.createRadialGradient(f.x, aFeet - 108, 6, f.x, aFeet - 108, 128 * aPulse);
          ag.addColorStop(0, this.hexA(aura.color2, 0.26)); ag.addColorStop(0.5, this.hexA(aura.color, 0.16)); ag.addColorStop(1, this.hexA(aura.color, 0));
          ctx.fillStyle = ag; ctx.beginPath(); ctx.ellipse(f.x, aFeet - 108, 104 * aPulse, 146 * aPulse, 0, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
        f.draw(ctx, this);
      }
    }

    drawProjectiles(ctx) {
      for (const p of this.projectiles) {
        const sx = p.x, sy = this.floorY - p.h, r = p.r;
        const c1 = p.owner.color, c2 = p.owner.color2;
        const dir = Math.sign(p.vx) || 1;
        const pulse = 0.94 + 0.06 * Math.sin(this.t * 11 + p.x * 0.05);
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        // 1) plasma trail — a stretched radial falloff (fully soft, no polygon / straight edge)
        const tailLen = r * (p.ex ? 6.6 : 5.2);
        ctx.save();
        ctx.translate(sx - dir * tailLen * 0.52, sy);
        ctx.scale(tailLen * 0.62, r * 1.08 * pulse);
        const tg = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        tg.addColorStop(0, this.hexA(c2, 0.72)); tg.addColorStop(0.34, this.hexA(c1, 0.46)); tg.addColorStop(0.7, this.hexA(c1, 0.14)); tg.addColorStop(1, this.hexA(c1, 0));
        ctx.fillStyle = tg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        // 2) outer plasma halo (layered radial gradients fade to alpha 0 — zero hard edges)
        const hr = r * 3.1 * pulse;
        const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, hr);
        halo.addColorStop(0, 'rgba(255,255,255,0.92)'); halo.addColorStop(0.16, this.hexA(c2, 0.86)); halo.addColorStop(0.42, this.hexA(c1, 0.56)); halo.addColorStop(0.72, this.hexA(c1, 0.18)); halo.addColorStop(1, this.hexA(c1, 0));
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, hr, 0, Math.PI * 2); ctx.fill();
        // 3) inner core
        const cr = r * 1.15 * pulse;
        const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, cr);
        core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.55, this.hexA(c2, 0.92)); core.addColorStop(1, this.hexA(c2, 0));
        ctx.fillStyle = core; ctx.beginPath(); ctx.arc(sx, sy, cr, 0, Math.PI * 2); ctx.fill();
        // 4) spiralling energy arc waves
        ctx.strokeStyle = c2; ctx.lineWidth = p.ex ? 4.5 : 3; ctx.lineCap = 'round';
        for (let i = 0; i < (p.ex ? 5 : 3); i++) {
          const a0 = this.t * (6 + i * 1.7) + i * 2.1;
          const rr = r * (0.82 + 0.2 * i);
          ctx.globalAlpha = 0.85 - i * 0.12;
          ctx.beginPath(); ctx.arc(sx, sy, rr, a0, a0 + 1.5 + (p.ex ? 0.9 : 0.4)); ctx.stroke();
        }
        ctx.restore();
      }
    }

    drawFx(ctx) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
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
          ctx.closePath(); ctx.fillStyle = r.color; ctx.fill(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
        }
      }
      for (const p of this.fx) {
        const k = Math.max(0, p.life / p.max);
        const sy = this.floorY - p.h;
        ctx.globalCompositeOperation = p.add ? 'lighter' : 'source-over';
        ctx.globalAlpha = k * (p.alpha != null ? p.alpha : 1);
        if (p.type === 'streak') {
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size * (0.5 + k * 0.5); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.x, sy); ctx.lineTo(p.x - p.vx * 1.6, sy + p.vh * 1.6); ctx.stroke();
        } else {
          ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, sy, p.size * (0.4 + k * 0.6), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.restore();
    }

    drawFront(ctx) {
      const W = this.worldW;
      // light drizzle
      ctx.save(); ctx.strokeStyle = 'rgba(190,215,255,1)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
      for (const d of this.rain) { ctx.globalAlpha = d.a; ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.len * 0.22, d.y + d.len); ctx.stroke(); }
      ctx.restore();
      // lantern embers
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (const e of this.embers) {
        const fl = 0.55 + 0.45 * Math.sin(e.ph * 3.1);
        ctx.globalAlpha = e.a * fl;
        const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, e.size * 4);
        g.addColorStop(0, e.hue); g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, e.size * 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
      const vg = ctx.createRadialGradient(W / 2, 250, 180, W / 2, 270, Math.max(W, 760) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.46)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, WORLD_H);
      const tg = ctx.createLinearGradient(0, 0, 0, 92);
      tg.addColorStop(0, 'rgba(0,0,0,0.55)'); tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg; ctx.fillRect(0, 0, W, 92);
    }
  }

  window.WM = window.WM || {};
  window.WM.Game = Game;
  window.WM.WORLD_H = WORLD_H;
  window.WM.FLOOR_Y = FLOOR_Y;
})();
