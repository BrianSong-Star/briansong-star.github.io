/* IRON FIST — ui.js : DOM UI (title, selection, HUD, announcements, touch controls, result, rotate hint, i18n). */
(function () {
  'use strict';
  const IF = window.IF;
  const I18N = IF.I18N;

  class UI {
    constructor(game, audio, adapter) {
      this.game = game; this.audio = audio; this.adapter = adapter;
      this.trail = [{ pct: 100, prev: 100, hold: 0 }, { pct: 100, prev: 100, hold: 0 }];
      this._annT = null; this._resT = null; this.lastResult = null;
      this.touchMode = false;
      this.cacheEls();
      this.bindTitle();
      this.bindHudButtons();
      this.bindTouch();
      this.bindGlobal();
      this.bindHooks();
      I18N.apply();
      this.applyLang();
      this.onResize();
    }

    $(id) { return document.getElementById(id); }

    cacheEls() {
      const ids = ['title', 'hud', 'touch', 'announce', 'result', 'resBanner', 'resSub', 'rematchBtn', 'toTitleBtn', 'loading', 'loadBar',
        'startBtn', 'langBtn', 'muteBtn', 'rotateHint', 'rotateClose', 'timer', 'roundTag',
        'p1Hp', 'p1Trail', 'p1Super', 'p1Combo', 'p1Pips', 'p1Portrait', 'p1Name',
        'p2Hp', 'p2Trail', 'p2Super', 'p2Combo', 'p2Pips', 'p2Portrait', 'p2Name',
        'dpad', 'actions', 'modeSeg', 'diffSeg', 'stageSeg', 'diffRow'];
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
          g.cfg.p1 = who; g.cfg.p2 = who === 'jin' ? 'kai' : 'jin';
          this.el.fcards.forEach(c => c.classList.toggle('selected', c.dataset.fighter === g.cfg.p1));
          g.applyConfig({ p1: g.cfg.p1, p2: g.cfg.p2 });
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
      });
      segBind(this.el.diffSeg, 'difficulty', () => g.applyConfig({ difficulty: g.cfg.difficulty }));
      segBind(this.el.stageSeg, 'stage', () => g.applyConfig({ stage: g.cfg.stage }));

      this.el.startBtn.addEventListener('click', () => { if (!this.el.startBtn.disabled) this.startMatch(); });
      this.el.langBtn.addEventListener('click', () => { I18N.toggle(); });
      this.el.muteBtn.addEventListener('click', () => { this.audio.toggleMute(); this.updateMuteUi(); });
      this.el.rematchBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.audio.unlock(); this.startMatch(); });
      this.el.toTitleBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.toTitle(); });
      this.el.rotateClose.addEventListener('click', () => {
        try { localStorage.setItem('ironfist_hint_dismissed', '1'); } catch (e) {}
        this.el.rotateHint.classList.add('hidden');
      });
    }

    bindHudButtons() { /* reserved for future pause button */ }

    startMatch() {
      this.audio.unlock(); this.audio.startBgm();
      clearTimeout(this._resT);
      this.el.title.classList.add('hidden');
      this.el.result.classList.add('hidden');
      this.clearAnnounce();
      document.body.classList.add('in-match');
      this.game.startMatch();
    }

    toTitle() {
      clearTimeout(this._resT);
      this.clearAnnounce();
      this.adapter.clearTouch();
      document.body.classList.remove('in-match');
      this.el.title.classList.remove('hidden');
      this.el.result.classList.add('hidden');
      this.game.refreshMenu();
      this.updateMuteUi();
    }

    /* ---------------- touch ---------------- */
    bindTouch() {
      const adapter = this.adapter;
      // D-Pad: whole pad is one pointer surface → supports sliding between directions
      const pad = this.el.dpad;
      let activeId = null;
      const applyDirs = (e) => {
        const r = pad.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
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
      window.addEventListener('resize', () => this.onResize());
      window.addEventListener('orientationchange', () => setTimeout(() => this.onResize(), 120));
      window.addEventListener('ironfist:lang', () => this.applyLang());
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' && document.body.classList.contains('in-match')) this.toTitle();
      });
    }

    onResize() {
      this.game.resize();
      const portrait = window.innerHeight > window.innerWidth;
      let dismissed = false;
      try { dismissed = localStorage.getItem('ironfist_hint_dismissed') === '1'; } catch (e) {}
      this.el.rotateHint.classList.toggle('hidden', !(portrait && !dismissed));
      const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window) || /[?&]touch=1/.test(location.search);
      this.touchMode = !!coarse;
      document.body.classList.toggle('touch-on', this.touchMode);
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
      // timer
      const secs = g.state === 'intro' ? 99 : Math.max(0, Math.ceil(g.timerFrames / 60));
      const txt = (secs < 10 ? '0' : '') + secs;
      if (this.el.timer.textContent !== txt) this.el.timer.textContent = txt;
      this.el.timer.classList.toggle('low', secs <= 10 && g.state === 'fight');
      // round tag
      const tag = g.round >= 3 ? I18N.t('finalRound') : (I18N.t('round') + ' ' + g.round);
      if (this.el.roundTag.textContent !== tag) this.el.roundTag.textContent = tag;
      // special button glow
      if (this.el.btnSpecial) {
        const s0 = g.fighters[0].super;
        this.el.btnSpecial.classList.toggle('ready', s0 >= 25);
        this.el.btnSpecial.classList.toggle('max', s0 >= 100);
      }
    }

    /* ---------------- i18n / misc ---------------- */
    applyLang() {
      // DOM [data-i18n] text is handled by I18N.apply(); here we refresh the dynamic labels only.
      this.updateNames();
      this.el.abtns.forEach(btn => { const lbl = btn.querySelector('.lbl'); if (lbl) lbl.textContent = I18N.t(btn.dataset.btn); });
      if (this.el.result && !this.el.result.classList.contains('hidden')) this.renderResult();
      const g = this.game;
      if (g.fighters.length && this.el.roundTag) {
        this.el.roundTag.textContent = g.round >= 3 ? I18N.t('finalRound') : (I18N.t('round') + ' ' + g.round);
      }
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
