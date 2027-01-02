/* IRON FIST v1.4 — tutorial.js : 10-second hands-on TUTORIAL mode (4 steps).
 *   1) MOVE       — walk forward and back
 *   2) BACK GUARD — block the dummy's telegraphed punch (hold Back or press Guard)
 *   3) LIGHT/HEAVY— land a light or heavy strike on the dummy
 *   4) SPECIAL    — fire the character's special move (LIN WEI: 연환장 Chain Palm Burst)
 * The dummy opponent is driven frame-by-frame here (controlType 'tutorial'); nothing in the normal
 * 1P/2P match flow changes. Any step success → short chime + badge, auto-advance; SKIP is always shown.
 */
(function () {
  'use strict';
  const IF = window.IF;
  const TOTAL = 4;
  const SETTLE_FRAMES = 54;    // ~0.9s success badge before the next step
  const COMPLETE_FRAMES = 120; // ~2s "tutorial complete" before returning to the title

  class Tutorial {
    constructor(game, ui, i18n) {
      this.game = game; this.ui = ui; this.i18n = i18n;
      this.active = false;
      this.step = 0;
      this.phase = 'idle';   // idle | step | success | complete
      this.doneT = 0;
      this.cool = 0;
      this.movedF = 0; this.movedB = 0;
      this.timer = 0;
      this.prevMode = null;
      this.lastBadge = '';
    }

    info() {
      return { active: this.active, step: this.step, phase: this.phase, doneT: this.doneT, total: TOTAL,
        movedF: this.movedF, movedB: this.movedB, timer: this.timer };
    }

    /* ------------------------------------------------------------ lifecycle */
    start(p1, p2) {
      const g = this.game;
      this.prevMode = g.cfg.mode;
      this.active = true; this.step = 0; this.phase = 'step'; this.doneT = 0; this.timer = 0;
      g.cfg.p1 = p1; g.cfg.p2 = p2 || (p1 === 'jin' ? 'kai' : 'jin');
      g.cfg.mode = '1p';
      g.startTutorial();
      this.enterStep(0);
    }

    /** Stop the tutorial and restore whatever mode the title had selected (no title navigation here). */
    abort() {
      if (!this.active) return;
      this.active = false; this.phase = 'idle'; this.doneT = 0;
      const g = this.game;
      if (this.prevMode) { g.cfg.mode = this.prevMode; this.prevMode = null; }
      g.paused = false;
      this.ui.onTutorialChange();
    }

    /** Leave the tutorial and go back to the title screen (SKIP button / completion / Esc). */
    finish() {
      this.abort();
      this.ui.toTitle();
    }

    enterStep(i) {
      const g = this.game, a = g.fighters[0], b = g.fighters[1], c = g.worldW / 2;
      this.step = i; this.phase = 'step'; this.doneT = 0; this.cool = 46; this.timer = 0; this.movedF = 0; this.movedB = 0;
      const place = (f, x, facing) => {
        f.x = x; f.y = 0; f.vx = 0; f.vy = 0; f.facing = facing; f.state = 'idle'; f.stateFrame = 0;
        f.hp = f.maxHp; f.stun = 0; f.blockstun = 0; f.guarding = false; f.holdingBack = false;
        f.atk = null; f.atkFrame = 0; f.hitDone = false; f.connected = false; f.spawned = false; f.ex = false; f.atkPower = 1;
        f.airAttackUsed = false; f.airAtkFrame = 0; f.airHitDone = false;
        f.dashTimer = 0; f.comboCount = 0; f.comboTimer = 0; f.buffered = null; f.bufferFrames = 0; f.walkDir = 0;
        f.flash = 0; f.koTime = 0; f.lastInput = IF.emptySnap();
      };
      // step layouts: 1) room to walk both ways  2) dummy's punch reaches P1  3) P1's punch reaches dummy  4) room to fire
      const layout = [[c - 250, c + 40], [c - 96, c + 12], [c - 86, c + 16], [c - 210, c + 60]][i];
      place(a, layout[0], 1); place(b, layout[1], -1);
      a.super = (i === 3) ? Math.max(a.super, 60) : 0;
      b.super = 0;
      g.projectiles = []; g.fx = []; g.rings = []; g.hitstop = 0; g.slowmo = 0; g.darkAlpha = 0; g.flashAlpha = 0;
      this.ui.onTutorialChange();
    }

    /* ------------------------------------------------------------ dummy input (step 2) */
    dummyInput(frame) {
      const s = IF.emptySnap();
      if (!this.active || this.step !== 1 || this.phase !== 'step') return s;
      const g = this.game, me = g.fighters[1], opp = g.fighters[0];
      if (me.state === 'idle' || me.state === 'walk') {
        const dist = Math.abs(opp.x - me.x);
        const dir = opp.x < me.x ? -1 : 1;
        if (dist > 104) { if (dir < 0) s.left = true; else s.right = true; }
        else if (this.cool <= 0) { s.light = true; this.cool = 92; }
      }
      return s;
    }

    /* ------------------------------------------------------------ per-frame */
    update() {
      if (!this.active) return;
      const g = this.game, a = g.fighters[0];
      if (this.phase === 'success') {
        this.doneT++;
        if (this.doneT >= SETTLE_FRAMES) {
          if (this.step + 1 >= TOTAL) this.complete();
          else this.enterStep(this.step + 1);
        }
        return;
      }
      if (this.phase === 'complete') {
        this.doneT++;
        if (this.doneT >= COMPLETE_FRAMES) this.finish();
        return;
      }
      if (this.phase !== 'step') return;
      this.timer++;
      if (this.cool > 0) this.cool--;
      if (this.step === 0) {
        if (a.state === 'walk') {
          if (a.walkDir === a.facing) this.movedF++;
          else if (a.walkDir === -a.facing) this.movedB++;
        }
        if (this.movedF >= 9 && this.movedB >= 9) this.succeed();
      }
    }

    /** game.js events: 'block' (def, att, spec) · 'hit' (def, att, spec) · 'special' (owner) */
    event(kind, x, y, spec) {
      if (!this.active || this.phase !== 'step') return;
      if (kind === 'block' && this.step === 1) {
        if (x && x.index === 0 && y && y.index === 1) this.succeed();
      } else if (kind === 'hit' && this.step === 2) {
        if (y && y.index === 0 && x && x.index === 1 && spec && (spec.kind === 'light' || spec.kind === 'heavy')) this.succeed();
      } else if (kind === 'special' && this.step === 3) {
        if (x && x.index === 0) this.succeed();
      }
    }

    succeed() {
      if (this.phase !== 'step') return;
      this.phase = 'success'; this.doneT = 0;
      const last = (this.step + 1 >= TOTAL);
      this.lastBadge = this.i18n.t(last ? 'tutComplete' : 'tutSuccess');
      try { this.game.audio.play('sfx-super', { vol: 0.38, rate: 1.3 }); } catch (e) {}
      this.ui.flashTutorialBadge(this.lastBadge, last);
      this.ui.onTutorialChange();
    }

    complete() {
      this.phase = 'complete'; this.doneT = 0;
      this.ui.onTutorialChange();
    }
  }

  IF.Tutorial = Tutorial;
  IF.TUTORIAL_STEPS = TOTAL;
})();
