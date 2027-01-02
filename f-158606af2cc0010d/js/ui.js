/* IRON FIST — ui.js : DOM UI (title, selection, HUD, announcements, touch controls, result, rotate hint, i18n). */
(function () {
  'use strict';
  const IF = window.IF;
  const I18N = IF.I18N;

  // v1.4 — 3-fighter roster: P1 picks a card, P2 gets that character's rival.
  const RIVAL = { jin: 'kai', kai: 'jin', linwei: 'jin' };
  // v1.4 — MOVE LIST card content (i18n keys per character)
  const MOVE_LIST = {
    jin: { nameKey: 'jinName', en: 'JIN', style: 'mlJinStyle', combos: ['mlJinC1', 'mlJinC2', 'mlJinC3'] },
    kai: { nameKey: 'kaiName', en: 'KAI', style: 'mlKaiStyle', combos: ['mlKaiC1', 'mlKaiC2', 'mlKaiC3'] },
    linwei: { nameKey: 'linweiName', en: 'LIN WEI', style: 'mlLinStyle', combos: ['mlLinC1', 'mlLinC2', 'mlLinC3'] }
  };
  const ML_CTRL = ['mlCtrl1', 'mlCtrl2', 'mlCtrl3', 'mlCtrl4', 'mlCtrl5'];
  const TUT_STEPS = [['tut1Title', 'tut1Desc'], ['tut2Title', 'tut2Desc'], ['tut3Title', 'tut3Desc'], ['tut4Title', 'tut4Desc']];

  class UI {
    constructor(game, audio, adapter) {
      this.game = game; this.audio = audio; this.adapter = adapter;
      this.trail = [{ pct: 100, prev: 100, hold: 0 }, { pct: 100, prev: 100, hold: 0 }];
      this._annT = null; this._resT = null; this.lastResult = null;
      this.touchMode = false;
      this.moveListOpen = false; this.moveListWho = 'jin';
      this.tutorial = (IF.Tutorial ? new IF.Tutorial(game, this, I18N) : null);
      if (this.tutorial) game.tutorial = this.tutorial;
      this.vp = null; this._vpReady = false;
      // forced landscape (90° rotated stage) — user preference persisted; only active while the
      // physical viewport is portrait (W < H) so a real landscape device never double-rotates.
      this.forcePref = false;
      try { this.forcePref = localStorage.getItem('ironfist_force_landscape') === '1'; } catch (e) {}
      this.forced = false; this.physPortrait = false; this.rotateDeg = 0;
      this.eff = { w: 0, h: 0 };
      this.cacheEls();
      this.bindTitle();
      this.bindHudButtons();
      this.bindMoveList();
      this.bindTutorial();
      this.bindTouch();
      this.bindGlobal();
      this.bindHooks();
      I18N.apply();
      this.updateFootHint();
      this.applyLang();
      this.setupViewport();
    }

    $(id) { return document.getElementById(id); }

    cacheEls() {
      const ids = ['app', 'title', 'hud', 'touch', 'announce', 'result', 'resBanner', 'resSub', 'rematchBtn', 'toTitleBtn', 'loading', 'loadBar',
        'startBtn', 'langBtn', 'muteBtn', 'rotateHint', 'rotateClose', 'rotateForceBtn', 'rotToolBtn', 'rotHudBtn', 'rotResultBtn', 'rhText', 'timer', 'roundTag',
        'p1Hp', 'p1Trail', 'p1Super', 'p1Combo', 'p1Pips', 'p1Portrait', 'p1Name',
        'p2Hp', 'p2Trail', 'p2Super', 'p2Combo', 'p2Pips', 'p2Portrait', 'p2Name',
        'dpad', 'actions', 'modeSeg', 'diffSeg', 'stageSeg', 'diffRow',
        'tutorial', 'tutNum', 'tutTitle', 'tutDesc', 'tutDots', 'tutSkip', 'tutBadge',
        'movelist', 'mlPortrait', 'mlName', 'mlEn', 'mlStyle', 'mlCombos', 'mlControls', 'mlClose',
        'tutorialBtn', 'moveListBtn', 'mlHudBtn'];
      this.el = {};
      for (const id of ids) this.el[id] = this.$(id);
      this.el.fcards = Array.from(document.querySelectorAll('.fcard'));
      this.el.dpCells = { up: document.querySelector('.dp-up'), down: document.querySelector('.dp-down'), left: document.querySelector('.dp-left'), right: document.querySelector('.dp-right') };
      this.el.abtns = Array.from(document.querySelectorAll('.abtn'));
      this.el.btnSpecial = document.querySelector('.abtn[data-btn="special"]');
    }

    /* ---------------- title screen ---------------- */
    bindTitle() {
      const g = this.game;
      this.el.fcards.forEach(card => {
        card.addEventListener('click', () => {
          const who = card.dataset.fighter;
          if (g.cfg.p1 === who && g.state === 'menu') return;
          g.cfg.p1 = who; g.cfg.p2 = RIVAL[who] || (who === 'jin' ? 'kai' : 'jin');
          this.el.fcards.forEach(c => c.classList.toggle('selected', c.dataset.fighter === g.cfg.p1));
          g.applyConfig({ p1: g.cfg.p1, p2: g.cfg.p2 });
          if (this.moveListOpen) { this.moveListWho = g.cfg.p1; this.renderMoveList(g.cfg.p1); }
        });
      });
      const segBind = (seg, key, cb) => {
        if (!seg) return;
        Array.from(seg.querySelectorAll('button')).forEach(btn => {
          btn.addEventListener('click', () => {
            Array.from(seg.querySelectorAll('button')).forEach(b => b.classList.toggle('on', b === btn));
            g.cfg[key] = btn.dataset[key === 'mode' ? 'mode' : (key === 'difficulty' ? 'diff' : 'stage')];
            if (cb) cb();
          });
        });
      };
      segBind(this.el.modeSeg, 'mode', () => {
        document.body.classList.toggle('mode-2p', g.cfg.mode === '2p');
        this.el.diffRow.style.opacity = g.cfg.mode === '2p' ? '0.45' : '1';
        g.applyConfig({ mode: g.cfg.mode });
        this.updateFootHint();
        this.fitTitle();
      });
      segBind(this.el.diffSeg, 'difficulty', () => g.applyConfig({ difficulty: g.cfg.difficulty }));
      segBind(this.el.stageSeg, 'stage', () => g.applyConfig({ stage: g.cfg.stage }));

      this.el.startBtn.addEventListener('click', () => { if (!this.el.startBtn.disabled) this.startMatch(); });
      this.el.langBtn.addEventListener('click', () => { I18N.toggle(); });
      this.el.muteBtn.addEventListener('click', () => { this.audio.toggleMute(); this.updateMuteUi(); });
      this.el.rematchBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.audio.unlock(); this.startMatch(); });
      this.el.toTitleBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.toTitle(); });
      if (this.el.tutorialBtn) this.el.tutorialBtn.addEventListener('click', () => this.startTutorial());
      if (this.el.moveListBtn) this.el.moveListBtn.addEventListener('click', () => this.openMoveList());
      this.el.rotateClose.addEventListener('click', () => {
        try { localStorage.setItem('ironfist_hint_dismissed', '1'); } catch (e) {}
        this.el.rotateHint.classList.add('hidden');
      });
      // forced-landscape toggle: title pill button, title utility chip, in-match HUD button, result overlay button
      const onRotTap = (e) => { if (e) { e.preventDefault(); e.stopPropagation(); } this.toggleForceLandscape(); };
      ['rotToolBtn', 'rotateForceBtn', 'rotHudBtn', 'rotResultBtn'].forEach(id => {
        if (this.el[id]) this.el[id].addEventListener('click', onRotTap);
      });
    }

    bindHudButtons() { /* reserved for future pause button */ }

    /* ---------------- v1.4 MOVE LIST overlay ---------------- */
    bindMoveList() {
      if (this.el.mlHudBtn) this.el.mlHudBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.openMoveList(); });
      if (this.el.mlClose) this.el.mlClose.addEventListener('click', () => this.closeMoveList());
      if (this.el.movelist) this.el.movelist.addEventListener('click', (e) => { if (e.target === this.el.movelist) this.closeMoveList(); });
    }

    renderMoveList(who) {
      const info = MOVE_LIST[who] || MOVE_LIST.jin;
      if (!this.el.movelist) return;
      this.el.movelist.setAttribute('data-fighter', who);
      this.el.mlPortrait.src = 'assets/portraits/' + who + '.jpg';
      this.el.mlName.textContent = I18N.t(info.nameKey);
      this.el.mlEn.textContent = info.en;
      this.el.mlStyle.textContent = I18N.t(info.style);
      this.el.mlCombos.innerHTML = '';
      info.combos.forEach(k => { const li = document.createElement('li'); li.textContent = I18N.t(k); this.el.mlCombos.appendChild(li); });
      this.el.mlControls.innerHTML = '';
      ML_CTRL.forEach(k => { const li = document.createElement('li'); li.textContent = I18N.t(k); this.el.mlControls.appendChild(li); });
    }

    openMoveList() {
      if (!this.el.movelist) return;
      let who = this.game.cfg.p1;
      const inMatch = document.body.classList.contains('in-match') && this.game.fighters.length === 2;
      if (inMatch) who = this.game.fighters[0].id;
      this.moveListWho = who;
      this.renderMoveList(who);
      this.el.movelist.classList.remove('hidden');
      this.moveListOpen = true;
      if (inMatch) { this.game.paused = true; document.body.classList.add('ml-paused'); }
    }

    closeMoveList() {
      if (this.el.movelist && this.moveListOpen) this.el.movelist.classList.add('hidden');
      this.moveListOpen = false;
      this.game.paused = false;
      document.body.classList.remove('ml-paused');
    }

    /* ---------------- v1.4 10-second tutorial ---------------- */
    bindTutorial() {
      if (this.el.tutSkip) this.el.tutSkip.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (this.tutorial) this.tutorial.finish(); });
    }

    startTutorial() {
      if (!this.tutorial || this.el.startBtn.disabled) return;
      this.audio.unlock(); this.audio.startBgm();
      clearTimeout(this._resT);
      this.closeMoveList();
      this.el.title.classList.add('hidden'); this.el.result.classList.add('hidden'); this.clearAnnounce();
      document.body.classList.add('in-match');
      this.tutorial.start(this.game.cfg.p1, this.game.cfg.p2);
    }

    onTutorialChange() {
      const t = this.tutorial;
      const on = !!(t && t.active);
      document.body.classList.toggle('tutorial-on', on);
      if (this.el.tutorial) this.el.tutorial.classList.toggle('hidden', !on);
      if (!on) return;
      const step = Math.max(0, Math.min(3, t.step));
      this.el.tutNum.textContent = (step + 1) + ' / ' + IF.TUTORIAL_STEPS;
      const pair = TUT_STEPS[step];
      this.el.tutTitle.textContent = I18N.t(pair[0]);
      const descKey = (step === 3 && this.game.cfg.p1 === 'linwei') ? 'tut4DescLin' : pair[1];
      this.el.tutDesc.textContent = I18N.t(descKey);
      if (this.el.tutDots) {
        const dots = this.el.tutDots.children;
        for (let i = 0; i < dots.length; i++) {
          dots[i].classList.toggle('done', i < step || (i === step && t.phase !== 'step'));
          dots[i].classList.toggle('cur', i === step && t.phase === 'step');
        }
      }
      if (t.phase === 'complete') this.flashTutorialBadge(I18N.t('tutComplete'), true);
    }

    flashTutorialBadge(text, big) {
      const b = this.el.tutBadge; if (!b) return;
      b.textContent = text;
      b.classList.toggle('big', !!big);
      b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
    }

    startMatch() {
      this.audio.unlock(); this.audio.startBgm();
      clearTimeout(this._resT);
      if (this.tutorial && this.tutorial.active) this.tutorial.abort();
      this.closeMoveList();
      this.el.title.classList.add('hidden');
      this.el.result.classList.add('hidden');
      this.clearAnnounce();
      document.body.classList.add('in-match');
      this.game.startMatch();
    }

    toTitle() {
      clearTimeout(this._resT);
      this.closeMoveList();
      if (this.tutorial && this.tutorial.active) this.tutorial.abort();
      this.clearAnnounce();
      this.adapter.clearTouch();
      document.body.classList.remove('in-match');
      this.el.title.classList.remove('hidden');
      this.el.result.classList.add('hidden');
      this.game.refreshMenu();
      this.updateMuteUi();
      this.fitTitle();
    }

    /* ---------------- touch ---------------- */
    bindTouch() {
      const adapter = this.adapter;
      // D-Pad: whole pad is one pointer surface → supports sliding between directions
      const pad = this.el.dpad;
      let activeId = null;
      const applyDirs = (e) => {
        // The D-pad lives inside #app, which is rotated 90° clockwise in forced-landscape mode.
        // Convert the pointer's viewport position into the pad's own (unrotated) local axes so the
        // direction the player SEES on the rotated game screen matches the character's movement.
        const r = pad.getBoundingClientRect();
        const sx = e.clientX - (r.left + r.width / 2);
        const sy = e.clientY - (r.top + r.height / 2);
        let lx, ly;
        if (this.forced) { lx = sy; ly = -sx; } // inverse of rotate(90deg): screen(-ly, lx) → local(sy, -sx)
        else { lx = sx; ly = sy; }
        const hw = Math.max(1, (pad.offsetWidth || r.width) / 2);
        const hh = Math.max(1, (pad.offsetHeight || r.height) / 2);
        const dx = lx / hw;
        const dy = ly / hh;
        const dead = 0.30;
        const L = dx < -dead, R = dx > dead, U = dy < -dead, D = dy > dead;
        adapter.setTouch(0, 'left', L); adapter.setTouch(0, 'right', R); adapter.setTouch(0, 'up', U); adapter.setTouch(0, 'down', D);
        if (this.el.dpCells.left) this.el.dpCells.left.classList.toggle('active', L);
        if (this.el.dpCells.right) this.el.dpCells.right.classList.toggle('active', R);
        if (this.el.dpCells.up) this.el.dpCells.up.classList.toggle('active', U);
        if (this.el.dpCells.down) this.el.dpCells.down.classList.toggle('active', D);
        if (L || R || U || D) this.firstGesture();
      };
      const clearDirs = () => {
        for (const d of ['left', 'right', 'up', 'down']) { adapter.setTouch(0, d, false); if (this.el.dpCells[d]) this.el.dpCells[d].classList.remove('active'); }
      };
      pad.addEventListener('pointerdown', (e) => {
        e.preventDefault(); activeId = e.pointerId;
        try { pad.setPointerCapture(e.pointerId); } catch (err) {}
        applyDirs(e);
      });
      pad.addEventListener('pointermove', (e) => { if (activeId === e.pointerId) { e.preventDefault(); applyDirs(e); } });
      const padEnd = (e) => { if (activeId === e.pointerId) { activeId = null; clearDirs(); } };
      pad.addEventListener('pointerup', padEnd);
      pad.addEventListener('pointercancel', padEnd);
      pad.addEventListener('lostpointercapture', padEnd);
      pad.addEventListener('contextmenu', e => e.preventDefault());

      // action buttons
      this.el.abtns.forEach(btn => {
        const name = btn.dataset.btn;
        const down = (e) => {
          e.preventDefault(); e.stopPropagation();
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
          adapter.setTouch(0, name, true); btn.classList.add('active');
          this.firstGesture();
        };
        const up = (e) => { adapter.setTouch(0, name, false); btn.classList.remove('active'); };
        btn.addEventListener('pointerdown', down);
        btn.addEventListener('pointerup', up);
        btn.addEventListener('pointercancel', up);
        btn.addEventListener('lostpointercapture', up);
        btn.addEventListener('contextmenu', e => e.preventDefault());
      });
    }

    firstGesture() {
      this.audio.unlock();
      if (!this._bgmStarted) { this._bgmStarted = true; this.audio.startBgm(); }
    }

    bindGlobal() {
      const gesture = () => { this.firstGesture(); };
      window.addEventListener('pointerdown', gesture, { capture: true, passive: true });
      window.addEventListener('keydown', gesture, { capture: true });
      window.addEventListener('ironfist:lang', () => this.applyLang());
      window.addEventListener('keydown', (e) => {
        if (e.code !== 'Escape') return;
        if (this.moveListOpen) { this.closeMoveList(); return; }
        if (this.tutorial && this.tutorial.active) { this.tutorial.finish(); return; }
        if (document.body.classList.contains('in-match')) this.toTitle();
      });
      // iOS ignores user-scalable=no: block pinch/double-tap zoom gestures so the play field never
      // gets stuck zoomed or panned (rotation/zoom glitches are still absorbed by the visualViewport fit).
      const stopZoom = (e) => { e.preventDefault(); };
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, stopZoom, { passive: false }));
      document.addEventListener('dblclick', stopZoom, { passive: false });
    }

    /* ---------------- viewport fit (iOS Chrome/Safari landscape bars + zoomed visualViewport) ---------------- */
    setupViewport() {
      const apply = () => this.applyViewportMetrics();
      this._applyViewport = apply;
      window.addEventListener('resize', apply);
      window.addEventListener('orientationchange', () => {
        apply(); setTimeout(apply, 80); setTimeout(apply, 240); setTimeout(apply, 520);
      });
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', apply);
        window.visualViewport.addEventListener('scroll', apply);
      }
      if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) {
        window.screen.orientation.addEventListener('change', apply);
      }
      apply();
    }

    applyViewportMetrics() {
      const root = document.documentElement;
      const vv = window.visualViewport;
      const iw = window.innerWidth || root.clientWidth || 0;
      const ih = window.innerHeight || root.clientHeight || 0;
      let w, h, ox = 0, oy = 0;
      if (vv && vv.width > 0 && vv.height > 0) {
        // visual viewport = what is ACTUALLY visible: excludes iOS toolbar overlays, reflects pinch zoom & pan.
        w = vv.width; h = vv.height; ox = vv.offsetLeft || 0; oy = vv.offsetTop || 0;
      } else {
        w = iw || 360; h = ih || 640;
      }
      if (iw > 0) w = Math.min(w, iw);
      if (ih > 0) h = Math.min(h, ih);
      w = Math.max(240, Math.round(w * 100) / 100);
      h = Math.max(200, Math.round(h * 100) / 100);
      root.style.setProperty('--app-w', w + 'px');
      root.style.setProperty('--app-h', h + 'px');
      root.style.setProperty('--app-x', ox + 'px');
      root.style.setProperty('--app-y', oy + 'px');
      this.vp = { w: w, h: h, ox: ox, oy: oy }; // PHYSICAL visible box
      const physPortrait = h > w;
      this.physPortrait = physPortrait;
      // Forced landscape = user pref ON and the physical viewport is portrait. On a real landscape
      // device (or a square window) the pref is ignored → normal landscape layout, never double-rotated.
      this.forced = !!(this.forcePref && physPortrait);
      const ew = this.forced ? h : w;   // EFFECTIVE (game-local) width
      const eh = this.forced ? w : h;   // EFFECTIVE (game-local) height
      this.eff = { w: ew, h: eh };
      this.rotateDeg = this.forced ? 90 : 0;
      // Orientation / height classes replace @media queries so the rotated stage (physical portrait,
      // effective landscape) gets the landscape rules and never the portrait ones.
      root.classList.toggle('phys-portrait', physPortrait);
      root.classList.toggle('force-landscape', this.forced);
      root.classList.toggle('orient-landscape', ew > eh);
      root.classList.toggle('orient-portrait', !(ew > eh));
      root.classList.toggle('h-430', eh <= 430);
      root.classList.toggle('h-345', eh <= 345);
      root.classList.toggle('w-narrow', ew <= 540);
      this._vpReady = true;
      this.updateRotateUi();
      this.onResize();
    }

    /* ---------------- forced landscape (90° rotation) ---------------- */
    rotationInfo() {
      return {
        pref: !!this.forcePref, forced: !!this.forced, deg: this.rotateDeg, physPortrait: !!this.physPortrait,
        phys: this.vp ? { w: this.vp.w, h: this.vp.h } : null, eff: { w: this.eff.w, h: this.eff.h }
      };
    }

    toggleForceLandscape() {
      this.forcePref = !this.forcePref;
      try { localStorage.setItem('ironfist_force_landscape', this.forcePref ? '1' : '0'); } catch (e) {}
      // release any held touch direction so nothing sticks across the re-layout
      if (this.adapter) { try { this.adapter.clearTouch(); } catch (e) {} }
      if (this.el.dpCells) for (const d of ['up', 'down', 'left', 'right']) { if (this.el.dpCells[d]) this.el.dpCells[d].classList.remove('active'); }
      this.applyViewportMetrics();
    }

    updateRotateUi() {
      const forced = !!this.forced;
      const land = I18N.t('rotateToLand'), port = I18N.t('rotateToPort');
      const aria = forced ? I18N.t('rotAriaPort') : I18N.t('rotAriaLand');
      const setBtn = (btn, showIcon) => {
        if (!btn) return;
        const lbl = btn.querySelector('.rot-lbl');
        if (lbl) lbl.textContent = forced ? port : land;
        btn.classList.toggle('to-port', forced);
        btn.setAttribute('aria-label', aria);
        btn.setAttribute('title', aria);
      };
      setBtn(this.el.rotateForceBtn); setBtn(this.el.rotResultBtn);
      if (this.el.rotToolBtn) { this.el.rotToolBtn.classList.toggle('to-port', forced); this.el.rotToolBtn.setAttribute('aria-label', aria); this.el.rotToolBtn.setAttribute('title', aria); }
      if (this.el.rotHudBtn) { this.el.rotHudBtn.classList.toggle('to-port', forced); this.el.rotHudBtn.setAttribute('aria-label', aria); this.el.rotHudBtn.setAttribute('title', aria); }
      if (this.el.rhText) this.el.rhText.textContent = forced ? I18N.t('rotateForced') : I18N.t('rotateHint');
      document.body.classList.toggle('force-landscape-on', forced);
    }

    /** Rect of an element in #app's LOCAL (unrotated) coordinates. In forced-landscape #app is rotated
     *  90° clockwise about its center, so screen offset from center = (-ly, lx); invert to get local. */
    appLocalRect(el) {
      const r = el.getBoundingClientRect();
      if (!this.forced) return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
      const app = this.el.app || document.getElementById('app');
      const ar = app.getBoundingClientRect();
      const cx = ar.left + ar.width / 2, cy = ar.top + ar.height / 2;
      const ew = this.eff.w, eh = this.eff.h;
      const pts = [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]].map(([sx, sy]) => {
        const dx = sx - cx, dy = sy - cy;
        return { x: ew / 2 + dy, y: eh / 2 - dx };
      });
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of pts) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
      return { left: minX, top: minY, right: maxX, bottom: maxY, width: maxX - minX, height: maxY - minY };
    }

    /** Safety net: if font metrics / language strings make the title taller or wider than the visible box,
     *  scale the whole title-inner down (and nudge it inward) so every control stays inside with margin.
     *  Measured in #app-local coordinates so it also works inside the 90° rotated stage. */
    fitTitle() {
      const inner = document.querySelector('.title-inner');
      if (!inner || !this.vp) return;
      inner.style.transform = '';
      if (this.el.title && this.el.title.classList.contains('hidden')) return;
      const ir = this.appLocalRect(inner);
      if (!ir.width || !ir.height) return;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      const els = inner.querySelectorAll('.title-head, .fighters, .setup, .title-foot .hint-keys, .title-foot .hint-touch');
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = this.appLocalRect(el);
        if (r.width < 1 || r.height < 1) continue;
        if (r.left < minX) minX = r.left; if (r.right > maxX) maxX = r.right;
        if (r.top < minY) minY = r.top; if (r.bottom > maxY) maxY = r.bottom;
      }
      if (!isFinite(minX)) return;
      const pad = 3; // breathing margin (px)
      const cw = Math.max(1, maxX - minX), ch = Math.max(1, maxY - minY);
      let k = Math.min(1, (ir.width - pad * 2) / cw, (ir.height - pad * 2) / ch);
      if (k > 0.999) return;
      k = Math.max(0.5, k);
      const cx = ir.left + ir.width / 2, cy = ir.top + ir.height / 2;
      const nMinX = cx + (minX - cx) * k, nMaxX = cx + (maxX - cx) * k;
      const nMinY = cy + (minY - cy) * k, nMaxY = cy + (maxY - cy) * k;
      let dx = 0, dy = 0;
      if (nMinX < ir.left + pad) dx = ir.left + pad - nMinX; else if (nMaxX > ir.right - pad) dx = ir.right - pad - nMaxX;
      if (nMinY < ir.top + pad) dy = ir.top + pad - nMinY; else if (nMaxY > ir.bottom - pad) dy = ir.bottom - pad - nMaxY;
      inner.style.transform = 'translate(' + dx.toFixed(2) + 'px,' + dy.toFixed(2) + 'px) scale(' + k.toFixed(4) + ')';
    }

    onResize() {
      if (!this._vpReady) return;
      // game + title layout always run on the EFFECTIVE (rotated-stage-local) box
      const w = this.eff.w, h = this.eff.h;
      this.game.resize(w, h);
      let dismissed = false;
      try { dismissed = localStorage.getItem('ironfist_hint_dismissed') === '1'; } catch (e) {}
      // hint pill: portrait only. In forced mode it becomes the "↺ 세로" quick toggle (top-center in landscape).
      this.el.rotateHint.classList.toggle('hidden', !(this.physPortrait && (this.forced || !dismissed)));
      const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window) || /[?&]touch=1/.test(location.search);
      this.touchMode = !!coarse;
      document.body.classList.toggle('touch-on', this.touchMode);
      this.updateRotateUi();
      this.fitTitle();
    }

    /* ---------------- hooks from the engine ---------------- */
    bindHooks() {
      const self = this;
      this.game.hooks = {
        announce(text, cls, dur) { self.announce(text, cls, dur); },
        result(info) { self.showResult(info); },
        roundReset() { self.onRoundReset(); }
      };
    }

    onRoundReset() {
      const g = this.game;
      if (!g.fighters.length) return;
      this.el.p1Portrait.src = 'assets/portraits/' + g.fighters[0].id + '.jpg';
      this.el.p2Portrait.src = 'assets/portraits/' + g.fighters[1].id + '.jpg';
      this.updateNames();
      for (let i = 0; i < 2; i++) { this.trail[i].pct = 100; this.trail[i].prev = 100; this.trail[i].hold = 0; }
      this.el.p1Combo.classList.remove('on'); this.el.p2Combo.classList.remove('on');
      this.el.result.classList.add('hidden');
      clearTimeout(this._resT);
    }

    updateNames() {
      const g = this.game;
      if (!g.fighters.length) return;
      const CH = IF.CHARS;
      this.el.p1Name.textContent = I18N.t(CH[g.fighters[0].id].nameKey);
      this.el.p2Name.textContent = I18N.t(CH[g.fighters[1].id].nameKey);
    }

    clearAnnounce() {
      clearTimeout(this._annT);
      this.el.announce.className = 'announce';
      this.el.announce.textContent = '';
    }

    announce(text, cls, dur) {
      const el = this.el.announce;
      el.className = 'announce';
      el.textContent = text;
      void el.offsetWidth;
      const ms = Math.max(350, (dur || 60) * 16.67);
      el.style.setProperty('--dur', ms + 'ms');
      el.classList.add('show', 'cls-' + cls);
      clearTimeout(this._annT);
      this._annT = setTimeout(() => { el.classList.remove('show'); }, ms + 40);
    }

    showResult(info) {
      this.lastResult = info;
      clearTimeout(this._resT);
      this._resT = setTimeout(() => this.renderResult(), 1250);
    }

    renderResult() {
      const info = this.lastResult; if (!info) return;
      const t = I18N.t; const cfg = this.game.cfg;
      let banner, lose = false;
      if (cfg.mode === '1p') { banner = info.winner === 0 ? t('youWin') : t('youLose'); lose = info.winner !== 0; }
      else { banner = info.winner === 0 ? t('p1Win') : t('p2Win'); lose = info.winner !== 0; }
      this.el.resBanner.textContent = banner;
      this.el.resBanner.className = 'res-banner ' + (lose ? 'lose' : 'win');
      this.el.resSub.textContent = (info.perfect ? t('perfect') + ' · ' : '') + info.score[0] + ' - ' + info.score[1];
      this.el.result.classList.remove('hidden');
    }

    /* ---------------- HUD per-frame ---------------- */
    updateHud() {
      if (!document.body.classList.contains('in-match')) return;
      const g = this.game; if (!g.fighters.length) return;
      for (let i = 0; i < 2; i++) {
        const f = g.fighters[i];
        const hpPct = Math.max(0, Math.min(100, f.hp / f.maxHp * 100));
        const tr = this.trail[i];
        if (hpPct > tr.pct) { tr.pct = hpPct; tr.hold = 0; }
        else if (hpPct < tr.pct) {
          if (tr.prev > hpPct + 0.01) tr.hold = 26;
          if (tr.hold > 0) tr.hold--; else tr.pct = Math.max(hpPct, tr.pct - 0.85);
        }
        tr.prev = hpPct;
        const p = i === 0 ? 'p1' : 'p2';
        const fill = this.el[p + 'Hp'], trail = this.el[p + 'Trail'], sup = this.el[p + 'Super'], combo = this.el[p + 'Combo'];
        fill.style.width = hpPct.toFixed(1) + '%';
        trail.style.width = tr.pct.toFixed(1) + '%';
        sup.style.width = Math.max(0, Math.min(100, f.super)).toFixed(0) + '%';
        if (fill.parentElement) fill.parentElement.classList.toggle('low', hpPct <= 25);
        if (sup.parentElement) sup.parentElement.classList.toggle('max', f.super >= 100);
        const showCombo = f.comboCount >= 2 && f.comboTimer > 0 && (g.state === 'fight' || g.state === 'ko');
        if (showCombo) {
          const txt = f.comboCount + ' ' + I18N.t('hit');
          if (combo.textContent !== txt) combo.textContent = txt;
          combo.classList.add('on');
        } else combo.classList.remove('on');
        // round pips
        const pips = this.el[p + 'Pips'].children;
        for (let k = 0; k < pips.length; k++) pips[k].classList.toggle('on', g.roundWins[i] > k);
      }
      // timer (v1.4: the tutorial has no time limit — show ∞)
      const tut = !!(this.tutorial && this.tutorial.active);
      const secs = g.state === 'intro' ? 99 : Math.max(0, Math.ceil(g.timerFrames / 60));
      const txt = tut ? '∞' : ((secs < 10 ? '0' : '') + secs);
      if (this.el.timer.textContent !== txt) this.el.timer.textContent = txt;
      this.el.timer.classList.toggle('low', !tut && secs <= 10 && g.state === 'fight');
      // round tag
      const tag = tut ? I18N.t('tutorial') : (g.round >= 3 ? I18N.t('finalRound') : (I18N.t('round') + ' ' + g.round));
      if (this.el.roundTag.textContent !== tag) this.el.roundTag.textContent = tag;
      // special button glow
      if (this.el.btnSpecial) {
        const s0 = g.fighters[0].super;
        this.el.btnSpecial.classList.toggle('ready', s0 >= 25);
        this.el.btnSpecial.classList.toggle('max', s0 >= 100);
      }
    }

    /* ---------------- i18n / misc ---------------- */
    /** Touch footer hint: 1P shows the hold-back guard tip, 2P shows the keyboard-only notice. */
    updateFootHint() {
      const el = this.$('touchHint');
      if (!el) return;
      const key = this.game.cfg.mode === '2p' ? 'touchHint2p' : 'touchHintGuard';
      el.setAttribute('data-i18n', key);
      el.textContent = I18N.t(key);
    }

    applyLang() {
      // DOM [data-i18n] text is handled by I18N.apply(); here we refresh the dynamic labels only.
      this.updateNames();
      this.updateFootHint();
      this.el.abtns.forEach(btn => { const lbl = btn.querySelector('.lbl'); if (lbl) lbl.textContent = I18N.t(btn.dataset.btn); });
      if (this.el.result && !this.el.result.classList.contains('hidden')) this.renderResult();
      const g = this.game;
      if (g.fighters.length && this.el.roundTag) {
        const tut = !!(this.tutorial && this.tutorial.active);
        this.el.roundTag.textContent = tut ? I18N.t('tutorial') : (g.round >= 3 ? I18N.t('finalRound') : (I18N.t('round') + ' ' + g.round));
      }
      this.updateRotateUi();
      if (this.moveListOpen) this.renderMoveList(this.moveListWho);
      if (this.tutorial && this.tutorial.active) this.onTutorialChange();
      this.fitTitle();
    }

    updateMuteUi() {
      const m = this.audio.muted;
      if (this.el.muteBtn) {
        this.el.muteBtn.classList.toggle('off', m);
        const waves = this.el.muteBtn.querySelector('.waves');
        const slash = this.el.muteBtn.querySelector('.slash');
        if (waves) waves.style.display = m ? 'none' : '';
        if (slash) slash.style.display = m ? '' : 'none';
      }
    }

    setProgress(done, total) {
      if (!this.el.loadBar) return;
      const pct = total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0;
      this.el.loadBar.style.width = pct + '%';
    }

    finishLoading() {
      this.el.loading.classList.add('done');
      this.el.startBtn.disabled = false;
      setTimeout(() => { this.el.loading.classList.add('hidden'); }, 420);
      this.updateMuteUi();
      this.applyLang();
    }
  }

  IF.UI = UI;
})();
