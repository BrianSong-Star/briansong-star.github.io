/* WORLD MARTIAL ARTS : LEGACY — fighter.js
 * Character combat stats, 60Hz frame data, state machine, physics, sprite drawing.
 * World units: screen height 540, floor at floorY (470), fighter ~230 units tall, speeds per 60Hz frame.
 */
(function () {
  'use strict';

  /* ---------------- Frame data table (Article 12) ----------------
   * startup / active / recovery are in 60Hz frames. Hitboxes are in world units relative to the
   * fighter's x (front is +x in facing direction) and y (0 = floor).
   */
  const ATTACKS = {
    light: {
      rank: 1, startup: 4, active: 4, recovery: 9, hitstun: 16, blockstun: 9, push: 4.2, hitstop: 4, gain: 5, chip: 0, stamina: 0,
      dmgKey: 'light', box: { x0: 24, x1: 96, h0: 132, h1: 206 }, zones: ['lArm', 'rArm', 'torso'],
      whoosh: 'sfx-whoosh', hitSfx: 'sfx-light', fx: 'light'
    },
    heavy: {
      rank: 2, startup: 9, active: 5, recovery: 20, hitstun: 22, blockstun: 12, push: 10.0, hitstop: 7, gain: 9, chip: 2, stamina: 16,
      dmgKey: 'heavy', box: { x0: 26, x1: 120, h0: 56, h1: 218 }, zones: ['head', 'lLeg'],
      whoosh: 'sfx-whoosh', hitSfx: 'sfx-heavy', fx: 'heavy'
    },
    air: {
      rank: 2, startup: 4, active: 14, recovery: 4, hitstun: 17, blockstun: 10, push: 5.0, hitstop: 5, gain: 7, chip: 0, stamina: 0,
      dmgKey: 'air', box: { x0: 12, x1: 134, h0: 2, h1: 132 }, zones: ['lLeg', 'rLeg'],
      whoosh: 'sfx-whoosh', hitSfx: 'sfx-heavy', fx: 'heavy'
    },
    // v1.2 fair special: needs 50% super meter (100% = EX, spends the whole bar), 22 stamina and a 50f cooldown.
    special: { startup: 12, startupEX: 10, recovery: 28, stamina: 22, cost: 50, costEX: 100, cooldown: 50, whoosh: 'sfx-whoosh', hitSfx: 'sfx-special', gain: 0 },
    grab: { startup: 5, active: 4, recovery: 18, total: 36, impactFrame: 15, stamina: 14, dmg: 76, dmgKey: 'grab', hitstun: 30, push: 9.5, hitstop: 8, gain: 8, range: 86,
            box: { x0: 4, x1: 86, h0: 0, h1: 212 }, whoosh: 'sfx-whoosh', hitSfx: 'sfx-grab' },
    dodge: { frames: 18, invulnFrom: 2, invulnTo: 12, stamina: 20 }
  };

  /* ---------------- v1.3 per-character combat styles ----------------
   * Each new fighter refines the shared frame table (startup / recovery / damage / projectile profile)
   * while keeping the v1.2 fair special rules untouched: 50% meter minimum, 100% = EX, 50f cooldown,
   * 22 stamina. doyun & ren map to the base table exactly (empty style).
   */
  const SPECIAL_BASE = {
    normal: { speed: 10.8, range: 99999, r: 21, baseDmg: 74, dmgMul: 1, chipMul: 1, hitstun: 20, blockstun: 12, push: 9.5, hitstop: 6, h: 146 },
    ex:     { speed: 13.5, range: 99999, r: 32, baseDmg: 100, dmgMul: 1, chip: 24, hitstun: 26, blockstun: 15, push: 14, hitstop: 9, h: 146 }
  };
  const STYLES = {
    doyun: {}, ren: {},
    // 아룬 · 무에타이: 빠른 약·강타(로우킥/엘보), 근·중거리 고데미지 단거리 필살기(타이거 니·스피닝 엘보), 잡기는 약함
    arun: {
      label: { ko: '무에타이 — 타이거 니 · 스피닝 엘보', en: 'Muay Thai — Tiger Knee · Spinning Elbow' },
      light: { startup: 3, recovery: 8, dmgMul: 1.0 },
      heavy: { startup: 8, recovery: 19, dmgMul: 1.06 },
      grab: { recovery: 20, dmg: 70 },
      special: {
        startup: 11, startupEX: 9, recovery: 26,
        normal: { speed: 15.0, range: 290, r: 23, baseDmg: 74, dmgMul: 1.12, chipMul: 1.1, hitstun: 22, blockstun: 13, push: 9.5, hitstop: 7, h: 132 },
        ex: { speed: 18.5, range: 340, r: 35, baseDmg: 100, dmgMul: 1.12, chip: 28, hitstun: 28, blockstun: 16, push: 14, hitstop: 10, h: 132 }
      }
    },
    // 하파엘 코스타 · BJJ: 약한 타격 대신 빠른 잡기 진입(발동 3f·긴 리치·적은 후딜), 저자세 파워 슬램·관절기 필살기
    rafael: {
      label: { ko: 'BJJ — 파워 슬램 · 관절기', en: 'BJJ — Power Slam · Joint Lock' },
      light: { dmgMul: 0.9 },
      heavy: { dmgMul: 0.88 },
      grab: { startup: 3, active: 5, recovery: 12, impactFrame: 11, total: 30, dmg: 84, box: { x0: 4, x1: 100, h0: 0, h1: 212 } },
      special: {
        startup: 11, startupEX: 9, recovery: 25,
        normal: { speed: 12.5, range: 420, r: 22, baseDmg: 74, dmgMul: 0.97, chipMul: 0.9, hitstun: 26, blockstun: 13, push: 12, hitstop: 8, h: 96 },
        ex: { speed: 15.5, range: 480, r: 34, baseDmg: 100, dmgMul: 1.0, chip: 26, hitstun: 30, blockstun: 16, push: 16, hitstop: 10, h: 96 }
      }
    },
    // 미하일 볼코프 · 컴뱃삼보: 높은 체력·묵직한 타격(발동 느림·데미지↑)·강한 잡기, 단단한 가드(칩뎀/스태미나 소모↓),
    // 크고 느린 슈퍼 스플렉스·메가 스트라이크 필살기
    mikhail: {
      label: { ko: '컴뱃삼보 — 슈퍼 스플렉스 · 메가 스트라이크', en: 'Combat Sambo — Superplex · Mega Strike' },
      light: { startup: 5, recovery: 10, dmgMul: 1.05 },
      heavy: { startup: 11, recovery: 21, dmgMul: 1.15 },
      grab: { dmg: 87 },
      guard: { chipMul: 0.5, staminaCost: 4, pushMul: 0.8 },
      special: {
        startup: 12, startupEX: 10, recovery: 30,
        normal: { speed: 8.6, range: 520, r: 28, baseDmg: 74, dmgMul: 1.18, chipMul: 1.2, hitstun: 24, blockstun: 14, push: 12, hitstop: 8, h: 146 },
        ex: { speed: 11.0, range: 560, r: 42, baseDmg: 100, dmgMul: 1.22, chip: 30, hitstun: 30, blockstun: 17, push: 16, hitstop: 11, h: 146 }
      }
    }
  };

  function buildAttacks(key) {
    const st = STYLES[key] || {};
    const out = JSON.parse(JSON.stringify(ATTACKS));
    for (const nm of ['light', 'heavy', 'grab']) if (st[nm]) Object.assign(out[nm], st[nm]);
    if (st.special) {
      for (const f of ['startup', 'startupEX', 'recovery', 'stamina', 'cost', 'costEX', 'cooldown']) {
        if (st.special[f] != null) out.special[f] = st.special[f];
      }
    }
    out.special.prof = {
      normal: Object.assign({}, SPECIAL_BASE.normal, (st.special && st.special.normal) || {}),
      ex: Object.assign({}, SPECIAL_BASE.ex, (st.special && st.special.ex) || {})
    };
    out.guard = Object.assign({ chipMul: 1, staminaCost: 6, pushMul: 1 }, st.guard || {});
    return out;
  }

  const ZONES = ['head', 'torso', 'lArm', 'rArm', 'lLeg', 'rLeg'];
  const X_MIN = 46;

  function zeroParts() { return { head: 0, torso: 0, lArm: 0, rArm: 0, lLeg: 0, rLeg: 0 }; }

  class Fighter {
    constructor(combatant, index, game) {
      this.combatant = combatant; this.index = index; this.game = game;
      this.id = combatant.visual;               // sprite/portrait slot
      this.key = combatant.key || combatant.visual;
      this.styleKey = this.key;
      this.attacks = buildAttacks(this.key);    // v1.3 per-character frame data / projectile / guard profile
      this.styleLabel = (STYLES[this.key] && STYLES[this.key].label) || null;
      this.stats = combatant.stats;
      this.color = combatant.colors.primary; this.color2 = combatant.colors.accent; this.colorDeep = combatant.colors.deep;
      this.x = 0; this.y = 0; this.vx = 0; this.vy = 0; this.jumpVx = 0; this.facing = 1;
      this.maxHp = Math.round(this.stats.hp); this.hp = this.maxHp;
      this.maxStamina = 100; this.stamina = 100; this.super = 0;
      this.state = 'idle'; this.stateFrame = 0;
      this.stun = 0; this.blockstun = 0; this.guarding = false; this.guardPressFrame = -999; this.prevGuardHeld = false;
      this.atk = null; this.atkFrame = 0; this.hitDone = false; this.ex = false; this.atkPowerMul = 1; this.attackStart = -999;
      this.specialCd = 0; // frames until the next special may fire (v1.2 anti-spam cooldown)
      this.spawned = false; this.connected = false;
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false;
      this.dodgeDir = 1; this.dodgeFrame = 0;
      this.grabFrame = 0; this.throwFrame = 0; this.throwTarget = null; this.thrownBy = null;
      this.comboCount = 0; this.comboTimer = 0; this.zoneIdx = 0;
      this.buffered = null; this.bufferFrames = 0;
      this.walkDir = 0; this.flash = 0; this.koTime = 0;
      this.lastInput = window.WM.emptySnap();
      this.controlType = 'human'; this.ai = null;
      this.wins = 0; this.damageDealt = 0;
      this.partDamage = zeroParts(); this.wearCarry = zeroParts();
    }

    resetRound(x, facing, keepWear) {
      this.x = x; this.y = 0; this.vx = 0; this.vy = 0; this.jumpVx = 0; this.facing = facing;
      this.hp = this.maxHp; this.stamina = this.maxStamina;
      this.state = 'idle'; this.stateFrame = 0; this.stun = 0; this.blockstun = 0; this.guarding = false; this.guardPressFrame = -999; this.prevGuardHeld = false;
      this.atk = null; this.atkFrame = 0; this.hitDone = false; this.ex = false; this.spawned = false; this.connected = false;
      this.specialCd = 0;
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false;
      this.dodgeFrame = 0; this.grabFrame = 0; this.throwFrame = 0; this.throwTarget = null; this.thrownBy = null;
      this.comboCount = 0; this.comboTimer = 0; this.zoneIdx = 0; this.buffered = null; this.bufferFrames = 0;
      this.walkDir = 0; this.flash = 0; this.koTime = 0; this.attackStart = -999;
      this.lastInput = window.WM.emptySnap();
      if (keepWear) { this.hp = Math.max(1, this.hp); } else { this.partDamage = keepWear ? this.partDamage : zeroParts(); }
    }

    /* ---------------- condition modifiers (Article 13 body wear) ---------------- */
    wearRatio(part) { return this.partDamage[part] / Math.max(1, this.maxHp); }
    wearActive() { return !!this.game.cfg.bodyWear; }
    dmgMul() {
      if (!this.wearActive()) return 1;
      const arms = (this.wearRatio('lArm') + this.wearRatio('rArm')) / 2;
      return arms >= 0.30 ? 0.9 : 1;
    }
    speedMul() {
      if (!this.wearActive()) return 1;
      const legs = (this.wearRatio('lLeg') + this.wearRatio('rLeg')) / 2;
      return legs >= 0.30 ? 0.88 : 1;
    }
    superGainMul() {
      if (!this.wearActive()) return 1;
      return this.wearRatio('head') >= 0.30 ? 0.8 : 1;
    }
    staminaRegenMul() {
      if (!this.wearActive()) return 1;
      return this.wearRatio('torso') >= 0.30 ? 0.75 : 1;
    }
    gainSuper(v) { this.super = Math.min(100, this.super + v * this.superGainMul()); }

    isGrounded() { return this.y <= 0.0001 && this.vy <= 0 && this.state !== 'jump'; }
    isNeutral() { return this.state === 'idle' || this.state === 'walk' || this.state === 'crouch' || this.state === 'guard'; }
    isBlocking() { return this.guarding && this.isNeutral() && this.isGrounded(); }
    isInvulnerable() { return this.state === 'dodge' && this.dodgeFrame >= ATTACKS.dodge.invulnFrom && this.dodgeFrame <= ATTACKS.dodge.invulnTo; }
    isAttacking() {
      return this.state === 'attack' || this.state === 'grab' || this.state === 'throw' ||
        (this.state === 'jump' && this.airAttackUsed && this.airAtkFrame >= ATTACKS.air.startup && this.airAtkFrame <= ATTACKS.air.startup + ATTACKS.air.active);
    }
    hurtHeight() { if (this.state === 'crouch') return 126; if (this.state === 'ko' && this.isGrounded()) return 64; return 212; }
    hurtbox() { return { x0: this.x - 34, x1: this.x + 34, h0: this.y, h1: this.y + this.hurtHeight() }; }

    /** absolute hitbox of the current active attack, or null */
    activeHitbox() {
      const A = this.attacks;
      if (this.state === 'attack' && this.atk && this.atk !== 'special') {
        const d = A[this.atk];
        if (this.atkFrame > d.startup && this.atkFrame <= d.startup + d.active && !this.hitDone) return this.absBox(d.box);
      }
      if (this.state === 'grab' && !this.hitDone) {
        const g = A.grab;
        if (this.grabFrame > g.startup && this.grabFrame <= g.startup + g.active) return this.absBox(g.box);
      }
      if (this.state === 'jump' && this.airAttackUsed && !this.airHitDone) {
        const d = ATTACKS.air;
        if (this.airAtkFrame > d.startup && this.airAtkFrame <= d.startup + d.active) return this.absBox(d.box);
      }
      return null;
    }
    absBox(b) {
      const k = (this.atk === 'heavy' || this.atk === 'light' || this.atk === null) ? (this.stats.reachMul || 1) : 1;
      const x0 = this.facing === 1 ? this.x + b.x0 * k : this.x - b.x1 * k;
      const x1 = this.facing === 1 ? this.x + b.x1 * k : this.x - b.x0 * k;
      return { x0: x0, x1: x1, h0: this.y + b.h0, h1: this.y + b.h1 };
    }
    currentAttackMeta() {
      const A = this.attacks;
      if (this.state === 'attack' && this.atk !== 'special') {
        const d = A[this.atk];
        const base = (this.atk === 'light' ? 40 : 94) * (d.dmgMul || 1);
        const zone = d.zones[this.zoneIdx % d.zones.length];
        return { kind: this.atk, d: d, dmg: Math.round(base * this.stats.power * this.dmgMul()), zone: zone };
      }
      if (this.state === 'grab') {
        const g = A.grab;
        return { kind: 'grab', d: g, dmg: Math.round(g.dmg * this.stats.power * this.dmgMul()), zone: 'torso', grab: true };
      }
      if (this.state === 'jump' && this.airAttackUsed) {
        const d = ATTACKS.air;
        const zone = d.zones[this.zoneIdx % d.zones.length];
        return { kind: 'air', d: d, dmg: Math.round(72 * this.stats.power * this.dmgMul()), zone: zone };
      }
      return null;
    }

    consumeBuffer() { this.buffered = null; this.bufferFrames = 0; }
    spendStamina(v) { this.stamina = Math.max(0, this.stamina - v * this.staminaRegenMul() * 0); }

    update(inp, opp, game) {
      const prev = this.lastInput;
      const pressed = {
        left: !!inp.left && !prev.left, right: !!inp.right && !prev.right,
        up: !!inp.up && !prev.up, down: !!inp.down && !prev.down,
        light: !!inp.light && !prev.light, heavy: !!inp.heavy && !prev.heavy,
        guard: !!inp.guard && !prev.guard, grab: !!inp.grab && !prev.grab, special: !!inp.special && !prev.special,
        dashL: !!inp.dashL, dashR: !!inp.dashR
      };
      this.lastInput = { left: !!inp.left, right: !!inp.right, up: !!inp.up, down: !!inp.down, light: !!inp.light, heavy: !!inp.heavy, guard: !!inp.guard, grab: !!inp.grab, special: !!inp.special, dashL: false, dashR: false };

      this.stateFrame++;
      if (this.comboTimer > 0) this.comboTimer--;
      if (this.flash > 0) this.flash--;
      if (this.specialCd > 0) this.specialCd--;

      // stamina regeneration (steady; slower while guarding / acting)
      {
        const regen = this.isNeutral() ? (this.guarding ? 0.16 : 0.42) : 0.12;
        if (this.state !== 'ko' && this.state !== 'thrown') this.stamina = Math.min(this.maxStamina, this.stamina + regen * this.staminaRegenMul());
      }

      if (this.isNeutral()) this.facing = (opp.x >= this.x) ? 1 : -1;

      // v1.2 special gate (fair for player and CPU): 50% meter (100% = EX), enough stamina, cooldown clear.
      // A press that cannot fire is consumed (never buffered, zero stamina spent) and reported for UI feedback.
      if (pressed.special) {
        const sd = this.attacks.special;
        const deny = this.super < sd.cost ? 'meter' : (this.specialCd > 0 ? 'cooldown' : (this.stamina < sd.stamina ? 'stamina' : null));
        if (deny) {
          pressed.special = false;
          if (game && game.hooks && game.hooks.onSpecialDenied) game.hooks.onSpecialDenied(this, deny);
        }
      }

      // 120ms input buffer (8 frames): special > grab > heavy > light
      let pressAct = null;
      if (pressed.special) pressAct = 'special'; else if (pressed.grab) pressAct = 'grab'; else if (pressed.heavy) pressAct = 'heavy'; else if (pressed.light) pressAct = 'light';
      if (pressAct) { this.buffered = pressAct; this.bufferFrames = 8; } else if (this.bufferFrames > 0) { this.bufferFrames--; if (this.bufferFrames === 0) this.buffered = null; }
      const buf = this.buffered;

      switch (this.state) {
        case 'idle': case 'walk': case 'crouch': case 'guard': this.updateNeutral(inp, pressed, buf, game); break;
        case 'attack': this.updateAttack(buf, game); break;
        case 'jump': this.updateAir(inp, pressed, buf, game); break;
        case 'dodge': this.updateDodge(buf, game); break;
        case 'grab': this.updateGrab(buf, game); break;
        case 'throw': this.updateThrow(game); break;
        case 'thrown': this.updateThrown(game); break;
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
      if (pressed.guard || (inp.guard && !this.prevGuardHeld)) this.guardPressFrame = game.frame;
      this.prevGuardHeld = !!inp.guard;

      if (pressed.dashL || pressed.dashR) { if (this.startDodge(pressed.dashL ? -1 : 1, game)) return; }
      if (buf === 'special') { if (this.startSpecial(game)) return; }
      if (buf === 'grab') { if (this.startGrab(game)) return; }
      if (buf === 'heavy') { if (this.startAttack('heavy', game)) return; }
      if (buf === 'light') { this.startAttack('light', game); return; }
      if (pressed.up) { this.startJump(inp, game); return; }
      if (inp.guard) { if (this.state !== 'guard') this.stateFrame = 0; this.state = 'guard'; this.guarding = true; this.walkDir = 0; return; }
      if (inp.down) { if (this.state !== 'crouch') this.stateFrame = 0; this.state = 'crouch'; this.guarding = back; this.walkDir = 0; return; }
      if (inp.left || inp.right) {
        const dir = inp.right ? 1 : -1;
        const speed = (dir === this.facing ? this.stats.walkF : this.stats.walkB) * this.speedMul();
        this.x += dir * speed;
        this.walkDir = dir;
        if (this.state !== 'walk') this.stateFrame = 0;
        this.state = 'walk';
        this.guarding = (dir !== this.facing);
        if (this.guarding && game.frame - this.guardPressFrame > 40) this.guardPressFrame = game.frame; // raise guard by walking back
        return;
      }
      if (this.state !== 'idle') this.stateFrame = 0;
      this.state = 'idle'; this.guarding = false; this.walkDir = 0;
    }

    startAttack(name, game) {
      const d = this.attacks[name];
      if (d.stamina && this.stamina < d.stamina) { this.consumeBuffer(); return false; }
      if (d.stamina) this.stamina -= d.stamina;
      this.state = 'attack'; this.atk = name; this.atkFrame = 0; this.hitDone = false; this.connected = false; this.stateFrame = 0;
      this.attackStart = game.frame; this.guarding = false; this.walkDir = 0;
      this.zoneIdx++;
      this.consumeBuffer();
      game.audio.sfx(d.whoosh);
      return true;
    }

    startSpecial(game) {
      const d = this.attacks.special;
      // No free 0% special anymore (v1.2): 50 meter minimum, 100 = EX (uses the full bar).
      if (this.specialCd > 0 || this.super < d.cost) { this.consumeBuffer(); return false; }
      if (this.stamina < d.stamina) { this.consumeBuffer(); return false; }
      this.stamina -= d.stamina;
      const ex = this.super >= d.costEX;
      this.super = ex ? Math.max(0, this.super - d.costEX) : Math.max(0, this.super - d.cost);
      this.ex = ex; this.atkPowerMul = 1;
      this.specialCd = d.cooldown;
      this.state = 'attack'; this.atk = 'special'; this.atkFrame = 0; this.spawned = false; this.stateFrame = 0;
      this.attackStart = game.frame; this.guarding = false; this.walkDir = 0;
      this.consumeBuffer();
      game.audio.sfx(d.whoosh);
      if (ex) { game.audio.sfx('sfx-super'); game.startSuperFlash(this); }
      return true;
    }

    startGrab(game) {
      const g = this.attacks.grab;
      if (this.stamina < g.stamina) { this.consumeBuffer(); return false; }
      this.stamina -= g.stamina;
      this.state = 'grab'; this.grabFrame = 0; this.hitDone = false; this.stateFrame = 0;
      this.attackStart = game.frame; this.guarding = false; this.walkDir = 0;
      this.consumeBuffer();
      game.audio.sfx(g.whoosh);
      return true;
    }

    startDodge(dir, game) {
      const d = ATTACKS.dodge;
      if (this.stamina < d.stamina) return false;
      this.stamina -= d.stamina;
      this.state = 'dodge'; this.dodgeDir = dir; this.dodgeFrame = 0; this.stateFrame = 0;
      this.guarding = false; this.walkDir = 0; this.consumeBuffer();
      game.audio.sfx('sfx-dash');
      game.addDust(this.x, 5, 'dash');
      return true;
    }

    updateAttack(buf, game) {
      this.atkFrame++;
      const d = this.attacks[this.atk];
      if (this.atk === 'special') {
        const startup = this.ex ? d.startupEX : d.startup;
        if (this.atkFrame === startup && !this.spawned) { this.spawned = true; game.spawnProjectile(this); }
        if (this.atkFrame >= startup + d.recovery) { this.state = 'idle'; this.atk = null; this.stateFrame = 0; }
        return;
      }
      const total = d.startup + d.active + d.recovery;
      if (this.atkFrame === d.startup + d.active + 1 && !this.hitDone) this.gainSuper(1.5);
      // chain cancels: light → heavy → special once the strike connected or during recovery
      if (this.atkFrame > d.startup + d.active || (this.connected && this.atkFrame > d.startup)) {
        if (buf === 'special') { if (this.startSpecial(game)) return; }
        if (buf === 'grab' && this.connected) { if (this.startGrab(game)) return; }
        if (buf && ATTACKS[buf] && ATTACKS[buf].rank && ATTACKS[buf].rank > d.rank) { if (this.startAttack(buf, game)) return; }
      }
      if (this.atkFrame >= total) { this.state = 'idle'; this.atk = null; this.atkFrame = 0; this.stateFrame = 0; }
    }

    updateGrab(buf, game) {
      this.grabFrame++;
      const g = this.attacks.grab;
      const total = g.startup + g.active + g.recovery;
      if (this.grabFrame >= total) { this.state = 'idle'; this.stateFrame = 0; this.hitDone = false; }
    }

    updateThrow(game) {
      this.throwFrame++;
      const g = this.attacks.grab;
      const t = this.throwTarget;
      if (t) {
        // synchronised positions while the grab is held (Article 12): victim locked in front of thrower
        const tx = Math.max(X_MIN, Math.min(game.worldW - X_MIN, this.x + this.facing * 34));
        t.x = tx; t.y = 0; t.vx = 0; t.vy = 0; t.facing = -this.facing;
      }
      if (this.throwFrame === g.impactFrame && t) game.throwImpact(this, t);
      if (this.throwFrame >= g.total) { this.state = 'idle'; this.throwTarget = null; this.throwFrame = 0; this.stateFrame = 0; }
    }

    updateThrown(game) {
      this.throwFrame++;
      // position is driven by the thrower during updateThrow; safety timeout if the thrower vanished
      if (this.throwFrame > 60) { this.state = 'idle'; this.thrownBy = null; this.stateFrame = 0; }
    }

    startJump(inp, game) {
      const dir = inp.right ? 1 : (inp.left ? -1 : 0);
      this.state = 'jump'; this.vy = 15.6; this.y = 0.01; this.jumpVx = dir * 3.3 * (0.8 + 0.2 * this.speedMul());
      this.airAttackUsed = false; this.airAtkFrame = 0; this.airHitDone = false; this.stateFrame = 0;
      this.guarding = false; this.walkDir = 0; this.consumeBuffer();
      game.audio.sfx('sfx-whoosh');
      game.addDust(this.x, 5, 'jump');
    }

    updateAir(inp, pressed, buf, game) {
      if (!this.airAttackUsed && (pressed.light || pressed.heavy || buf === 'light' || buf === 'heavy')) {
        this.airAttackUsed = true; this.airAtkFrame = 0; this.airHitDone = false;
        this.zoneIdx++;
        this.consumeBuffer();
        game.audio.sfx('sfx-whoosh');
      }
      if (this.airAttackUsed) this.airAtkFrame++;
      this.guarding = false;
      this.x += this.jumpVx;
      this.y += this.vy; this.vy -= 0.82;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0;
        this.state = 'idle'; this.stateFrame = 0; this.airAttackUsed = false; this.airAtkFrame = 0;
        game.addDust(this.x, 7, 'land');
      }
    }

    updateDodge(buf, game) {
      const d = ATTACKS.dodge;
      this.dodgeFrame++;
      const sp = this.dodgeFrame <= 8 ? 9.4 : 3.4;
      this.x += this.dodgeDir * sp;
      this.guarding = false;
      if (this.dodgeFrame >= d.frames) { this.state = 'idle'; this.stateFrame = 0; }
    }

    airPhysics(game) {
      this.x += this.vx;
      this.y += this.vy; this.vy -= 0.82;
      if (this.y <= 0) { this.y = 0; this.vy = 0; }
    }

    updateHitstun(game) {
      this.stun--;
      this.x += this.vx; this.vx *= 0.84;
      if (this.y > 0 || this.vy > 0) {
        this.x += this.vx * 0.3;
        this.y += this.vy; this.vy -= 0.82;
        if (this.y <= 0) { this.y = 0; this.vy = 0; this.vx *= 0.4; game.addDust(this.x, 8, 'land'); }
      }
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
        this.x += this.vx; this.y += this.vy; this.vy -= 0.82;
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
        case 'dodge': return 'walk';
        case 'grab': return 'light';
        case 'throw': return 'light';
        case 'thrown': return 'hit';
        case 'attack': return this.atk === 'special' ? 'special' : (this.atk === 'heavy' ? 'heavy' : 'light');
        case 'hitstun': return 'hit';
        case 'blockstun': return 'guard';
        case 'ko': return 'ko';
      }
      return 'idle';
    }

    draw(ctx, game) {
      const meta = game.sprites[this.id]; if (!meta) return;
      const ppu = meta.pxPerUnit;
      const pose = this.pose();
      const pm = meta.poses[pose]; const im = game.img['sp:' + this.id + ':' + pose];
      if (!im) return;
      const dw = pm.w / ppu, dh = pm.h / ppu;
      const feetY = game.floorY - this.y;
      const dx = this.x - pm.anchorX / ppu;
      const dy = feetY - dh + (pm.yOffset || 0);

      // ground contact shadow
      {
        const wide = pose === 'ko' && this.y <= 0.001;
        const sh = Math.max(0.25, 1 - this.y / 220);
        const sx = this.x + (wide ? this.facing * 11 : 0);
        const sy = game.floorY + (wide ? 1 : 3);
        const rx = (wide ? 72 : 46) * sh, ry = (wide ? 15 : 10) * sh;
        ctx.save();
        ctx.globalAlpha = (wide ? 0.72 : 0.5) * sh;
        ctx.translate(sx, sy); ctx.scale(rx, ry);
        const sg = ctx.createRadialGradient(0, 0, 0.1, 0, 0, 1);
        sg.addColorStop(0, 'rgba(0,0,0,1)'); sg.addColorStop(0.55, 'rgba(0,0,0,0.9)');
        sg.addColorStop(0.8, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      ctx.save();
      if (this.facing === -1) { ctx.translate(this.x, 0); ctx.scale(-1, 1); ctx.translate(-this.x, 0); }
      if (pose === 'idle' && this.state === 'idle') {
        const b = 1 + 0.014 * Math.sin(game.t * 0.085 + this.index * 1.9);
        ctx.translate(0, feetY); ctx.scale(1 + (1 - b) * 0.5, b); ctx.translate(0, -feetY);
      }
      if (this.state === 'crouch') { ctx.translate(0, feetY); ctx.scale(1.06, 0.84); ctx.translate(0, -feetY); }
      if (this.state === 'dodge') { ctx.globalAlpha = this.isInvulnerable() ? 0.72 : 1; }
      if (this.state === 'thrown') { ctx.globalAlpha = 0.95; }
      ctx.drawImage(im, dx, dy, dw, dh);
      if (this.flash > 0) {
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(0.55, this.flash * 0.16);
        ctx.drawImage(im, dx, dy, dw, dh); ctx.restore();
      }
      ctx.restore();

      // Special: soft plasma glow at the palms/blast tip so the feathered sprite edge melts into the projectile
      if (this.state === 'attack' && this.atk === 'special') {
        const sd = this.attacks.special; const startup = this.ex ? sd.startupEX : sd.startup;
        const k = Math.max(0, Math.min(1, this.atkFrame / startup));
        const fade = this.atkFrame <= startup ? 1 : Math.max(0, 1 - (this.atkFrame - startup) / 12);
        if (fade > 0) {
          const hx = this.x + this.facing * 48, hy = feetY - 169;
          const flick = 0.92 + 0.08 * Math.sin(game.t * 34 + this.index * 1.7);
          const rad = (26 + 28 * k) * (this.ex ? 1.28 : 1) * flick;
          ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (0.5 + 0.4 * k) * fade;
          const g = ctx.createRadialGradient(hx, hy, 0, hx, hy, rad);
          g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, game.hexA(this.color2, 0.85)); g.addColorStop(0.62, game.hexA(this.color, 0.42)); g.addColorStop(1, game.hexA(this.color, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, rad, 0, Math.PI * 2); ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  window.WM = window.WM || {};
  window.WM.Fighter = Fighter;
  window.WM.ATTACKS = ATTACKS;
  window.WM.STYLES = STYLES;
  window.WM.buildAttacks = buildAttacks;
  window.WM.ZONES = ZONES;
})();
