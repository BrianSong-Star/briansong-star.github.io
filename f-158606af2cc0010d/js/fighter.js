/* IRON FIST — fighter.js : character stats, frame data, state machine, physics, sprite drawing.
 * World units: screen height 540, floor at floorY (470), fighter is ~230 units tall, all speeds per 60Hz frame. */
(function () {
  'use strict';

  const ATTACKS = {
    light: { rank: 1, startup: 4, active: 4, recovery: 9, hitstun: 18, blockstun: 10, push: 4.4, hitstop: 4, gain: 5,
      box: { x0: 24, x1: 88, h0: 140, h1: 206 }, whoosh: 'sfx-whoosh', hitSfx: 'sfx-light', fx: 'light' },
    heavy: { rank: 2, startup: 9, active: 5, recovery: 21, hitstun: 23, blockstun: 13, push: 10.5, hitstop: 7, gain: 9,
      box: { x0: 28, x1: 112, h0: 60, h1: 216 }, whoosh: 'sfx-whoosh', hitSfx: 'sfx-heavy', fx: 'heavy' },
    air: { rank: 2, startup: 4, active: 16, recovery: 4, hitstun: 18, blockstun: 10, push: 5.2, hitstop: 5, gain: 7,
      box: { x0: 14, x1: 138, h0: 4, h1: 132 }, whoosh: 'sfx-whoosh', hitSfx: 'sfx-heavy', fx: 'heavy' },
    special: { rank: 3, startup: 13, startupEX: 10, active: 0, recovery: 23, whoosh: 'sfx-whoosh' }
  };

  const CHARS = {
    jin: {
      id: 'jin', nameKey: 'jinName', walkF: 3.55, walkB: 2.85, jumpV: 15.6, jumpX: 3.35, gravity: 0.82,
      lightDmg: 42, heavyDmg: 100, airDmg: 78, dashF: 9.8, dashB: 10.4, hp: 1000,
      color: '#ff8a2a', color2: '#ffd24a', colorDeep: '#c2250a', aura: 'fire'
    },
    kai: {
      id: 'kai', nameKey: 'kaiName', walkF: 3.25, walkB: 2.65, jumpV: 15.6, jumpX: 3.15, gravity: 0.82,
      lightDmg: 44, heavyDmg: 110, airDmg: 84, dashF: 9.2, dashB: 9.8, hp: 1000,
      color: '#3fb8ff', color2: '#a6f4ff', colorDeep: '#1146c8', aura: 'bolt'
    },
    // v1.4 — LIN WEI (린 웨이): Wing Chun rushdown, glass cannon. Fastest light/heavy frame data and
    // the highest mobility in the roster, but the lowest health (860). Unique special: 연환장
    // (Chain Palm Burst) — a rapid chain of 3 palm shockwaves (4 on EX). JIN / KAI above are untouched.
    linwei: {
      id: 'linwei', nameKey: 'linweiName', walkF: 4.15, walkB: 3.35, jumpV: 16.1, jumpX: 3.7, gravity: 0.82,
      lightDmg: 34, heavyDmg: 82, airDmg: 66, dashF: 11.2, dashB: 11.8, hp: 860,
      color: '#22e6a0', color2: '#c6ffe8', colorDeep: '#0a7a58', aura: 'jade',
      attacks: {
        light: { startup: 3, active: 4, recovery: 6, hitstun: 17, blockstun: 9, push: 4.0, hitstop: 3, gain: 5 },
        heavy: { startup: 7, active: 4, recovery: 17, hitstun: 22, blockstun: 12, push: 9.6, hitstop: 6, gain: 9 },
        special: { startup: 11, startupEX: 9, recovery: 21 }
      },
      special: {
        nameKey: 'linSpecial', hits: 3, dmg: 30, chip: 5, exHits: 4, exDmg: 40, exChip: 8,
        speed: 12.4, exSpeed: 13.8, r: 18, exR: 26, spread: 26, gap: 15,
        hitstun: 16, blockstun: 9, push: 5.6, hitstop: 4, exPush: 9
      }
    }
  };

  const X_MIN = 46;

  class Fighter {
    constructor(id, index, game) {
      this.id = id; this.char = CHARS[id]; this.index = index; this.game = game;
      // v1.4 — per-character frame data: ATTACKS defaults merged with the character's own overrides.
      // JIN / KAI define no overrides, so their table is byte-for-byte the v1.3 ATTACKS values.
      this.atks = {};
      for (const k of Object.keys(ATTACKS)) this.atks[k] = Object.assign({}, ATTACKS[k], (this.char.attacks && this.char.attacks[k]) || {});
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.jumpVx = 0; this.facing = 1;
      this.maxHp = this.char.hp; this.hp = this.maxHp; this.super = 0;
      this.state = 'idle'; this.stateFrame = 0;
      this.stun = 0; this.blockstun = 0; this.guarding = false;
      this.atk = null; this.atkFrame = 0; this.hitDone = false; this.ex = false; this.atkPower = 1; this.attackStart = -999; this.spawned = false; this.connected = false;
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false;
      this.dashDir = 0; this.dashTimer = 0; this.dashSpeed = 0;
      this.comboCount = 0; this.comboTimer = 0;
      this.buffered = null; this.bufferFrames = 0;
      this.walkDir = 0;
      this.holdingBack = false; // v1.3 — facing-relative back direction held (hold back to block)
      this.flash = 0; this.koTime = 0;
      this.lastInput = window.IF.emptySnap();
      this.controlType = 'human'; // 'human' | 'ai' | 'none'
      this.ai = null;
      this.wins = 0;
      this.damageDealt = 0;
    }

    resetRound(x, facing) {
      this.x = x; this.y = 0; this.vx = 0; this.vy = 0; this.jumpVx = 0; this.facing = facing;
      this.hp = this.maxHp;
      this.state = 'idle'; this.stateFrame = 0; this.stun = 0; this.blockstun = 0; this.guarding = false;
      this.atk = null; this.atkFrame = 0; this.hitDone = false; this.ex = false; this.spawned = false; this.connected = false;
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false;
      this.dashTimer = 0; this.comboCount = 0; this.comboTimer = 0; this.buffered = null; this.bufferFrames = 0;
      this.walkDir = 0; this.holdingBack = false; this.flash = 0; this.koTime = 0; this.attackStart = -999;
      this.lastInput = window.IF.emptySnap();
    }

    isGrounded() { return this.y <= 0.0001 && this.vy <= 0 && this.state !== 'jump'; }
    isNeutral() { return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' || this.state === 'guard'; }
    // v1.3 — hold back to block: either the guard button (guarding) or holding the direction
    // opposite to where the fighter faces (holdingBack) blocks while standing/walking/crouching
    // on the ground in a neutral state. Attacks, jump, dash, hitstun and KO never block.
    isBlocking() { return (this.guarding || this.holdingBack) && this.isNeutral() && this.isGrounded(); }
    isAttacking() { return this.state === 'attack' || (this.state === 'jump' && this.airAttackUsed && this.airAtkFrame >= this.atks.air.startup && this.airAtkFrame <= this.atks.air.startup + this.atks.air.active); }
    hurtHeight() { if (this.state === 'crouch') return 126; if (this.state === 'ko' && this.isGrounded()) return 64; return 212; }
    hurtbox() { return { x0: this.x - 34, x1: this.x + 34, h0: this.y, h1: this.y + this.hurtHeight() }; }

    /** absolute hitbox of the current active attack, or null */
    activeHitbox() {
      if (this.state === 'attack' && this.atk && this.atk !== 'special') {
        const d = this.atks[this.atk];
        if (this.atkFrame > d.startup && this.atkFrame <= d.startup + d.active && !this.hitDone) return this.absBox(d.box);
      }
      if (this.state === 'jump' && this.airAttackUsed && !this.airHitDone) {
        const d = this.atks.air;
        if (this.airAtkFrame > d.startup && this.airAtkFrame <= d.startup + d.active) return this.absBox(d.box);
      }
      return null;
    }
    absBox(b) {
      const x0 = this.facing === 1 ? this.x + b.x0 : this.x - b.x1;
      const x1 = this.facing === 1 ? this.x + b.x1 : this.x - b.x0;
      return { x0: x0, x1: x1, h0: this.y + b.h0, h1: this.y + b.h1 };
    }
    currentAttackMeta() {
      if (this.state === 'attack' && this.atk !== 'special') return { kind: this.atk, d: this.atks[this.atk], dmg: this.atk === 'light' ? this.char.lightDmg : this.char.heavyDmg };
      if (this.state === 'jump' && this.airAttackUsed) return { kind: 'air', d: this.atks.air, dmg: this.char.airDmg };
      return null;
    }

    consumeBuffer() { this.buffered = null; this.bufferFrames = 0; }

    update(inp, opp, game) {
      const prev = this.lastInput;
      const pressed = {
        left: !!inp.left && !prev.left, right: !!inp.right && !prev.right,
        up: !!inp.up && !prev.up, down: !!inp.down && !prev.down,
        light: !!inp.light && !prev.light, heavy: !!inp.heavy && !prev.heavy,
        guard: !!inp.guard && !prev.guard, special: !!inp.special && !prev.special,
        dashL: !!inp.dashL, dashR: !!inp.dashR
      };
      this.lastInput = { left: !!inp.left, right: !!inp.right, up: !!inp.up, down: !!inp.down, light: !!inp.light, heavy: !!inp.heavy, guard: !!inp.guard, special: !!inp.special, dashL: false, dashR: false };

      this.stateFrame++;
      if (this.comboTimer > 0) this.comboTimer--;
      if (this.flash > 0) this.flash--;

      if (this.isNeutral()) this.facing = (opp.x >= this.x) ? 1 : -1;

      // v1.3 — hold-back-to-block direction, relative to the CURRENT facing: facing +1 → left is
      // back, facing -1 → right is back. Recomputed every frame, so after a cross-up / side swap
      // the guard follows the new back direction automatically. If both directions are held at
      // once the press resolves forward (right priority, same as the walk code) → not "back".
      this.holdingBack = this.facing === 1 ? (!!inp.left && !inp.right) : (!!inp.right && !inp.left);

      // 120ms input buffer (8 frames)
      let pressAct = null;
      if (pressed.special) pressAct = 'special'; else if (pressed.heavy) pressAct = 'heavy'; else if (pressed.light) pressAct = 'light';
      if (pressAct) { this.buffered = pressAct; this.bufferFrames = 8; } else if (this.bufferFrames > 0) { this.bufferFrames--; if (this.bufferFrames === 0) this.buffered = null; }
      const buf = this.buffered;

      switch (this.state) {
        case 'idle': case 'walk': case 'crouch': case 'guard': this.updateNeutral(inp, pressed, buf, game); break;
        case 'attack': this.updateAttack(buf, game); break;
        case 'jump': this.updateAir(inp, pressed, buf, game); break;
        case 'dash': this.updateDash(pressed, buf, game); break;
        case 'hitstun': this.updateHitstun(game); break;
        case 'blockstun': this.updateBlockstun(); break;
        case 'ko': this.updateKo(game); break;
        case 'win': this.guarding = false; if (this.y > 0 || this.vy > 0) this.airPhysics(game); break;
      }

      // arena bounds
      const minX = X_MIN, maxX = game.worldW - X_MIN;
      if (this.x < minX) { this.x = minX; if (this.state === 'hitstun' || this.state === 'ko') this.vx = 0; }
      if (this.x > maxX) { this.x = maxX; if (this.state === 'hitstun' || this.state === 'ko') this.vx = 0; }
    }

    updateNeutral(inp, pressed, buf, game) {
      const back = this.facing === 1 ? inp.left : inp.right;
      // buffered / pressed attacks first
      if (buf === 'special') { this.startSpecial(game); return; }
      if (buf === 'heavy') { this.startAttack('heavy', game); return; }
      if (buf === 'light') { this.startAttack('light', game); return; }
      if (pressed.up) { this.startJump(inp, game); return; }
      if (pressed.dashL || pressed.dashR) { this.startDash(pressed.dashL ? -1 : 1, game); return; }
      if (inp.guard) { if (this.state !== 'guard') this.stateFrame = 0; this.state = 'guard'; this.guarding = true; this.walkDir = 0; return; }
      if (inp.down) { if (this.state !== 'crouch') this.stateFrame = 0; this.state = 'crouch'; this.guarding = back; this.walkDir = 0; return; }
      if (inp.left || inp.right) {
        const dir = inp.right ? 1 : -1;
        const speed = dir === this.facing ? this.char.walkF : this.char.walkB;
        this.x += dir * speed;
        this.walkDir = dir;
        if (this.state !== 'walk') this.stateFrame = 0;
        this.state = 'walk';
        this.guarding = (dir !== this.facing); // holding back walks back AND guards on hit (v1.3)
        return;
      }
      if (this.state !== 'idle') this.stateFrame = 0;
      this.state = 'idle'; this.guarding = false; this.walkDir = 0;
    }

    startAttack(name, game) {
      this.state = 'attack'; this.atk = name; this.atkFrame = 0; this.hitDone = false; this.connected = false; this.stateFrame = 0;
      this.attackStart = game.frame; this.guarding = false; this.walkDir = 0;
      this.atkPower = 1;
      this.consumeBuffer();
      game.audio.sfx(this.atks[name].whoosh);
    }

    startSpecial(game) {
      const ex = this.super >= 100;
      let power = 1;
      if (ex) { this.super = 0; power = 1; }
      else if (this.super >= 25) { this.super -= 25; power = 1; }
      else { power = 0.6; }
      this.ex = ex; this.atkPower = power;
      this.state = 'attack'; this.atk = 'special'; this.atkFrame = 0; this.spawned = false; this.stateFrame = 0;
      this.attackStart = game.frame; this.guarding = false; this.walkDir = 0;
      this.consumeBuffer();
      game.audio.sfx(this.atks.special.whoosh);
      if (ex) { game.audio.sfx('sfx-super'); game.startSuperFlash(this); }
    }

    updateAttack(buf, game) {
      this.atkFrame++;
      const d = this.atks[this.atk];
      if (this.atk === 'special') {
        const startup = this.ex ? d.startupEX : d.startup;
        if (this.atkFrame === startup && !this.spawned) { this.spawned = true; game.spawnProjectile(this); }
        if (this.atkFrame >= startup + d.recovery) { this.state = 'idle'; this.atk = null; this.stateFrame = 0; }
        return;
      }
      const total = d.startup + d.active + d.recovery;
      // whiff/attack meter gain (small) — attacking always builds a little gauge
      if (this.atkFrame === d.startup + d.active + 1 && !this.hitDone) {
        this.super = Math.min(100, this.super + 1.5);
      }
      // chain cancels: once the strike connected (hit or block) or during recovery → light → heavy → special (약 → 강 → 필살)
      if (this.atkFrame > d.startup + d.active || (this.connected && this.atkFrame > d.startup)) {
        if (buf === 'special') { this.startSpecial(game); return; }
        if (buf && this.atks[buf] && this.atks[buf].rank > d.rank) { this.startAttack(buf, game); return; }
      }
      if (this.atkFrame >= total) { this.state = 'idle'; this.atk = null; this.atkFrame = 0; this.stateFrame = 0; }
    }

    startJump(inp, game) {
      const dir = inp.right ? 1 : (inp.left ? -1 : 0);
      this.state = 'jump'; this.vy = this.char.jumpV; this.y = 0.01; this.jumpVx = dir * this.char.jumpX;
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false; this.stateFrame = 0;
      this.guarding = false; this.walkDir = 0; this.consumeBuffer();
      game.audio.sfx('sfx-whoosh');
      game.addDust(this.x, 5, 'jump');
    }

    updateAir(inp, pressed, buf, game) {
      // air attack (once per jump)
      if (!this.airAttackUsed && (pressed.light || pressed.heavy || buf === 'light' || buf === 'heavy')) {
        this.airAttackUsed = true; this.airAtkFrame = 0; this.airHitDone = false;
        this.consumeBuffer();
        game.audio.sfx('sfx-whoosh');
      }
      if (this.airAttackUsed) this.airAtkFrame++;
      this.guarding = false;
      // vertical + horizontal physics
      this.x += this.jumpVx;
      this.y += this.vy; this.vy -= this.char.gravity;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0;
        this.state = 'idle'; this.stateFrame = 0; this.airAttackUsed = false; this.airAtkFrame = 0;
        game.addDust(this.x, 7, 'land');
      }
    }

    airPhysics(game) {
      this.x += this.vx;
      this.y += this.vy; this.vy -= this.char.gravity;
      if (this.y <= 0) { this.y = 0; this.vy = 0; if (this.state === 'hitstun') { /* stay stunned on ground */ } }
    }

    startDash(dir, game) {
      this.state = 'dash'; this.dashDir = dir; this.dashTimer = 10; this.stateFrame = 0;
      this.dashSpeed = dir === this.facing ? this.char.dashF : this.char.dashB;
      this.guarding = false; this.consumeBuffer();
      game.audio.sfx('sfx-dash');
      game.addDust(this.x, 5, 'dash');
    }
    updateDash(pressed, buf, game) {
      const sp = this.dashSpeed * (this.dashTimer > 4 ? 1 : 0.55);
      this.x += this.dashDir * sp;
      this.dashTimer--;
      this.guarding = false;
      if (buf === 'special') { this.startSpecial(game); return; }
      if (buf === 'heavy') { this.startAttack('heavy', game); return; }
      if (buf === 'light') { this.startAttack('light', game); return; }
      if (pressed.up) { this.startJump({ left: this.dashDir < 0, right: this.dashDir > 0 }, game); return; }
      if (this.dashTimer <= 0) { this.state = 'idle'; this.stateFrame = 0; }
    }

    updateHitstun(game) {
      this.stun--;
      this.x += this.vx; this.vx *= 0.84;
      if (this.y > 0 || this.vy > 0) this.airPhysics(game);
      if (this.stun <= 0 && this.y <= 0) {
        this.state = 'idle'; this.stateFrame = 0; this.atk = null; this.airAttackUsed = false;
      }
    }
    updateBlockstun() {
      this.blockstun--;
      this.x += this.vx; this.vx *= 0.8;
      this.guarding = true;
      if (this.blockstun <= 0) { this.state = 'idle'; this.stateFrame = 0; }
    }
    updateKo(game) {
      this.koTime++;
      if (this.y > 0 || this.vy > 0) {
        this.x += this.vx; this.y += this.vy; this.vy -= this.char.gravity;
        if (this.y <= 0) { this.y = 0; this.vy = 0; this.vx *= 0.5; game.addDust(this.x, 12, 'ko'); }
      } else {
        this.x += this.vx; this.vx *= 0.86; if (Math.abs(this.vx) < 0.05) this.vx = 0;
      }
      this.guarding = false;
    }

    pose() {
      switch (this.state) {
        case 'idle': case 'win': return 'idle';
        case 'walk': return 'walk';
        case 'crouch': return 'guard';
        case 'guard': return 'guard';
        case 'jump': return this.airAttackUsed ? 'heavy' : 'idle';
        case 'dash': return 'walk';
        case 'attack': return this.atk === 'special' ? 'special' : (this.atk === 'heavy' ? 'heavy' : 'light');
        case 'hitstun': return 'hit';
        case 'blockstun': return 'guard';
        case 'ko': return 'ko';
      }
      return 'idle';
    }

    draw(ctx, game) {
      const meta = game.sprites[this.id]; const ppu = meta.pxPerUnit;
      const pose = this.pose();
      const pm = meta.poses[pose]; const im = game.img['sp:' + this.id + ':' + pose];
      if (!im) return;
      const dw = pm.w / ppu, dh = pm.h / ppu;
      const feetY = game.floorY - this.y;
      const dx = this.x - pm.anchorX / ppu;
      // per-pose baseline offset (world units, +down): used by kai's KO pose so the body lies ON the deck
      const dy = feetY - dh + (pm.yOffset || 0);

      // ground contact shadow (soft ellipse, fades/shrinks with jump height).
      // A landed KO body lies across the floor → wide shadow centred under the whole body.
      {
        const wide = pose === 'ko' && this.y <= 0.001;
        const sh = Math.max(0.25, 1 - this.y / 220);
        const sx = this.x + (wide ? this.facing * 11 : 0);
        const sy = game.floorY + (wide ? 1 : 3);
        const rx = (wide ? 72 : 46) * sh, ry = (wide ? 15 : 10) * sh;
        ctx.save();
        ctx.globalAlpha = (wide ? 0.72 : 0.5) * sh;
        ctx.translate(sx, sy);
        ctx.scale(rx, ry);
        const sg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
        sg.addColorStop(0, 'rgba(0,0,0,1)');
        sg.addColorStop(0.55, 'rgba(0,0,0,0.9)');
        sg.addColorStop(0.8, 'rgba(0,0,0,0.45)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg;
        ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.save();
      if (this.facing === -1) { ctx.translate(this.x, 0); ctx.scale(-1, 1); ctx.translate(-this.x, 0); }
      // breathing squash & stretch for idle
      if (pose === 'idle' && this.state === 'idle') {
        const b = 1 + 0.014 * Math.sin(game.t * 0.085 + this.index * 1.9);
        ctx.translate(0, feetY); ctx.scale(1 + (1 - b) * 0.5, b); ctx.translate(0, -feetY);
      }
      // crouch squash
      if (this.state === 'crouch') {
        ctx.translate(0, feetY); ctx.scale(1.06, 0.84); ctx.translate(0, -feetY);
      }
      // attack lunge micro-offsets for weight (pure visual, tiny)
      ctx.drawImage(im, dx, dy, dw, dh);
      if (this.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.55, this.flash * 0.16);
        ctx.drawImage(im, dx, dy, dw, dh);
        ctx.restore();
      }
      ctx.restore();
    }
  }

  window.IF = window.IF || {};
  window.IF.Fighter = Fighter;
  window.IF.ATTACKS = ATTACKS;
  window.IF.CHARS = CHARS;
})();
