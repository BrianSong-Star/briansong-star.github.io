/* IRON FIST — ai.js : smart CPU opponent (spaces, guards, pokes, chains light→heavy→special, anti-airs, uses EX). */
(function () {
  'use strict';
  const PARAMS = {
    easy: { react: 22, block: 0.18, aggr: 0.42, combo: 0.20, special: 0.18, dash: 0.06, antiAir: 0.20, jump: 0.06 },
    normal: { react: 15, block: 0.52, aggr: 0.64, combo: 0.55, special: 0.46, dash: 0.28, antiAir: 0.50, jump: 0.12 },
    hard: { react: 9, block: 0.84, aggr: 0.82, combo: 0.88, special: 0.72, dash: 0.48, antiAir: 0.82, jump: 0.16 }
  };

  function rnd(a, b) { return a + Math.random() * (b - a); }

  class AIController {
    constructor(me, opp, difficulty) {
      this.me = me; this.opp = opp; this.setDifficulty(difficulty || 'normal');
      this.plan = []; this.reactCooldown = 30; this.lastDecide = -999;
      this.label = 'idle';
    }
    setDifficulty(d) { this.difficulty = PARAMS[d] ? d : 'normal'; this.params = PARAMS[this.difficulty]; }
    resetRound() { this.plan = []; this.reactCooldown = 35; this.label = 'reset'; }

    push(inp, frames) { this.plan.push({ in: inp, f: frames }); }
    clearPlan() { this.plan.length = 0; }

    poll(frame, game) {
      const me = this.me, opp = this.opp, P = this.params;
      const dist = Math.abs(opp.x - me.x);
      const toward = opp.x >= me.x ? 'right' : 'left';
      const away = toward === 'right' ? 'left' : 'right';

      if (this.reactCooldown > 0) this.reactCooldown--;

      // ---- reflexes (only while neutral so we never cancel our own attack) ----
      if (me.isNeutral() && this.reactCooldown <= 0 && game.state === 'fight') {
        // incoming projectile
        const proj = game.projectiles.find(p => p.owner !== me && ((p.vx > 0 && p.x < me.x && me.x - p.x < 300) || (p.vx < 0 && p.x > me.x && p.x - me.x < 300)));
        if (proj) {
          this.reactCooldown = 14;
          const r = Math.random();
          if (r < P.block + 0.15) { this.clearPlan(); this.push({ guard: true }, 20); this.label = 'blockProj'; }
          else if (r < P.block + 0.35 && Math.abs(proj.x - me.x) > 120) { this.clearPlan(); this.push({ up: true }, 1); this.push({ [toward]: true }, 18); this.label = 'jumpProj'; }
          else { this.clearPlan(); this.push({ [toward]: true }, 8); this.label = 'dashProj'; }
        } else if (opp.state === 'attack' && (frame - opp.attackStart) >= P.react && dist < (opp.atk === 'special' ? 400 : 250)) {
          // opponent attack started and we have reacted
          this.reactCooldown = 12 + Math.floor(Math.random() * 8);
          const r = Math.random();
          if (r < P.block) { this.clearPlan(); this.push({ guard: true }, 18); this.label = 'block'; }
          else if (r < P.block + P.combo * 0.35 && dist < 130) { this.clearPlan(); this.push({ light: true }, 1); this.push({}, 7); this.label = 'pokeTrade'; }
        }
      }
      // anti-air
      if (me.isNeutral() && this.reactCooldown <= 0 && opp.state === 'jump' && opp.y > 30 && dist < 195 && Math.random() < P.antiAir * 0.3) {
        this.clearPlan(); this.push({ heavy: true }, 1); this.push({}, 14); this.reactCooldown = 16; this.label = 'antiair';
      }

      if (!this.plan.length) this.decide(frame, game, dist, toward, away);

      const snap = window.IF.emptySnap();
      const step = this.plan[0];
      if (step) {
        const inp = step.in;
        snap.left = !!inp.left; snap.right = !!inp.right; snap.up = !!inp.up; snap.down = !!inp.down;
        snap.light = !!inp.light; snap.heavy = !!inp.heavy; snap.guard = !!inp.guard; snap.special = !!inp.special;
        if (inp.dash) snap[inp.dash === 'left' ? 'dashL' : 'dashR'] = true;
        step.f--;
        if (step.f <= 0) this.plan.shift();
      }
      return snap;
    }

    decide(frame, game, dist, toward, away) {
      const P = this.params, me = this.me;
      const r = Math.random();
      this.lastDecide = frame;
      // far away: close the gap, zone with fireballs
      if (dist > 265) {
        if (me.super >= 25 && r < P.special * 0.75) { this.push({ special: true }, 1); this.push({}, 24); this.label = 'zone'; }
        else if (r < P.special * 0.75 + 0.12 + P.jump * 0.5) { this.push({ [toward]: true, up: true }, 1); this.push({ [toward]: true }, 20); this.push({ heavy: true }, 1); this.push({}, 26); this.label = 'jumpin'; }
        else if (r < 0.85 && Math.random() < P.dash) { this.push({ dash: toward }, 1); this.push({}, 14); this.label = 'dash'; }
        else if (Math.random() < P.aggr + 0.08) { this.push({ [toward]: true }, rnd(14, 26)); this.label = 'advance'; }
        else { this.push({}, rnd(8, 16)); this.label = 'wait'; }
        return;
      }
      // mid range: walk in, poke, fireball, retreat
      if (dist > 150) {
        if (me.super >= 100 && r < 0.55) { this.push({ special: true }, 1); this.push({}, 26); this.label = 'ex'; }
        else if (me.super >= 25 && r < P.special) { this.push({ special: true }, 1); this.push({}, 22); this.label = 'fireball'; }
        else if (r < P.special + P.dash) { this.push({ dash: toward }, 1); this.push({}, 12); this.label = 'dashin'; }
        else if (r < P.special + P.dash + 0.34) { this.push({ [toward]: true }, rnd(8, 16)); this.label = 'stepin'; }
        else if (r < P.special + P.dash + 0.5) { this.push({ [away]: true }, rnd(8, 14)); this.label = 'space'; }
        else { this.push({ guard: true }, rnd(6, 14)); this.label = 'turtle'; }
        this.push({}, rnd(2, 6));
        return;
      }
      // close range
      if (me.super >= 100 && r < P.special * 0.85) { this.push({ special: true }, 1); this.push({}, 26); this.label = 'ex'; return; }
      const chain = r < P.combo;
      if (chain) {
        this.push({ light: true }, 1); this.push({}, 6);
        this.push({ heavy: true }, 1); this.push({}, 11);
        if (me.super >= 25) { this.push({ special: true }, 1); this.push({}, 14); }
        this.push({}, rnd(3, 7));
        this.label = 'chain';
      } else if (r < P.combo + 0.16) {
        this.push({ heavy: true }, 1); this.push({}, 16); this.push({}, rnd(2, 6)); this.label = 'heavy';
      } else if (r < P.combo + 0.34 && me.super >= 25) {
        this.push({ special: true }, 1); this.push({}, 20); this.label = 'fireball';
      } else if (r < P.combo + 0.52) {
        this.push({ light: true }, 1); this.push({}, 8); this.push({}, rnd(2, 5)); this.label = 'jab';
      } else if (r < P.combo + 0.72) {
        this.push({ [away]: true }, rnd(10, 18)); this.label = 'backoff';
      } else {
        this.push({ guard: true }, rnd(10, 20)); this.label = 'guard';
      }
    }
  }

  window.IF = window.IF || {};
  window.IF.AIController = AIController;
  window.IF.AI_PARAMS = PARAMS;
})();
