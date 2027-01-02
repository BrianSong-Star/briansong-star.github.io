/* WORLD MARTIAL ARTS : LEGACY — ai.js
 * Local CPU opponent (Article 14 — no paid AI API). Selectable personality archetypes + difficulty.
 * The AI only reacts to what the opponent has ALREADY done (reaction delay >= AI.react frames after
 * opp.attackStart) — it never reads future inputs. It also adapts to repeated player behaviour.
 */
(function () {
  'use strict';

  const ARCHETYPES = {
    agg:       { ko: '공격형', en: 'Aggressive', aggr: 0.80, block: 0.34, combo: 0.58, special: 0.50, dash: 0.30, grab: 0.14, dodge: 0.10, antiAir: 0.50, spacing: 0.22 },
    defensive: { ko: '방어형', en: 'Defensive',  aggr: 0.34, block: 0.80, combo: 0.36, special: 0.34, dash: 0.12, grab: 0.24, dodge: 0.20, antiAir: 0.62, spacing: 0.60 },
    counter:   { ko: '카운터형', en: 'Counter',  aggr: 0.46, block: 0.70, combo: 0.60, special: 0.40, dash: 0.18, grab: 0.22, dodge: 0.34, antiAir: 0.72, spacing: 0.46 },
    pressure:  { ko: '압박형', en: 'Pressure',   aggr: 0.86, block: 0.40, combo: 0.70, special: 0.46, dash: 0.42, grab: 0.30, dodge: 0.14, antiAir: 0.50, spacing: 0.20 },
    grappler:  { ko: '잡기형', en: 'Grappler',   aggr: 0.56, block: 0.56, combo: 0.46, special: 0.24, dash: 0.20, grab: 0.64, dodge: 0.18, antiAir: 0.40, spacing: 0.30 }
  };
  const DIFFICULTY = {
    easy:   { react: 24, blockMul: 0.55, dmgMul: 0.86, mistake: 0.34, idle: 1.25 },
    normal: { react: 15, blockMul: 1.00, dmgMul: 1.00, mistake: 0.15, idle: 1.00 },
    hard:   { react: 9,  blockMul: 1.32, dmgMul: 1.12, mistake: 0.05, idle: 0.80 }
  };

  function rnd(a, b) { return a + Math.random() * (b - a); }

  // v1.2: the CPU obeys the exact same fair special rules as the player — never below 50% meter, 100% = EX.
  const SPECIAL_MIN = (window.WM && window.WM.ATTACKS && window.WM.ATTACKS.special && window.WM.ATTACKS.special.cost) || 50;
  const SPECIAL_EX = (window.WM && window.WM.ATTACKS && window.WM.ATTACKS.special && window.WM.ATTACKS.special.costEX) || 100;
  const SPECIAL_STAMINA = (window.WM && window.WM.ATTACKS && window.WM.ATTACKS.special && window.WM.ATTACKS.special.stamina) || 22;

  class AIController {
    constructor(me, opp, difficulty, archetype) {
      this.me = me; this.opp = opp;
      this.setDifficulty(difficulty || 'normal');
      this.setArchetype(archetype || 'pressure');
      this.plan = []; this.reactCooldown = 30; this.lastDecide = -999; this.label = 'idle';
      // behaviour analysis (Article 14 — adapts to repeated player actions)
      this.sample = { attack: 0, guard: 0, grab: 0, back: 0, total: 0 };
      this.adapt = { grabBias: 0, dodgeBias: 0, blockBias: 0, aggrBias: 0 };
      this.lastOppState = '';
      this.adaptTimer = 0;
    }
    setDifficulty(d) { this.difficulty = DIFFICULTY[d] ? d : 'normal'; this.diff = DIFFICULTY[this.difficulty]; }
    setArchetype(a) { this.archetype = ARCHETYPES[a] ? a : 'pressure'; this.arch = ARCHETYPES[this.archetype]; }
    resetRound() { this.plan = []; this.reactCooldown = 35; this.label = 'reset'; this.sample = { attack: 0, guard: 0, grab: 0, back: 0, total: 0 }; this.adapt = { grabBias: 0, dodgeBias: 0, blockBias: 0, aggrBias: 0 }; }

    push(inp, frames) { this.plan.push({ in: inp, f: frames }); }
    clearPlan() { this.plan.length = 0; }

    observe(frame) {
      const opp = this.opp;
      const s = opp.state + '|' + (opp.atk || '');
      if (opp.state !== this.lastOppState) {
        this.lastOppState = opp.state;
        if (opp.state === 'attack' || opp.state === 'grab') this.sample.attack++;
        else if (opp.state === 'guard' || opp.state === 'crouch') this.sample.guard++;
        else if (opp.state === 'throw') this.sample.grab++;
        else if (opp.state === 'walk' && opp.walkDir !== opp.facing) this.sample.back++;
        if (opp.state !== 'idle') this.sample.total++;
      }
      if (this.sample.total > 140) {
        const t = this.adapt;
        t.grabBias = this.sample.guard / this.sample.total > 0.34 ? 0.30 : 0;       // turtles get thrown
        t.dodgeBias = this.sample.attack / this.sample.total > 0.5 ? 0.16 : 0;      // rushdown gets side-stepped
        t.blockBias = this.sample.attack / this.sample.total > 0.38 ? 0.10 : 0;
        t.aggrBias = this.sample.back / this.sample.total > 0.25 ? 0.12 : 0;        // retreating gets pressured
        if (frame - this.adaptTimer > 240) {
          this.adaptTimer = frame;
          this.sample = { attack: 0, guard: 0, grab: 0, back: 0, total: 0 };
        }
      }
    }

    poll(frame, game) {
      const me = this.me, opp = this.opp, A = this.arch, D = this.diff;
      const dist = Math.abs(opp.x - me.x);
      const toward = opp.x >= me.x ? 'right' : 'left';
      const away = toward === 'right' ? 'left' : 'right';
      this.observe(frame);
      if (this.reactCooldown > 0) this.reactCooldown--;

      const blockP = Math.min(0.95, A.block * D.blockMul + this.adapt.blockBias);
      const grabP = Math.min(0.9, A.grab + this.adapt.grabBias);
      const dodgeP = Math.min(0.8, A.dodge + this.adapt.dodgeBias);
      const aggr = Math.min(0.95, A.aggr + this.adapt.aggrBias);
      const mistake = D.mistake;

      // ---- reflexes (only while neutral so the AI never cancels its own attack) ----
      if (me.isNeutral() && this.reactCooldown <= 0 && game.state === 'fight') {
        const proj = game.projectiles.find(p => p.owner !== me && ((p.vx > 0 && p.x < me.x && me.x - p.x < 320) || (p.vx < 0 && p.x > me.x && p.x - me.x < 320)));
        if (proj) {
          this.reactCooldown = 14;
          const r = Math.random();
          if (r < blockP + 0.15) { this.clearPlan(); this.push({ guard: true }, 22); this.label = 'blockProj'; }
          else if (r < blockP + 0.35 && Math.abs(proj.x - me.x) > 130) { this.clearPlan(); this.push({ up: true }, 1); this.push({ [toward]: true }, 18); this.label = 'jumpProj'; }
          else if (r < blockP + 0.35 + dodgeP) { this.clearPlan(); this.push({ dash: away }, 1); this.label = 'dodgeProj'; }
          else { this.clearPlan(); this.push({ [toward]: true }, 8); this.label = 'advanceProj'; }
        } else if (opp.state === 'attack' && (frame - opp.attackStart) >= D.react && dist < (opp.atk === 'special' ? 420 : 260)) {
          this.reactCooldown = 12 + Math.floor(Math.random() * 8);
          const r = Math.random();
          if (r < blockP) { this.clearPlan(); this.push({ guard: true }, 20); this.label = 'block'; }
          else if (r < blockP + dodgeP) { this.clearPlan(); this.push({ dash: away }, 1); this.label = 'dodge'; }
          else if (r < blockP + dodgeP + A.combo * 0.3 && dist < 130) { this.clearPlan(); this.push({ light: true }, 1); this.push({}, 7); this.label = 'pokeTrade'; }
          else if (r > 1 - mistake * 0.5) { this.label = 'hesitate'; }
        } else if (opp.state === 'grab' && (frame - opp.attackStart) >= D.react && dist < 120) {
          this.clearPlan(); this.push({ dash: away }, 1); this.reactCooldown = 16; this.label = 'evadeGrab';
        }
      }
      // anti-air
      if (me.isNeutral() && this.reactCooldown <= 0 && opp.state === 'jump' && opp.y > 30 && dist < 200 && Math.random() < A.antiAir * 0.3) {
        this.clearPlan(); this.push({ heavy: true }, 1); this.push({}, 14); this.reactCooldown = 16; this.label = 'antiair';
      }

      if (!this.plan.length) this.decide(frame, game, dist, toward, away, { aggr, blockP, grabP, dodgeP });

      const snap = window.WM.emptySnap();
      const step = this.plan[0];
      if (step) {
        const inp = step.in;
        snap.left = !!inp.left; snap.right = !!inp.right; snap.up = !!inp.up; snap.down = !!inp.down;
        snap.light = !!inp.light; snap.heavy = !!inp.heavy; snap.guard = !!inp.guard; snap.grab = !!inp.grab; snap.special = !!inp.special;
        if (inp.dash) snap[inp.dash === 'left' ? 'dashL' : 'dashR'] = true;
        step.f--;
        if (step.f <= 0) this.plan.shift();
      }
      return snap;
    }

    decide(frame, game, dist, toward, away, P) {
      const me = this.me, A = this.arch, D = this.diff;
      const r = Math.random();
      const idleMul = D.idle;
      this.lastDecide = frame;
      const canHeavy = me.stamina >= 16, canGrab = me.stamina >= 14, canSpecial = me.stamina >= SPECIAL_STAMINA && me.specialCd <= 0, canDodge = me.stamina >= 20;
      const spMin = SPECIAL_MIN, spEx = SPECIAL_EX;

      // far away: close the gap, zone with special projectile
      if (dist > 265) {
        if (canSpecial && me.super >= spMin && me.super < spEx && r < A.special * 0.75) { this.push({ special: true }, 1); this.push({}, 24); this.label = 'zone'; }
        else if (r < A.special * 0.75 + 0.10 + A.spacing * 0.25) { this.push({ [toward]: true, up: true }, 1); this.push({ [toward]: true }, 20); this.push({ heavy: true }, 1); this.push({}, 26); this.label = 'jumpin'; }
        else if (r < 0.85 && Math.random() < A.dash) { this.push({ dash: toward }, 1); this.push({}, 14); this.label = 'dash'; }
        else if (Math.random() < P.aggr + 0.1) { this.push({ [toward]: true }, rnd(14, 26) * idleMul); this.label = 'advance'; }
        else { this.push({}, rnd(8, 16) * idleMul); this.label = 'wait'; }
        return;
      }
      // mid range
      if (dist > 150) {
        if (canSpecial && me.super >= spEx && r < 0.5) { this.push({ special: true }, 1); this.push({}, 26); this.label = 'ex'; }
        else if (canSpecial && me.super >= spMin && r < A.special) { this.push({ special: true }, 1); this.push({}, 22); this.label = 'special'; }
        else if (r < A.special + A.dash) { this.push({ dash: toward }, 1); this.push({}, 12); this.label = 'dashin'; }
        else if (r < A.special + A.dash + 0.36) { this.push({ [toward]: true }, rnd(8, 16) * idleMul); this.label = 'stepin'; }
        else if (r < A.special + A.dash + 0.36 + A.spacing * 0.3) { this.push({ [away]: true }, rnd(8, 14)); this.label = 'space'; }
        else { this.push({ guard: true }, rnd(6, 14)); this.label = 'turtle'; }
        this.push({}, rnd(2, 6));
        return;
      }
      // close range
      if (canGrab && Math.random() < P.grabP * 0.6) {
        this.push({ grab: true }, 1); this.push({}, 30); this.label = 'grab'; return;
      }
      if (canSpecial && me.super >= spEx && r < A.special * 0.85) { this.push({ special: true }, 1); this.push({}, 26); this.label = 'ex'; return; }
      const chain = r < A.combo;
      if (chain) {
        this.push({ light: true }, 1); this.push({}, 6);
        if (canHeavy) { this.push({ heavy: true }, 1); this.push({}, 11); }
        if (canSpecial && me.super >= spMin) { this.push({ special: true }, 1); this.push({}, 14); }
        this.push({}, rnd(3, 7) * idleMul);
        this.label = 'chain';
      } else if (canHeavy && r < A.combo + 0.16) {
        this.push({ heavy: true }, 1); this.push({}, 16); this.push({}, rnd(2, 6)); this.label = 'heavy';
      } else if (canSpecial && r < A.combo + 0.32 && me.super >= spMin) {
        this.push({ special: true }, 1); this.push({}, 20); this.label = 'special';
      } else if (r < A.combo + 0.50) {
        this.push({ light: true }, 1); this.push({}, 8); this.push({}, rnd(2, 5)); this.label = 'jab';
      } else if (r < A.combo + 0.70) {
        this.push({ [away]: true }, rnd(10, 18) * idleMul); this.label = 'backoff';
      } else {
        this.push({ guard: true }, rnd(10, 20)); this.label = 'guard';
      }
    }
  }

  /** Training dummy (Article 11 training mode): stands still, sometimes guards, regenerates HP. */
  class DummyController {
    constructor(me) { this.me = me; this.guardCycle = 0; this.label = 'dummy'; }
    resetRound() { this.guardCycle = 0; }
    poll(frame, game) {
      const s = window.WM.emptySnap();
      this.guardCycle = (this.guardCycle + 1) % 240;
      if (game.cfg.dummyGuard && this.guardCycle > 150) s.guard = true;
      if (this.me.hp < this.me.maxHp) this.me.hp = Math.min(this.me.maxHp, this.me.hp + 0.35);
      return s;
    }
  }

  window.WM = window.WM || {};
  window.WM.AIController = AIController;
  window.WM.DummyController = DummyController;
  window.WM.ARCHETYPES = ARCHETYPES;
  window.WM.DIFFICULTY = DIFFICULTY;
})();
