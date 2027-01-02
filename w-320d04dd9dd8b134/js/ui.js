/* WORLD MARTIAL ARTS : LEGACY — ui.js
 * Hub (6 tabs: Fight / Story / World & Train / Encyclopedia / Creator / Relations), combat HUD,
 * touch controls, story visual-novel engine, training drills, result flow, viewport fitting.
 */
(function () {
  'use strict';
  const WM = window.WM;
  const I18N = WM.I18N;

  const REGIONS = [
    { id: 'kr', fly: 0, venues: [
      { id: 'nowon', name: { ko: '도윤 태권도장 (노원)', en: 'Doyun Taekwondo Dojang (Nowon)' }, type: 'dojo', cost: 0 },
      { id: 'rooftop', name: { ko: '서울 야간 옥상 경기장', en: 'Seoul Night Rooftop Arena' }, type: 'arena', cost: 0 },
      { id: 'gym', name: { ko: '옥상 체육관 (용산)', en: 'Rooftop Gym (Yongsan)' }, type: 'gym', cost: 3000 },
      { id: 'inn', name: { ko: '게스트하우스 (홍대)', en: 'Guesthouse (Hongdae)' }, type: 'inn', cost: 45000 }
    ] },
    { id: 'jp', fly: 280000, venues: [
      { id: 'sakai', name: { ko: '카미야 극진 도장 (사카이)', en: 'Kamiya Kyokushin Dojo (Sakai)' }, type: 'dojo', cost: 0 },
      { id: 'osaka-gym', name: { ko: '오사카 슛복싱 체육관', en: 'Osaka Shootboxing Gym' }, type: 'gym', cost: 3000 },
      { id: 'inn', name: { ko: '사카이 비즈니스 호텔', en: 'Sakai Business Hotel' }, type: 'inn', cost: 45000 }
    ] },
    { id: 'th', fly: 310000, venues: [
      { id: 'bangkok', name: { ko: '솜차이 맥싸이 체육관', en: 'Somchai Muay Thai Gym' }, type: 'gym', cost: 0 },
      { id: 'arena', name: { ko: '랏차담넌 스타디움', en: 'Ratchadamnoen Stadium' }, type: 'arena', cost: 5000 },
      { id: 'inn', name: { ko: '카오산 게스트하우스', en: 'Khaosan Guesthouse' }, type: 'inn', cost: 45000 }
    ] },
    { id: 'br', fly: 340000, venues: [
      { id: 'rio', name: { ko: '코스타 주짓수 아카데미', en: 'Costa Jiu-Jitsu Academy' }, type: 'dojo', cost: 0 },
      { id: 'beach', name: { ko: '코파카바나 해변 훈련장', en: 'Copacabana Beach Training Ground' }, type: 'training', cost: 2000 },
      { id: 'inn', name: { ko: '리우 호스텔', en: 'Rio Hostel' }, type: 'inn', cost: 45000 }
    ] },
    { id: 'ru', fly: 330000, venues: [
      { id: 'spb', name: { ko: '네바 컴뱃삼보 클럽', en: 'Neva Combat Sambo Club' }, type: 'dojo', cost: 0 },
      { id: 'gym', name: { ko: '상트페테르부르크 레슬링 체육관', en: 'St. Petersburg Wrestling Gym' }, type: 'gym', cost: 3000 },
      { id: 'inn', name: { ko: '네바 강변 호텔', en: 'Neva Riverside Hotel' }, type: 'inn', cost: 45000 }
    ] }
  ];
  const CREATOR_ARTS = [
    { id: 'taekwondo', ko: '태권도', en: 'Taekwondo' }, { id: 'kyokushin', ko: '극진공수도', en: 'Kyokushin' },
    { id: 'muaythai', ko: '무에타이', en: 'Muay Thai' }, { id: 'bjj', ko: '브라질리언 주짓수', en: 'Brazilian Jiu-Jitsu' },
    { id: 'sambo', ko: '컴뱃삼보', en: 'Combat Sambo' }, { id: 'boxing', ko: '복싱', en: 'Boxing' },
    { id: 'wrestling', ko: '레슬링', en: 'Wrestling' }, { id: 'judo', ko: '유도', en: 'Judo' },
    { id: 'kickboxing', ko: '킥복싱', en: 'Kickboxing' }, { id: 'capoeira', ko: '카포에이라', en: 'Capoeira' },
    { id: 'kravmaga', ko: '크라브마가', en: 'Krav Maga' }, { id: 'sanda', ko: '산타', en: 'Sanda' }
  ];
  const ARCADE_BOUTS = [
    { difficulty: 'easy', aiArchetype: 'defensive' },
    { difficulty: 'normal', aiArchetype: 'counter' },
    { difficulty: 'normal', aiArchetype: 'pressure' },
    { difficulty: 'hard', aiArchetype: 'agg' }
  ];

  class UI {
    constructor(game, audio, adapter) {
      this.game = game; this.audio = audio; this.adapter = adapter;
      this.store = WM.Store; this.data = null;
      this.trail = [{ pct: 100, prev: 100, hold: 0 }, { pct: 100, prev: 100, hold: 0 }];
      this._annT = null; this._resT = null; this.lastResult = null;
      this.touchMode = false; this.vp = null; this._vpReady = false;
      this._hintOff = false; this._vpTimers = []; this._orientLockTried = false;
      try { this._hintOff = sessionStorage.getItem('wm_v01_hint_off') === '1'; } catch (e) {}
      this.tab = 'fight';
      this.fight = { p1: 'doyun', p2: 'ren', mode: 'free1p', difficulty: 'normal', aiArchetype: 'pressure', stage: 'seoul-rooftop', bodyWear: false };
      this.arcade = null;
      this.enc = { q: '', region: 'all', mode: 'all' };
      this.creator = { visual: 'doyun', gender: 'male', build: 'athletic', primaryArt: 'taekwondo', secondaryArt: 'boxing' };
      this.story = null;       // { charId, chapterIdx, nodeId }
      this.storyBattle = null; // { charId, winNext, loseNext }
      this.drill = null;       // active drill state
      this.worldArt = 'taekwondo';
      this.worldRegion = null;
      this.toastT = null;
      this.cacheEls();
      this.bindHub();
      this.bindTouch();
      this.bindGlobal();
      this.bindHooks();
      this.setupViewport();
      I18N.apply();
    }

    $(id) { return document.getElementById(id); }
    t(k, v) { return I18N.t(k, v); }
    pick(o) { return I18N.pick(o); }

    cacheEls() {
      const ids = ['hub', 'hubBody', 'hubWallet', 'langBtn', 'muteBtn', 'hud', 'touch', 'announce', 'result', 'resBanner', 'resSub', 'resNote',
        'rematchBtn', 'nextBoutBtn', 'continueBtn', 'toHubBtn', 'loading', 'loadBar', 'rotateHint', 'rotateClose', 'timer', 'roundTag', 'boutTag',
        'p1Hp', 'p1Trail', 'p1Super', 'p1Stamina', 'p1Combo', 'p1Pips', 'p1Portrait', 'p1Name', 'p1Tag', 'p1Zones',
        'p2Hp', 'p2Trail', 'p2Super', 'p2Stamina', 'p2Combo', 'p2Pips', 'p2Portrait', 'p2Name', 'p2Tag', 'p2Zones',
        'dpad', 'actions', 'trainPanel', 'trainData', 'dummyGuardChk', 'footKeys',
        'story', 'vnBg', 'vnPortrait', 'vnImg', 'vnChapter', 'vnChapterTitle', 'vnExit', 'vnChoices', 'vnSpeaker', 'vnText', 'vnHint',
        'shopBtn', 'hubCoins', 'adBanner', 'hubFootNote', 'resAdSlot', 'rewardContinueBtn', 'shop'];
      this.el = {};
      for (const id of ids) this.el[id] = this.$(id);
      this.el.tabs = Array.from(document.querySelectorAll('#tabs .tab'));
      this.el.panels = Array.from(document.querySelectorAll('.panel'));
      this.el.dpCells = { up: document.querySelector('.dp-up'), down: document.querySelector('.dp-down'), left: document.querySelector('.dp-left'), right: document.querySelector('.dp-right') };
      this.el.abtns = Array.from(document.querySelectorAll('.abtn'));
      this.el.btnSpecial = document.querySelector('.abtn[data-btn="special"]');
      this.el.spTag = this.el.btnSpecial ? this.el.btnSpecial.querySelector('.sp-tag') : null;
      this.el.dpKnob = this.$('dpKnob');
      this.el.zoneEls = [{ root: this.el.p1Zones, key: 'p1' }, { root: this.el.p2Zones, key: 'p2' }];
    }

    /* ============================================================ HUB */
    bindHub() {
      this.el.tabs.forEach(tb => tb.addEventListener('click', () => { this.audio.sfx('sfx-ui'); this.setTab(tb.dataset.tab); }));
      this.el.langBtn.addEventListener('click', () => { I18N.toggle(); });
      this.el.muteBtn.addEventListener('click', () => { this.audio.toggleMute(); this.updateMuteUi(); });
      window.addEventListener('wm:lang', () => this.applyLang());
      this.el.rotateClose.addEventListener('click', () => {
        // "Play in portrait anyway" — hides the guide for this browsing session only (a new visit shows it again)
        this._hintOff = true;
        try { sessionStorage.setItem('wm_v01_hint_off', '1'); localStorage.removeItem('wm_v01_hint_dismissed'); } catch (e) {}
        this.el.rotateHint.classList.add('hidden');
      });
      this.$('vnExit').addEventListener('click', () => { this.closeStory(); });
      this.el.rematchBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.audio.unlock(); this.rematch(); });
      this.el.nextBoutBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.audio.unlock(); this.arcadeNext(); });
      this.el.continueBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.audio.unlock(); this.storyAfterBattle(); });
      this.el.toHubBtn.addEventListener('click', () => { this.el.result.classList.add('hidden'); this.leaveCombat(true); });
      // v1.5 shop entry + rewarded continue slot (sandbox ad)
      if (this.el.shopBtn) this.el.shopBtn.addEventListener('click', () => { this.audio.sfx('sfx-ui'); if (WM.Monetization) WM.Monetization.openShop(); });
      if (this.el.rewardContinueBtn) this.el.rewardContinueBtn.addEventListener('click', () => {
        this.audio.unlock();
        if (!WM.Monetization) return;
        WM.Monetization.requestRewarded('continue').then((r) => { if (r && r.ok) this.continueAfterAd(); });
      });
    }
    continueAfterAd() { this.el.result.classList.add('hidden'); this.audio.unlock(); this.rematch(); }

    setTab(tab) {
      this.tab = tab;
      this.el.tabs.forEach(t => t.classList.toggle('on', t.dataset.tab === tab));
      this.el.panels.forEach(p => p.classList.toggle('hidden', p.dataset.panel !== tab));
      this.stopDrill();
      this.renderTab();
    }

    renderTab() {
      if (this.tab === 'fight') this.renderFight();
      else if (this.tab === 'story') this.renderStoryTab();
      else if (this.tab === 'world') this.renderWorld();
      else if (this.tab === 'encyclopedia') this.renderEncyclopedia();
      else if (this.tab === 'creator') this.renderCreator();
      else if (this.tab === 'relations') this.renderRelations();
      this.updateWallet();
      if (WM.Monetization) { this._lockSig = this.lockSignature(); WM.Monetization.refreshUi(); }
      I18N.apply(this.el.hubBody);
    }
    /* ---------------- v1.5 monetization glue ---------------- */
    lockSignature() {
      const M = WM.Monetization; if (!M) return '';
      return ['doyun', 'ren', 'arun', 'rafael', 'mikhail'].map(k => M.charState(k) + ':' + M.trialLeft(k)).join('|') + '|' + (M.state.testUnlockAll ? '1' : '0');
    }
    refreshMonetizationUi() {
      const M = WM.Monetization; if (!M) return;
      const hc = this.$('hubCoins'); if (hc) hc.textContent = '🪙' + M.coins();
      if (this.el.hub && !this.el.hub.classList.contains('hidden') && this.tab === 'fight' && this.game.ready) {
        const sig = this.lockSignature();
        if (this._lockSig !== sig) { this._lockSig = sig; this.renderFight(); }
      }
    }

    panel(name) { return this.el.hubBody.querySelector('.panel[data-panel="' + name + '"]'); }
    esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
    updateWallet() { if (this.el.hubWallet) this.el.hubWallet.textContent = '₩' + this.store.money().toLocaleString('ko-KR'); }

    /* ---------------- FIGHT TAB ---------------- */
    renderFight() {
      const f = this.fight; const t = this.t;
      const cmb = this.game.combatants;
      const M = WM.Monetization;
      const allKeys = Object.keys(cmb);
      const keys = allKeys.filter(k => cmb[k].status === 'PLAYABLE' || cmb[k].status === 'CUSTOM');
      const lockedKeys = allKeys.filter(k => cmb[k].status === 'DATA_READY');
      // v1.5: a locked fighter can never stay selected (fall back to an unlocked roster pick)
      if (M) {
        if (!M.isSelectable(f.p1)) f.p1 = M.firstSelectable(keys);
        if (!M.isSelectable(f.p2)) f.p2 = M.firstSelectable(keys, f.p1);
      }
      const card = (key, sel, badge) => {
        const c = cmb[key];
        const stat = c.status;
        const sty = window.WM.STYLES && window.WM.STYLES[key];
        const tip = sty && sty.label ? this.pick(sty.label) : '';
        const artShort = this.pick(c.primaryArt).replace(/\s*\(.*?\)\s*/g, ' ').trim();
        const cstate = (M && M.CHARS[key]) ? M.charState(key) : 'free';
        const lockedNow = cstate === 'locked'; const trialNow = cstate === 'trial';
        let lockUi = '';
        if (lockedNow) {
          const cdef = M.CHARS[key];
          const tag = (key === 'arun') ? t('shop.lockArun', { n: cdef.coins }) : t('shop.lockPrice', { price: M.priceLabel(cdef.sku) });
          lockUi = `<span class="lockmark" aria-hidden="true">🔒</span><span class="locktag">${this.esc(tag)}</span>`;
        } else if (trialNow) {
          lockUi = `<span class="trialmark">${this.esc(t('shop.trialTag'))}</span>`;
        }
        return `<button class="fcard${sel ? ' sel' : ''}${lockedNow ? ' lockcard' : ''}${trialNow ? ' trialcard' : ''}" data-fkey="${this.esc(key)}" type="button"${tip ? ` title="${this.esc(tip)}"` : ''}${lockedNow ? ' data-locked="1"' : ''}>
          <img src="${c.portrait}" alt="">
          <span class="shade"></span>
          ${lockUi}
          ${sel ? `<span class="badge">${badge}</span>` : ''}
          <span class="status${stat === 'PLAYABLE' ? ' play' : ''}">${stat === 'CUSTOM' ? t('combat.customTag') : stat}</span>
          <span class="info"><span class="nm">${this.esc(this.pick(c.names))}</span>
            <span class="sub">${this.esc(artShort)}</span>
            <span class="statline"><span>❤${c.stats.hp}</span><span>⚔${c.stats.power}</span><span>⚡${c.stats.speed}</span></span></span>
        </button>`;
      };
      const lockedCard = (key) => {
        const c = cmb[key];
        return `<div class="fcard locked" data-locked="${this.esc(key)}">
          <span class="shade"></span><span class="status">DATA_READY</span>
          <span class="info"><span class="nm">${this.esc(this.pick(c.names))}</span>
            <span class="sub">${this.esc(this.pick(c.primaryArt))}</span>
            <span class="statline"><span>v0.2 예정</span></span></span>
        </div>`;
      };
      const modeBtns = [['free1p', 'fight.modeFree1p'], ['free2p', 'fight.modeFree2p'], ['arcade', 'fight.modeArcade'], ['training', 'fight.modeTraining']]
        .map(([id, k]) => `<button data-mode="${id}" class="${f.mode === id ? 'on' : ''}" type="button">${t(k)}</button>`).join('');
      const diffBtns = [['easy', 'fight.diffEasy'], ['normal', 'fight.diffNormal'], ['hard', 'fight.diffHard']]
        .map(([id, k]) => `<button data-diff="${id}" class="${f.difficulty === id ? 'on' : ''}" type="button">${t(k)}</button>`).join('');
      const aiBtns = [['agg', 'fight.aiAgg'], ['defensive', 'fight.aiDefensive'], ['counter', 'fight.aiCounter'], ['pressure', 'fight.aiPressure'], ['grappler', 'fight.aiGrappler']]
        .map(([id, k]) => `<button data-ai="${id}" class="${f.aiArchetype === id ? 'on' : ''}" type="button">${t(k)}</button>`).join('');
      const p1Keys = keys;
      const p2Keys = keys;
      const lockedRow = lockedKeys.length ? `<div class="fcards locked-row" style="margin-top:4px">${lockedKeys.map(lockedCard).join('')}</div>` : '';
      const rosterN = keys.filter(k => !String(k).startsWith('custom:')).length;
      const p = this.panel('fight');
      p.innerHTML = `
        <div class="fight-grid">
          <div class="card">
            <div class="label">${t('fight.p1')}</div>
            <div class="fcards" id="p1Cards">${p1Keys.map(k => card(k, f.p1 === k, 'P1')).join('')}</div>
            <div class="label" style="margin-top:5px">${t('fight.p2')}${f.mode === 'free2p' ? ' (2P)' : ''}</div>
            <div class="fcards" id="p2Cards">${p2Keys.map(k => card(k, f.p2 === k, f.mode === 'free2p' ? 'P2' : 'CPU')).join('')}</div>
            <div class="tiny roster-note" style="margin-top:4px">${t('fight.rosterNote', { n: rosterN })}</div>
            ${lockedRow}
          </div>
          <div class="card setup-col">
            <div class="opt-row"><span class="label">${t('fight.mode')}</span><div class="seg" id="modeSeg">${modeBtns}</div></div>
            <div class="opt-row" id="diffRow"><span class="label">${t('fight.diff')}</span><div class="seg" id="diffSeg">${diffBtns}</div></div>
            <div class="opt-row" id="aiRow"><span class="label">${t('fight.ai')}</span><div class="seg" id="aiSeg">${aiBtns}</div></div>
            <div class="opt-row"><span class="label">${t('fight.stage')}</span><div class="seg" id="stageSeg">
              <button data-stage="seoul-rooftop" class="on" type="button">${t('fight.stageSeoul')}</button>
              <button type="button" disabled>${t('fight.stageJpLocked')}</button>
              <button type="button" disabled>${t('fight.stageThLocked')}</button>
            </div></div>
            <div class="row nowrap">
              <button id="wearBtn" class="chip ${f.bodyWear ? 'on' : ''}" type="button">${t('fight.wear')} · ${f.bodyWear ? t('common.on') : t('common.off')}</button>
              <span class="tiny">${t('fight.roundsBestOf')}</span>
            </div>
            <button id="startBtn" class="btn start-big" type="button">${t('fight.start')} <span style="font-size:.55em;font-style:normal">${t('fight.startSub')}</span></button>
            <button id="onlineBtn" class="btn ghost online-btn" type="button">${t('fight.online')}</button>
            <div class="note-line" id="fightNote"></div>
          </div>
        </div>`;
      this.updateFightNote();
      p.querySelectorAll('#p1Cards .fcard').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.locked) { this.audio.sfx('sfx-ui'); if (WM.Monetization) WM.Monetization.openShop(b.dataset.fkey); return; }
        this.fight.p1 = b.dataset.fkey;
        if (this.fight.p2 === this.fight.p1) {
          const pool = keys.filter(k => k !== this.fight.p1 && (!WM.Monetization || WM.Monetization.isSelectable(k)));
          this.fight.p2 = pool.length ? pool[0] : this.fight.p1;
        }
        this.audio.sfx('sfx-ui'); this.renderFight();
      }));
      p.querySelectorAll('#p2Cards .fcard').forEach(b => b.addEventListener('click', () => {
        if (b.dataset.locked) { this.audio.sfx('sfx-ui'); if (WM.Monetization) WM.Monetization.openShop(b.dataset.fkey); return; }
        this.fight.p2 = b.dataset.fkey; this.audio.sfx('sfx-ui'); this.renderFight();
      }));
      p.querySelectorAll('#modeSeg button').forEach(b => b.addEventListener('click', () => {
        this.fight.mode = b.dataset.mode; this.audio.sfx('sfx-ui'); this.renderFight();
      }));
      p.querySelectorAll('#diffSeg button').forEach(b => b.addEventListener('click', () => { this.fight.difficulty = b.dataset.diff; this.audio.sfx('sfx-ui'); this.renderFight(); }));
      p.querySelectorAll('#aiSeg button').forEach(b => b.addEventListener('click', () => { this.fight.aiArchetype = b.dataset.ai; this.audio.sfx('sfx-ui'); this.renderFight(); }));
      const wearBtn = p.querySelector('#wearBtn');
      if (wearBtn) wearBtn.addEventListener('click', () => { this.fight.bodyWear = !this.fight.bodyWear; this.audio.sfx('sfx-ui'); this.renderFight(); });
      p.querySelector('#startBtn').addEventListener('click', () => { this.audio.unlock(); this.audio.sfx('sfx-ui'); this.startFromHub(); });
      const onlineBtn = p.querySelector('#onlineBtn');
      if (onlineBtn) onlineBtn.addEventListener('click', () => { this.audio.unlock(); this.audio.sfx('sfx-ui'); if (WM.NetPlay && WM.NetPlay.init) WM.NetPlay.openLobby(); });
    }
    updateFightNote() {
      const el = this.$('fightNote'); if (!el) return;
      const f = this.fight; const t = this.t;
      let msg = '';
      if (f.mode === 'arcade') msg = t('fight.arcadeNote');
      else if (f.mode === 'training') msg = t('combat.trainingHint');
      else if (String(f.p1).startsWith('custom:') || String(f.p2).startsWith('custom:')) msg = t('fight.customSlotNote');
      el.textContent = msg;
    }

    startFromHub() {
      const f = this.fight;
      if (f.mode === 'arcade') {
        const others = Object.keys(this.game.combatants).filter(k => this.game.combatants[k].status === 'PLAYABLE' && k !== f.p1);
        const pool = others.length ? others : (['doyun', 'ren'].filter(k => k !== f.p1));
        this.arcade = { idx: 0, p1: f.p1, bouts: ARCADE_BOUTS.map((b, i) => Object.assign({ p2: pool[i % pool.length] }, b)) };
        this.startArcadeBout(0);
        return;
      }
      if (f.mode === 'training') {
        this.beginCombat({ mode: 'training', sub: '1p', p1: f.p1, p2: f.p2, difficulty: 'easy', aiArchetype: f.aiArchetype, stage: 'seoul-rooftop', bodyWear: false, dummyGuard: !!this.el.dummyGuardChk.checked });
        return;
      }
      this.beginCombat({ mode: 'free', sub: f.mode === 'free2p' ? '2p' : '1p', p1: f.p1, p2: f.p2, difficulty: f.difficulty, aiArchetype: f.aiArchetype, stage: 'seoul-rooftop', bodyWear: f.bodyWear });
    }
    startArcadeBout(i) {
      const b = this.arcade.bouts[i];
      this.beginCombat({ mode: 'arcade', sub: '1p', p1: this.arcade.p1, p2: b.p2, difficulty: b.difficulty, aiArchetype: b.aiArchetype, stage: 'seoul-rooftop', bodyWear: true });
    }
    arcadeNext() {
      if (!this.arcade) { this.leaveCombat(true); return; }
      if (this.arcade.idx < this.arcade.bouts.length - 1) { this.arcade.idx++; this.startArcadeBout(this.arcade.idx); }
      else { this.arcade = null; this.leaveCombat(true); }
    }

    beginCombat(cfg) {
      // v1.5: a 1-match rewarded trial is spent when the match begins (never online — opponent picks are not my trials)
      this._trialUsed = (WM.Monetization && cfg.mode !== 'online') ? WM.Monetization.consumeTrialForMatch(cfg.p1, cfg.p2) : [];
      clearTimeout(this._resT);
      this.el.result.classList.add('hidden');
      this.el.hub.classList.add('hidden');
      this.el.story.classList.add('hidden');
      this.clearAnnounce();
      document.body.classList.add('in-match');
      this.el.dpad.style.display = '';
      this.el.trainPanel.classList.toggle('hidden', cfg.mode !== 'training');
      this.el.boutTag.textContent = cfg.mode === 'arcade' && this.arcade ? this.t('combat.arcadeBout', { n: this.arcade.idx + 1, total: this.arcade.bouts.length }) : '';
      this.audio.unlock(); this.audio.startBgm();
      this.trail = [{ pct: 100, prev: 100, hold: 0 }, { pct: 100, prev: 100, hold: 0 }];
      this.game.startMatch(cfg);
      if (WM.NetPlay) WM.NetPlay.updatePing();
      this.updateHud(true);
    }

    rematch() {
      // v1.5: after a 1-match trial is spent the fighter locks again — no free repeat via rematch
      const rcfg = this.game.cfg;
      if (WM.Monetization && rcfg.mode !== 'online') {
        const bad = [rcfg.p1, rcfg.p2].find(k => !WM.Monetization.isSelectable(k));
        if (bad) { this.toast(this.t('shop.trialEnd')); this.leaveCombat(true); WM.Monetization.openShop(bad); return; }
      }
      if (this.game.cfg.mode === 'story' && this.storyBattle) {
        this.game.startMatch();
        return;
      }
      if (this.game.cfg.mode === 'arcade' && this.arcade) { this.startArcadeBout(this.arcade.idx); return; }
      this.game.startMatch();
    }

    leaveCombat(toHub) {
      clearTimeout(this._resT);
      this.clearAnnounce();
      this.resetTouchState();
      if (WM.NetPlay && WM.NetPlay.onLeaveCombat) WM.NetPlay.onLeaveCombat();
      this.el.result.classList.add('hidden');
      this.el.trainPanel.classList.add('hidden');
      document.body.classList.remove('in-match');
      this.el.dpcells = null;
      this.game.refreshMenu();
      this.stopDrill();
      if (toHub) {
        this.el.story.classList.add('hidden');
        this.story = null; this.storyBattle = null;
        this.el.hub.classList.remove('hidden');
        this.renderTab();
      }
    }

    /* ============================================================ STORY TAB */
    renderStoryTab() {
      const t = this.t, db = this.data.story;
      const st0 = this.store.story('doyun'), st1 = this.store.story('ren');
      const cmb = this.game.combatants;
      const endingsCount = (st) => (st.endingsFound || []).length;
      const card = (id, st) => {
        const c = cmb[id]; const ch = db.characters[id];
        const chapters = ch.chapters.length;
        const done = st.done;
        const line = done ? t('story.done', { ending: this.endingTitle(db, id, st.ending) })
          : (st.nodeId ? t('story.progress', { n: Math.min(chapters, st.chapterIdx + 1) }) : t('story.notStarted'));
        return `<div class="story-card" data-story-card="${id}">
          <img class="sc-portrait" src="${c.portrait}" alt="">
          <div class="sc-body">
            <div class="sc-name">${this.esc(this.pick(c.names))}</div>
            <div class="sc-art">${this.esc(this.pick(c.primaryArt))} · ${t('story.endingsFound', { n: endingsCount(st) })}</div>
            <div class="sc-line">${this.esc(line)}</div>
            <div class="sc-btns">
              <button class="btn small" data-story-open="${id}" type="button">${done ? t('story.restart') : (st.nodeId ? t('story.continue') : t('story.start'))}</button>
              ${st.nodeId && !done ? `<button class="btn small ghost" data-story-reset="${id}" type="button">${t('story.restart')}</button>` : ''}
            </div>
          </div>
        </div>`;
      };
      const outlines = Object.keys(db.outlineHooks || {}).map(id => {
        const h = db.outlineHooks[id]; const c = cmb[id];
        return `<div class="outline-item"><div class="sc-name" style="font-size:clamp(9px,calc(var(--u)*2.7),15px)">${this.esc(this.pick(c.names))} <span class="tiny">· ${h.status}</span></div>
          <div class="tiny">${this.esc(h.chapters.join(' · '))}</div></div>`;
      }).join('');
      this.panel('story').innerHTML = `
        <div class="row nowrap"><span class="label">${t('story.pick')}</span><span class="tiny">${t('world.regionNote')}</span></div>
        <div class="story-grid">${card('doyun', st0)}${card('ren', st1)}</div>
        <div class="card"><div class="label">${t('story.outlineTitle')} — ${t('story.outlineChapters')}</div>${outlines}</div>`;
      const p = this.panel('story');
      p.querySelectorAll('[data-story-open]').forEach(b => b.addEventListener('click', () => { this.audio.sfx('sfx-ui'); this.openStory(b.dataset.storyOpen, false); }));
      p.querySelectorAll('[data-story-reset]').forEach(b => b.addEventListener('click', () => { this.audio.sfx('sfx-ui'); this.openStory(b.dataset.storyReset, true); }));
    }
    endingTitle(db, charId, endingId) {
      const e = db.characters[charId].endings.find(x => x.id === endingId);
      return e ? this.pick(e.title) : (endingId || '');
    }

    /* ============================================================ WORLD TAB */
    renderWorld() {
      const t = this.t; const S = this.store; const st = S.data;
      const region = this.worldRegion || st.region || 'kr';
      const reg = REGIONS.find(r => r.id === region);
      const cmb = this.game.combatants;
      const regionBtns = REGIONS.map(r => `<button data-region="${r.id}" class="${r.id === region ? 'on' : ''}" type="button">${t('world.regions.' + r.id)}</button>`).join('');
      const venues = reg.venues.map(v => {
        const here = st.visitedVenues && st.visitedVenues[region + ':' + v.id];
        const cost = v.cost;
        return `<button class="venue${here ? ' here' : ''}" data-venue="${v.id}" type="button">
          <span class="vn"><span class="vname">${this.esc(this.pick(v.name))}</span><span class="vtype">${t('world.type.' + v.type)}</span></span>
          <span class="vcost">${cost ? '₩' + cost.toLocaleString('ko-KR') : t('world.visit')}</span></button>`;
      }).join('');
      const arts = S.ARTS.slice();
      for (const k of Object.keys(st.mastery)) if (!arts.find(a => a.id === k)) arts.push({ id: k, ko: k, en: k });
      const mastery = arts.map(a => {
        const info = S.masteryInfo(a.id);
        const nm = this.pick(a);
        return `<div class="mastery"><div class="mh"><span>${this.esc(nm)}</span><span>Lv.${info.level} ${this.esc(I18N.lang === 'ko' ? info.nameKo : info.nameEn)}</span></div>
          <div class="mbar"><i style="width:${info.pct}%"></i></div>
          <div class="tiny">${t('world.xp', { xp: info.xp })}${info.nextXp ? ' / ' + info.nextXp : ''}</div></div>`;
      }).join('');
      const artSel = arts.map(a => `<button data-wart="${a.id}" class="${this.worldArt === a.id ? 'on' : ''}" type="button">${this.esc(this.pick(a))}</button>`).join('');
      const tr = st.training;
      const best = (k, fmt) => tr[k] == null ? t('world.drillNoBest') : t('world.drillBest') + ' ' + fmt(tr[k]);
      const p = this.panel('world');
      p.innerHTML = `
        <div class="world-head">
          <span class="pill gold">${t('world.wallet')} ₩${st.wallet.toLocaleString('ko-KR')}</span>
          <span class="pill">${t('world.day')} ${st.day}</span>
          <span class="pill ${st.fatigue >= 70 ? 'fat-high' : ''}">${t('world.fatigue')} ${st.fatigue}</span>
          <button id="restFreeBtn" class="chip" type="button">${t('world.rest')}</button>
          <button id="lodgingBtn" class="chip" type="button">${t('world.lodging', { cost: 45000 })}</button>
        </div>
        <div class="opt-row"><span class="label">${t('world.region')}</span><div class="seg" id="regionSeg">${regionBtns}</div></div>
        <div class="card"><div class="label">${t('world.venues')} — ${t('world.regions.' + region)}${region !== st.region ? ' · ' + t('world.travel') + ' ₩' + reg.fly.toLocaleString('ko-KR') : ' · ★'}</div><div class="venue-list">${venues}</div>
          <div class="tiny" style="margin-top:3px">${t('world.regionNote')}</div></div>
        <div class="card"><div class="label">${t('world.mastery')} (8 LEVEL)</div><div class="mastery-grid">${mastery}</div></div>
        <div class="card"><div class="label">${t('world.drills')}</div>
          <div class="opt-row"><span class="label">${t('world.art')}</span><div class="seg" id="artSeg">${artSel}</div></div>
          <div class="drills">
            <div class="drill"><div class="dname">${t('world.drillReaction')}</div><div class="tiny">${t('world.drillReactionDesc')}</div><div class="dbest">${best('reactionBest', v => v + 'ms')}</div><button class="btn small" data-drill="reaction" type="button">${t('world.drillStart')}</button></div>
            <div class="drill"><div class="dname">${t('world.drillMitt')}</div><div class="tiny">${t('world.drillMittDesc')}</div><div class="dbest">${best('mittBest', v => v + '%')}</div><button class="btn small" data-drill="mitt" type="button">${t('world.drillStart')}</button></div>
            <div class="drill"><div class="dname">${t('world.drillStamina')}</div><div class="tiny">${t('world.drillStaminaDesc')}</div><div class="dbest">${best('staminaBest', v => v + '')}</div><button class="btn small" data-drill="stamina" type="button">${t('world.drillStart')}</button></div>
          </div>
          <div id="drillStage" class="drill-stage"><div class="tiny">${t('world.drillXpNote')}</div></div>
        </div>`;
      p.querySelectorAll('#regionSeg button').forEach(b => b.addEventListener('click', () => {
        this.audio.sfx('sfx-ui'); this.worldRegion = b.dataset.region; this.renderWorld();
      }));
      p.querySelectorAll('.venue').forEach(b => b.addEventListener('click', () => this.visitVenue(region, b.dataset.venue)));
      p.querySelectorAll('#artSeg button').forEach(b => b.addEventListener('click', () => { this.worldArt = b.dataset.wart; this.audio.sfx('sfx-ui'); this.renderWorld(); }));
      p.querySelectorAll('[data-drill]').forEach(b => b.addEventListener('click', () => this.startDrill(b.dataset.drill)));
      p.querySelector('#restFreeBtn').addEventListener('click', () => {
        S.nextDay(); S.recover(25); this.audio.sfx('sfx-train'); this.toast(t('world.restDone')); this.renderWorld();
      });
      p.querySelector('#lodgingBtn').addEventListener('click', () => {
        if (!S.spend(45000)) { this.toast(t('world.noMoney')); return; }
        S.recover(60); this.audio.sfx('sfx-train'); this.toast(t('world.lodgingDone')); this.renderWorld();
      });
    }

    visitVenue(region, venueId) {
      const S = this.store; const st = S.data; const t = this.t;
      const reg = REGIONS.find(r => r.id === region); const v = reg.venues.find(x => x.id === venueId);
      const flying = st.region !== region;
      const total = (flying ? reg.fly : 0) + v.cost;
      if (total > 0 && !S.spend(total)) { this.toast(t('world.noMoney')); return; }
      if (flying) { st.region = region; S.addFatigue(8); }
      if (v.type === 'inn') S.recover(60);
      st.visitedVenues[region + ':' + venueId] = true;
      S.save();
      this.audio.sfx('sfx-ui');
      this.toast(t('world.moved', { place: this.pick(v.name), cost: total }));
      this.renderWorld();
    }

    /* ---------------- drilling (Article 11 interactive training) ---------------- */
    stopDrill() {
      if (this.drill) {
        if (this.drill.raf) cancelAnimationFrame(this.drill.raf);
        clearTimeout(this.drill.tmr); clearTimeout(this.drill.tick);
        this.drill = null;
      }
    }
    drillStage() { return this.panel('world') && this.panel('world').querySelector('#drillStage'); }
    toast(msg) {
      const st = this.drillStage();
      let el = document.getElementById('wmToast');
      if (!el) { el = document.createElement('div'); el.id = 'wmToast'; el.className = 'drill-msg'; document.body.appendChild(el); }
      el.textContent = msg;
      el.style.cssText = 'position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:70;background:rgba(8,10,22,.92);border:1px solid rgba(255,210,90,.6);border-radius:10px;padding:4px 10px;max-width:90%;pointer-events:none;transition:opacity .3s;';
      el.style.opacity = '1';
      clearTimeout(this.toastT);
      this.toastT = setTimeout(() => { el.style.opacity = '0'; }, 2400);
    }
    startDrill(kind) {
      const t = this.t; const stage = this.drillStage(); if (!stage) return;
      if (this.store.data.fatigue >= 95) { this.toast(t('world.tooTired')); return; }
      this.stopDrill();
      this.audio.unlock();
      if (kind === 'reaction') {
        stage.innerHTML = `<button id="rPad" class="reaction-pad">${t('world.drillReady')}</button>`;
        const pad = stage.querySelector('#rPad');
        let state = 'ready';
        const d = this.drill = { kind };
        const arm = () => {
          state = 'wait'; pad.textContent = '…'; pad.classList.remove('go');
          d.tmr = setTimeout(() => {
            state = 'go'; pad.classList.add('go'); pad.textContent = t('world.drillGo');
            d.t0 = performance.now();
          }, 700 + Math.random() * 1400);
        };
        arm();
        pad.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          if (state === 'ready') { arm(); return; }
          if (state === 'wait') { clearTimeout(d.tmr); pad.textContent = t('world.drillReady'); pad.classList.remove('go'); state = 'ready'; return; }
          if (state === 'go') {
            const ms = Math.round(performance.now() - d.t0);
            state = 'done';
            pad.classList.remove('go'); pad.textContent = t('world.drillResultReaction', { ms: ms });
            this.finishDrill('reaction', ms);
          }
        });
      } else if (kind === 'mitt') {
        regularMitt.call(this, stage);
      } else if (kind === 'stamina') {
        stage.innerHTML = `<div class="drill-msg" id="stMsg">${t('world.timeLeft', { s: 6 })}</div><button id="stBtn" class="stamina-tap">TAP!</button>`;
        const btn = stage.querySelector('#stBtn'); const msg = stage.querySelector('#stMsg');
        const d = this.drill = { kind: 'stamina', hits: 0, t0: performance.now(), end: performance.now() + 6000 };
        btn.addEventListener('pointerdown', (e) => { e.preventDefault(); if (this.drill !== d) return; d.hits++; });
        const tick = () => {
          if (this.drill !== d) return;
          const left = Math.max(0, Math.ceil((d.end - performance.now()) / 1000));
          msg.textContent = t('world.timeLeft', { s: left });
          if (performance.now() >= d.end) {
            btn.disabled = true;
            this.finishDrill('stamina', d.hits);
            return;
          }
          d.raf = requestAnimationFrame(tick);
        };
        d.raf = requestAnimationFrame(tick);
      }
    }
    finishDrill(kind, value) {
      const t = this.t; const S = this.store; const d = this.drill;
      if (d && d.tick) clearInterval(d.tick);
      let xp = 8, msg = '', best = false;
      if (kind === 'reaction') {
        best = S.setBest('reactionBest', value);
        xp = Math.max(6, Math.min(40, Math.round((650 - value) / 12)));
        msg = t('world.drillResultReaction', { ms: value });
      } else if (kind === 'mitt') {
        xp = value; msg = t('world.drillResultMitt', { acc: value, best: S.data.training.mittBest });
      } else {
        best = S.setBest('staminaBest', value);
        xp = Math.max(6, Math.min(40, value * 2));
        msg = t('world.drillResultStamina', { hits: value, best: S.data.training.staminaBest });
      }
      const res = S.addMastery(this.worldArt, xp);
      const money = Math.round(xp * 120);
      S.addMoney(money); S.addFatigue(6); S.data.training.drillsDone++; S.save();
      const art = S.artName(this.worldArt);
      const lvMsg = res.leveledUp ? ' · ' + t('world.levelUp', { art: this.pick(art), lv: res.after.level, name: I18N.lang === 'ko' ? res.after.nameKo : res.after.nameEn }) : '';
      this.audio.sfx('sfx-train');
      const stage = this.drillStage();
      if (stage) stage.innerHTML = `<div class="drill-msg">${this.esc(msg)}${best ? ' ★' : ''}</div><div class="tiny">${this.esc(t('world.drillDone', { xp: xp, money: money }))}${this.esc(lvMsg)}</div>`;
      this.drill = null;
      setTimeout(() => { if (this.tab === 'world') this.renderWorld(); }, 1500);
    }

    /* ============================================================ ENCYCLOPEDIA TAB */
    renderEncyclopedia() {
      const t = this.t; const db = this.data.arts;
      const regions = [{ id: 'all', label: t('enc.all') }].concat(db.regions.map(r => ({ id: r.id, label: I18N.lang === 'ko' ? r.ko : r.en })));
      const chipR = regions.map(r => `<button class="chip ${this.enc.region === r.id ? 'on' : ''}" data-ereg="${r.id}" type="button">${this.esc(r.label)}</button>`).join('');
      const chipM = [['all', t('enc.all')], ['bare', t('enc.barehand')], ['weapon', t('enc.weapon')]]
        .map(([id, l]) => `<button class="chip ${this.enc.mode === id ? 'on' : ''}" data-emode="${id}" type="button">${this.esc(l)}</button>`).join('');
      const p = this.panel('encyclopedia');
      p.innerHTML = `
        <div class="enc-tools">
          <input id="encSearch" class="enc-search" type="search" placeholder="${this.esc(t('enc.search'))}" value="${this.esc(this.enc.q)}" autocomplete="off">
          <span class="pill gold" id="encCount"></span>
        </div>
        <div class="enc-chips">${chipR}</div>
        <div class="row nowrap"><div class="enc-chips">${chipM}</div><span class="tiny">${t('enc.note')}</span></div>
        <div class="enc-list" id="encList"></div>`;
      this.renderEncList();
      const p2 = this.panel('encyclopedia');
      p2.querySelector('#encSearch').addEventListener('input', (e) => { this.enc.q = e.target.value; this.renderEncList(); });
      p2.querySelectorAll('[data-ereg]').forEach(b => b.addEventListener('click', () => { this.enc.region = b.dataset.ereg; this.audio.sfx('sfx-ui'); this.renderEncyclopedia(); }));
      p2.querySelectorAll('[data-emode]').forEach(b => b.addEventListener('click', () => { this.enc.mode = b.dataset.emode; this.audio.sfx('sfx-ui'); this.renderEncyclopedia(); }));
    }
    renderEncList() {
      const t = this.t; const db = this.data.arts; const q = this.enc.q.trim().toLowerCase();
      const list = db.martialArts.filter(a => {
        if (this.enc.region !== 'all' && a.region !== this.enc.region) return false;
        if (this.enc.mode === 'bare' && a.weaponMode) return false;
        if (this.enc.mode === 'weapon' && !a.weaponMode) return false;
        if (q && !(a.nameKo.toLowerCase().includes(q) || a.nameEn.toLowerCase().includes(q) || a.regionKo.includes(q))) return false;
        return true;
      });
      const el = this.panel('encyclopedia').querySelector('#encList');
      const cnt = this.panel('encyclopedia').querySelector('#encCount');
      if (cnt) cnt.textContent = t('enc.total', { n: list.length, w: db.weaponModeCount });
      if (!list.length) { el.innerHTML = `<div class="tiny">${t('enc.empty')}</div>`; return; }
      el.innerHTML = list.map(a => {
        const tags = [];
        tags.push(`<span class="tag">${a.regionKo}</span>`);
        if (a.weaponMode) tags.push(`<span class="tag w">${t('enc.weaponTag')}</span>`);
        if (a.status === 'RECONSTRUCTED_NOTE') tags.push(`<span class="tag r">${t('enc.statusReconstructed')}</span>`);
        if (a.implementedInV01) tags.push(`<span class="tag v">${t('enc.v01Tag')}</span>`);
        return `<div class="art-card"><div class="an">${this.esc(a.nameKo)}</div><div class="ae">${this.esc(a.nameEn)} · ${this.esc(a.origin)}</div>
          <div class="tiny">${this.esc(a.note || a.archetype)}</div><div class="am">${tags.join('')}</div></div>`;
      }).join('');
    }

    /* ============================================================ CREATOR TAB */
    renderCreator() {
      const t = this.t; const c = this.creator; const S = this.store;
      const artOpts = (sel) => CREATOR_ARTS.map(a => `<option value="${a.id}"${sel === a.id ? ' selected' : ''}>${this.esc(I18N.lang === 'ko' ? a.ko : a.en)}</option>`).join('');
      const p = this.panel('creator');
      p.innerHTML = `
        <div class="card">
          <div class="label">${t('creator.title')}</div>
          <div class="form-grid" style="margin-top:4px">
            <div class="field"><label>${t('creator.name')}</label><input id="cName" type="text" maxlength="16" placeholder="${this.esc(t('creator.namePh'))}" value="${this.esc(c.name || '')}"></div>
            <div class="field"><label>${t('creator.nationality')}</label><input id="cNation" type="text" maxlength="16" value="${this.esc(c.nationality || '대한민국')}"></div>
            <div class="field"><label>${t('creator.gender')}</label><select id="cGender"><option value="male"${c.gender === 'male' ? ' selected' : ''}>${t('creator.male')}</option><option value="female"${c.gender === 'female' ? ' selected' : ''}>${t('creator.female')}</option></select></div>
            <div class="field"><label>${t('creator.age')}</label><input id="cAge" type="number" min="16" max="45" value="${c.age || 25}"></div>
            <div class="field"><label>${t('creator.height')}</label><input id="cHeight" type="number" min="150" max="205" value="${c.heightCm || 175}"></div>
            <div class="field"><label>${t('creator.weight')}</label><input id="cWeight" type="number" min="50" max="130" value="${c.weightKg || 75}"></div>
            <div class="field"><label>${t('creator.reach')}</label><input id="cReach" type="number" min="150" max="215" value="${c.reachCm || 175}"></div>
            <div class="field"><label>${t('creator.build')}</label><select id="cBuild"><option value="slim"${c.build === 'slim' ? ' selected' : ''}>${t('creator.buildSlim')}</option><option value="athletic"${c.build === 'athletic' ? ' selected' : ''}>${t('creator.buildAthletic')}</option><option value="heavy"${c.build === 'heavy' ? ' selected' : ''}>${t('creator.buildHeavy')}</option></select></div>
            <div class="field"><label>${t('creator.primary')}</label><select id="cPrimary">${artOpts(c.primaryArt)}</select></div>
            <div class="field"><label>${t('creator.secondary')}</label><select id="cSecondary">${artOpts(c.secondaryArt)}</select></div>
            <div class="field"><label>${t('creator.useVisual')}</label><select id="cVisual"><option value="doyun"${c.visual === 'doyun' ? ' selected' : ''}>도윤 슬롯</option><option value="ren"${c.visual === 'ren' ? ' selected' : ''}>렌 슬롯</option></select></div>
          </div>
          <div class="row" style="margin-top:5px"><span class="label">${t('creator.preview')}</span></div>
          <div class="stat-preview" id="cPreview"></div>
          <div class="row" style="margin-top:5px">
            <button id="cSave" class="btn gold" type="button">${t('creator.save')}</button>
            <span class="tiny" id="cMsg"></span>
          </div>
          <div class="tiny" style="margin-top:3px">${t('creator.note')} ${t('creator.visualNote')}</div>
        </div>
        <div class="card"><div class="label">${t('creator.list')}</div><div class="custom-list" id="cList"></div></div>`;
      const p2 = this.panel('creator');
      const readForm = () => {
        c.name = p2.querySelector('#cName').value;
        c.nationality = p2.querySelector('#cNation').value;
        c.gender = p2.querySelector('#cGender').value;
        c.age = Number(p2.querySelector('#cAge').value) || 25;
        c.heightCm = Number(p2.querySelector('#cHeight').value) || 175;
        c.weightKg = Number(p2.querySelector('#cWeight').value) || 75;
        c.reachCm = Number(p2.querySelector('#cReach').value) || 175;
        c.build = p2.querySelector('#cBuild').value;
        c.primaryArt = p2.querySelector('#cPrimary').value;
        c.secondaryArt = p2.querySelector('#cSecondary').value;
        c.visual = p2.querySelector('#cVisual').value;
      };
      const update = () => { readForm(); this.renderPreview(); };
      p2.querySelectorAll('input, select').forEach(el => { el.addEventListener('input', update); el.addEventListener('change', update); });
      p2.querySelector('#cSave').addEventListener('click', () => {
        readForm();
        if (!c.name || !c.name.trim()) { p2.querySelector('#cMsg').textContent = t('creator.needName'); return; }
        const stats = S.computeCustomStats(c);
        const saved = S.saveCustom({
          name: c.name.trim(), nationality: c.nationality, gender: c.gender, age: c.age, heightCm: c.heightCm, weightKg: c.weightKg, reachCm: c.reachCm,
          build: c.build, primaryArt: c.primaryArt, secondaryArt: c.secondaryArt, visual: c.visual, stats: stats,
          colors: c.visual === 'ren' ? { primary: '#ff6a3a', accent: '#ffd24a', deep: '#7a1a0a' } : { primary: '#ffb02e', accent: '#3f8cff', deep: '#c2250a' }
        });
        this.game.setCombatants(S.buildCombatants(this.data.characters));
        this.fight.p1 = 'custom:' + saved.id;
        this.audio.sfx('sfx-train');
        p2.querySelector('#cMsg').textContent = t('creator.saved', { name: saved.name });
        this.renderCreatorList();
      });
      this.renderPreview();
      this.renderCreatorList();
    }
    renderPreview() {
      const c = this.creator; const S = this.store; const t = this.t;
      const el = this.$('cPreview'); if (!el) return;
      const s = S.computeCustomStats(c);
      el.innerHTML = `<div class="sp"><b>${t('creator.hp')}</b><span>${s.hp}</span></div>
        <div class="sp"><b>${t('creator.power')}</b><span>${s.power}</span></div>
        <div class="sp"><b>${t('creator.speed')}</b><span>${s.speed}</span></div>
        <div class="sp"><b>${t('creator.defense')}</b><span>${s.defense}</span></div>
        <div class="sp"><b>${t('creator.reachStat')}</b><span>${s.reachMul}</span></div>
        <div class="sp"><b>${t('creator.bmi')}</b><span>${s.bmi}</span></div>`;
    }
    renderCreatorList() {
      const el = this.$('cList'); if (!el) return;
      const t = this.t; const list = this.store.data.customFighters;
      if (!list.length) { el.innerHTML = `<span class="tiny">${t('creator.none')}</span>`; return; }
      el.innerHTML = list.map(f => `<span class="custom-item">${this.esc(f.name)} <span class="tiny">${this.esc(f.primaryArt)} · HP ${f.stats.hp} · ⚔${f.stats.power} · ⚡${f.stats.speed}</span>
        <button class="btn small ghost" data-del="${f.id}" type="button">${t('creator.delete')}</button></span>`).join('');
      el.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        this.store.removeCustom(b.dataset.del);
        this.game.setCombatants(this.store.buildCombatants(this.data.characters));
        if (this.fight.p1 === 'custom:' + b.dataset.del) this.fight.p1 = 'doyun';
        if (this.fight.p2 === 'custom:' + b.dataset.del) this.fight.p2 = 'ren';
        this.renderCreatorList();
      }));
    }

    /* ============================================================ RELATIONS TAB */
    renderRelations() {
      const t = this.t; const S = this.store; const db = this.data.rel;
      const ids = ['doyun', 'ren', 'arun', 'rafael', 'mikhail'];
      const cmb = this.game.combatants;
      const nm = id => this.pick(cmb[id] ? cmb[id].names : { ko: id, en: id });
      const cards = [];
      for (const from of ids) for (const to of ids) {
        if (from === to) continue;
        const r = S.rel(from, to); if (!r) continue;
        const st = S.statusInfo(r.status);
        const meter = (k, label) => `<div class="meter${k === 'rivalry' ? ' neg' : ''}"><b>${label}</b><i style="--v:${r[k]}%"></i><span>${r[k]}</span></div>`;
        cards.push(`<div class="rel-card"><div class="rel-head"><span class="rn">${this.esc(nm(from))} → ${this.esc(nm(to))}</span><span class="rs">${this.esc(this.pick(st))}</span></div>
          ${meter('affection', t('rel.affection'))}${meter('respect', t('rel.respect'))}${meter('rivalry', t('rel.rivalry'))}${meter('trust', t('rel.trust'))}</div>`);
      }
      const rec = S.data.records;
      const w = db.world;
      this.panel('relations').innerHTML = `
        <div class="row">
          <span class="pill gold">${t('rel.wallet')} ₩${S.money().toLocaleString('ko-KR')}</span>
          <span class="pill">${t('rel.day')} ${S.data.day}</span>
          <span class="pill">${t('rel.fatigue')} ${S.data.fatigue}</span>
          <span class="pill">${t('rel.wins')} ${rec.wins} · ${t('rel.losses')} ${rec.losses} · ${t('rel.matches')} ${rec.matches} · ${t('rel.arcadeClears')} ${rec.arcadeClears}</span>
          <button id="resetBtn" class="chip" style="margin-left:auto" type="button">${t('rel.reset')}</button>
        </div>
        <div class="rel-grid">${cards.join('')}</div>
        <div class="card"><div class="label">${t('rel.worldTitle')} — IWF</div>
          <div class="tiny">${this.esc(this.pick(w.federation))}</div>
          <div class="tiny">${this.esc(this.pick(w.incident))}</div>
          <div class="tiny">${t('rel.note')}</div></div>`;
      const rb = this.panel('relations').querySelector('#resetBtn');
      if (rb) rb.addEventListener('click', () => {
        if (window.confirm(t('rel.resetConfirm'))) {
          this.store.resetAll();
          this.game.setCombatants(this.store.buildCombatants(this.data.characters));
          this.fight.p1 = 'doyun'; this.fight.p2 = 'ren';
          this.renderRelations();
        }
      });
    }

    /* ============================================================ STORY VN ENGINE */
    openStory(charId, restart) {
      const S = this.store; const db = this.data.story;
      if (restart || S.story(charId).done) S.resetStory(charId);
      const st = S.story(charId);
      if (!st.endingsFound) { st.endingsFound = []; }
      const ch = db.characters[charId].chapters[st.chapterIdx || 0];
      this.story = { charId: charId, chapterIdx: st.chapterIdx || 0, nodeId: st.nodeId || ch.nodes[0].id };
      S.storySave(charId);
      this.el.story.classList.remove('hidden');
      this.el.hub.classList.add('hidden');
      this.renderVN();
    }
    closeStory() {
      this.story = null;
      this.el.story.classList.add('hidden');
      this.el.hub.classList.remove('hidden');
      if (this.tab !== 'story') this.setTab('story'); else this.renderTab();
    }
    curChapter() { const db = this.data.story; const chs = db.characters[this.story.charId].chapters; return chs[this.story.chapterIdx] || chs[0]; }
    curNode() { const ch = this.curChapter(); return ch.nodes.find(n => n.id === this.story.nodeId) || ch.nodes[0]; }
    renderVN() {
      const t = this.t, db = this.data.story, S = this.store;
      const st = this.story; if (!st) return;
      const ch = this.curChapter(); const node = this.curNode();
      S.story(st.charId).nodeId = node.id; S.story(st.charId).chapterIdx = st.chapterIdx; S.storySave(st.charId);
      this.el.vnChapter.textContent = 'CH ' + String(ch.no).padStart(2, '0');
      this.el.vnChapterTitle.textContent = this.pick(ch.title);
      const bg = node.bg || ch.bg || 'dojang';
      this.el.vnBg.className = 'vn-bg bg-' + bg;
      const choices = this.el.vnChoices; choices.innerHTML = '';
      this.el.vnHint.classList.remove('hidden');
      this.el.vnHint.textContent = '▼';
      // portrait: speaker if it is one of the two flagship fighters, otherwise the story's protagonist
      let spk = node.speaker;
      let portraitId = null;
      if (spk === 'doyun' || spk === 'ren') portraitId = spk;
      else if (node.type === 'choice' || node.type === 'line') portraitId = st.charId;
      if (portraitId && this.game.combatants[portraitId] && this.game.combatants[portraitId].portrait) {
        this.el.vnPortrait.classList.remove('hidden');
        this.el.vnImg.src = this.game.combatants[portraitId].portrait;
      } else this.el.vnPortrait.classList.add('hidden');

      if (node.type === 'line' || node.type === 'battle') {
        const sp = db.speakers[node.speaker] || (node.type === 'battle' ? { ko: '전투', en: 'Battle' } : null);
        if (node.type === 'battle') {
          this.el.vnSpeaker.textContent = t('story.battlePrompt');
          this.el.vnText.textContent = this.pick(node.prompt);
          this.el.vnHint.classList.add('hidden');
          const b = document.createElement('button');
          b.className = 'vn-choice'; b.id = 'vnFightBtn'; b.type = 'button';
          b.textContent = '⚔ ' + t('story.battleLabel', { name: this.pick(this.game.combatants[node.opponent].names) });
          b.addEventListener('click', () => this.startStoryBattle(node));
          choices.appendChild(b);
        } else {
          this.el.vnSpeaker.textContent = sp ? this.pick(sp) : '';
          this.el.vnText.textContent = this.pick(node.text);
        }
      } else if (node.type === 'choice') {
        this.el.vnSpeaker.textContent = t('story.choice');
        this.el.vnText.textContent = this.pick(node.prompt);
        this.el.vnHint.classList.add('hidden');
        node.options.forEach((op) => {
          const b = document.createElement('button');
          b.className = 'vn-choice'; b.type = 'button'; b.dataset.opt = op.id;
          b.textContent = this.pick(op.text);
          b.addEventListener('click', () => this.chooseStory(op));
          choices.appendChild(b);
        });
      } else if (node.type === 'ending') {
        const ending = this.resolveEnding(node.ending);
        this.el.vnSpeaker.textContent = t('story.endingTitle');
        this.el.vnText.textContent = '【' + this.pick(ending.title) + '】\n' + this.pick(ending.text);
        this.el.vnPortrait.classList.add('hidden');
        this.el.vnHint.classList.add('hidden');
        const cur = S.story(st.charId);
        cur.done = true; cur.ending = ending.id; cur.nodeId = node.id;
        cur.endingsFound = cur.endingsFound || [];
        if (!cur.endingsFound.includes(ending.id)) cur.endingsFound.push(ending.id);
        S.storySave(st.charId);
        const badge = { goal: t('story.endingBadgeGoal'), failure_new_start: t('story.endingBadgeFail'), hidden: t('story.endingBadgeHidden') }[ending.type] || '';
        const info = document.createElement('div');
        info.className = 'vn-choice'; info.style.cursor = 'default'; info.style.borderColor = '#9fe8ff';
        info.innerHTML = `<b>${t('story.endingTitle')}</b> · ${this.esc(badge)} · ${t('story.endingsFound', { n: cur.endingsFound.length })}`;
        choices.appendChild(info);
        const again = document.createElement('button'); again.className = 'vn-choice'; again.type = 'button'; again.textContent = '↻ ' + t('story.playAgain');
        again.addEventListener('click', () => { this.openStory(st.charId, true); });
        choices.appendChild(again);
        const back = document.createElement('button'); back.className = 'vn-choice'; back.type = 'button'; back.textContent = t('story.toStoryList');
        back.addEventListener('click', () => this.closeStory());
        choices.appendChild(back);
      }
    }
    resolveEnding(explicitId) {
      const ch = this.data.story.characters[this.story.charId];
      const cur = this.store.story(this.story.charId);
      if (explicitId && explicitId !== 'auto') {
        const e = ch.endings.find(x => x.id === explicitId); if (e) return e;
      }
      for (const e of ch.endings) {
        const req = e.require || {};
        if (req.default) return e;
        let ok = true;
        if (req.allFlags) for (const f of req.allFlags) if (!cur.flags.includes(f)) ok = false;
        if (ok && req.anyFlags) { ok = req.anyFlags.some(f => cur.flags.includes(f)); }
        if (ok && req.minRel) for (const [from, to, metric, val] of req.minRel) { const r = this.store.rel(from, to); if (!r || r[metric] < val) ok = false; }
        if (ok) return e;
      }
      return ch.endings[ch.endings.length - 1];
    }
    chooseStory(option) {
      const st = this.story; const cur = this.store.story(st.charId);
      const fx = option.effects || {};
      const notes = [];
      if (fx.flags) for (const f of fx.flags) { if (!cur.flags.includes(f)) cur.flags.push(f); }
      if (fx.rel) for (const [from, to, metric, delta] of fx.rel) {
        const res = this.store.addRel(from, to, metric, delta);
        if (res) notes.push(`${this.t('rel.' + metric)} ${res.from === st.charId ? '' : '↔ '}${delta > 0 ? '+' : ''}${delta}`);
      }
      if (fx.mastery) for (const [artId, xp] of fx.mastery) {
        const r = this.store.addMastery(artId, xp);
        notes.push(this.t('story.masteryGain', { n: xp }));
        if (r.leveledUp) notes.push(this.t('world.levelUp', { art: this.pick(this.store.artName(artId)), lv: r.after.level, name: I18N.lang === 'ko' ? r.after.nameKo : r.after.nameEn }));
      }
      this.store.storySave(st.charId);
      this.audio.sfx('sfx-ui');
      if (notes.length) this.showToast(notes.join(' · '));
      st.nodeId = option.next;
      this.renderVN();
    }
    advanceVN() {
      const st = this.story; if (!st) return;
      const node = this.curNode();
      if (node.type !== 'line') return;
      const ch = this.curChapter();
      const idx = ch.nodes.findIndex(n => n.id === node.id);
      if (idx >= 0 && idx < ch.nodes.length - 1) {
        st.nodeId = ch.nodes[idx + 1].id;
        this.renderVN();
        return;
      }
      // end of chapter → next chapter or ending auto
      const chs = this.data.story.characters[st.charId].chapters;
      if (st.chapterIdx < chs.length - 1) {
        st.chapterIdx++; st.nodeId = chs[st.chapterIdx].nodes[0].id;
        this.store.storySave(st.charId);
        this.renderVN();
      } else {
        const endId = this.resolveEnding('auto').id;
        this.showEndingCard(endId);
      }
    }
    showEndingCard(endingId) {
      const ch = this.data.story.characters[this.story.charId];
      const cur = this.store.story(this.story.charId);
      const ending = ch.endings.find(e => e.id === endingId) || ch.endings[ch.endings.length - 1];
      this.el.vnChoices.innerHTML = '';
      this.el.vnSpeaker.textContent = this.t('story.endingTitle');
      this.el.vnText.textContent = '【' + this.pick(ending.title) + '】\n' + this.pick(ending.text);
      this.el.vnPortrait.classList.add('hidden');
      this.el.vnHint.classList.add('hidden');
      cur.done = true; cur.ending = ending.id; cur.endingsFound = cur.endingsFound || [];
      if (!cur.endingsFound.includes(ending.id)) cur.endingsFound.push(ending.id);
      this.store.storySave(this.story.charId);
      const back = document.createElement('button'); back.className = 'vn-choice'; back.type = 'button'; back.textContent = this.t('story.toStoryList');
      back.addEventListener('click', () => this.closeStory());
      this.el.vnChoices.appendChild(back);
      const again = document.createElement('button'); again.className = 'vn-choice'; again.type = 'button'; again.textContent = '↻ ' + this.t('story.playAgain');
      again.addEventListener('click', () => { this.openStory(this.story.charId, true); });
      this.el.vnChoices.appendChild(again);
    }
    startStoryBattle(node) {
      this.storyBattle = { charId: this.story.charId, winNext: node.winNext, loseNext: node.loseNext };
      const p1 = this.story.charId; // the story's protagonist fights for the player
      this.beginCombat({ mode: 'story', sub: '1p', p1: p1, p2: node.opponent, difficulty: node.difficulty || 'normal', aiArchetype: node.aiArchetype || 'counter', stage: node.stage || 'seoul-rooftop', bodyWear: false });
    }
    storyAfterBattle() {
      const sb = this.storyBattle; if (!sb) { this.leaveCombat(true); return; }
      const win = !!(this.lastResult && this.lastResult.winner === 0);
      this.leaveCombat(false);
      this.el.story.classList.remove('hidden');
      this.el.hub.classList.add('hidden');
      this.story = { charId: sb.charId, chapterIdx: this.store.story(sb.charId).chapterIdx || 0, nodeId: win ? sb.winNext : sb.loseNext };
      this.storyBattle = null;
      const cur = this.store.story(sb.charId);
      if (win) cur.wins++; else cur.losses++;
      this.store.storySave(sb.charId);
      this.renderVN();
    }
    showToast(msg) {
      let el = document.getElementById('vnToast');
      if (!el) { el = document.createElement('div'); el.id = 'vnToast'; el.className = 'vn-toast'; this.el.story.appendChild(el); }
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this._vnToastT);
      this._vnToastT = setTimeout(() => el.classList.add('hidden'), 2600);
    }
    vnBoxClick() {
      const node = this.curNode();
      if (node && node.type === 'line') this.advanceVN();
    }

    /* ============================================================ Touch controls (v1.2) */
    /** Independent per-pointer touch layer:
     *  - left virtual analog stick: its own pointerId (drag = 8-way analog with deadzone + moving thumb knob)
     *  - right action buttons: Map(pointerId -> btnName) + per-button pointer counts, so the stick and any
     *    buttons (or two buttons) work at the exact same time with different fingers.
     *  Uses Pointer Events with pointer capture; falls back to Touch Events (identifier) where PointerEvent is absent.
     */
    bindTouch() {
      const adapter = this.adapter;
      const pad = this.el.dpad;
      const knob = this.el.dpKnob;
      const hasPE = !!window.PointerEvent;
      const state = this.touchState = { stickId: null, btnPtrs: new Set(), btnMap: new Map(), counts: {} };

      const clearDirs = () => {
        for (const d of ['left', 'right', 'up', 'down']) {
          adapter.setTouch(0, d, false);
          if (this.el.dpCells && this.el.dpCells[d]) this.el.dpCells[d].classList.remove('active');
        }
      };

      const applyStick = (cx, cy) => {
        const r = pad.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const dx = (cx - (r.left + r.width / 2)) / (r.width / 2);
        const dy = (cy - (r.top + r.height / 2)) / (r.height / 2);
        const mag = Math.hypot(dx, dy);
        const cl = mag > 1 ? 1 / mag : 1;
        if (knob) knob.style.transform = 'translate(' + (dx * cl * r.width * 0.27).toFixed(1) + 'px,' + (dy * cl * r.height * 0.27).toFixed(1) + 'px)';
        const dead = 0.30;
        const L = dx < -dead, R = dx > dead, U = dy < -dead, D = dy > dead;
        adapter.setTouch(0, 'left', L); adapter.setTouch(0, 'right', R); adapter.setTouch(0, 'up', U); adapter.setTouch(0, 'down', D);
        if (this.el.dpCells) {
          if (this.el.dpCells.left) this.el.dpCells.left.classList.toggle('active', L);
          if (this.el.dpCells.right) this.el.dpCells.right.classList.toggle('active', R);
          if (this.el.dpCells.up) this.el.dpCells.up.classList.toggle('active', U);
          if (this.el.dpCells.down) this.el.dpCells.down.classList.toggle('active', D);
        }
        if (L || R || U || D) this.firstGesture();
      };

      const releaseStick = () => {
        state.stickId = null;
        pad.classList.remove('on');
        if (knob) knob.style.transform = '';
        clearDirs();
      };

      // ---- stick: only the pointer that started on the pad drives it (a second finger on the pad is ignored) ----
      const stickDown = (e) => {
        if (state.stickId !== null && state.stickId !== e.pointerId) return;
        e.preventDefault();
        state.stickId = e.pointerId;
        if (hasPE) { try { pad.setPointerCapture(e.pointerId); } catch (err) {} }
        pad.classList.add('on');
        applyStick(e.clientX, e.clientY);
        this.firstGesture();
      };
      const stickMove = (e) => { if (state.stickId === e.pointerId) { e.preventDefault(); applyStick(e.clientX, e.clientY); } };
      const stickEnd = (e) => { if (state.stickId === e.pointerId) releaseStick(); };
      if (hasPE) {
        pad.addEventListener('pointerdown', stickDown);
        pad.addEventListener('pointermove', stickMove);
        pad.addEventListener('pointerup', stickEnd);
        pad.addEventListener('pointercancel', stickEnd);
        pad.addEventListener('lostpointercapture', stickEnd);
      } else {
        const wrapT = (fn) => (e) => {
          e.preventDefault();
          const list = e.changedTouches;
          for (let i = 0; i < list.length; i++) { const c = list[i]; fn({ pointerId: 't' + c.identifier, clientX: c.clientX, clientY: c.clientY, preventDefault() {} }); }
        };
        pad.addEventListener('touchstart', wrapT(stickDown), { passive: false });
        pad.addEventListener('touchmove', wrapT(stickMove), { passive: false });
        pad.addEventListener('touchend', wrapT(stickEnd), { passive: false });
        pad.addEventListener('touchcancel', wrapT(stickEnd), { passive: false });
      }
      pad.addEventListener('contextmenu', e => e.preventDefault());

      // ---- right-side action buttons: independent pointerId map (true multi-touch) ----
      const setBtn = (pid, btn) => {
        const name = btn ? btn.dataset.btn : null;
        const cur = state.btnMap.get(pid) || null;
        if (cur === name) return;
        if (cur) {
          state.counts[cur] = Math.max(0, (state.counts[cur] || 0) - 1);
          if (state.counts[cur] === 0) {
            adapter.setTouch(0, cur, false);
            const old = this.el.abtns.find(b => b.dataset.btn === cur);
            if (old) old.classList.remove('active');
          }
        }
        if (name) {
          state.btnMap.set(pid, name);
          state.counts[name] = (state.counts[name] || 0) + 1;
          if (state.counts[name] === 1) { adapter.setTouch(0, name, true); btn.classList.add('active'); }
          this.firstGesture();
        } else {
          state.btnMap.delete(pid);
        }
      };
      const hitBtn = (x, y) => {
        const el = document.elementFromPoint(x, y);
        const b = el && el.closest ? el.closest('.abtn') : null;
        return (b && this.el.abtns.indexOf(b) >= 0) ? b : null;
      };
      this.el.abtns.forEach(btn => {
        const down = (e) => {
          e.preventDefault(); e.stopPropagation();
          if (hasPE) { try { btn.setPointerCapture(e.pointerId); } catch (err) {} }
          state.btnPtrs.add(e.pointerId);
          setBtn(e.pointerId, btn);
        };
        const move = (e) => {
          if (!state.btnPtrs.has(e.pointerId)) return;
          // thumb roll: pointer capture keeps events on the origin button, so hit-test what is under the finger
          setBtn(e.pointerId, hitBtn(e.clientX, e.clientY));
        };
        const up = (e) => {
          if (!state.btnPtrs.has(e.pointerId)) return;
          setBtn(e.pointerId, null);
          state.btnPtrs.delete(e.pointerId);
        };
        if (hasPE) {
          btn.addEventListener('pointerdown', down);
          btn.addEventListener('pointermove', move);
          btn.addEventListener('pointerup', up);
          btn.addEventListener('pointercancel', up);
          btn.addEventListener('lostpointercapture', up);
        } else {
          const wrapB = (fn) => (e) => {
            e.preventDefault(); e.stopPropagation();
            const list = e.changedTouches;
            for (let i = 0; i < list.length; i++) { const c = list[i]; fn({ pointerId: 't' + c.identifier, clientX: c.clientX, clientY: c.clientY, preventDefault() {}, stopPropagation() {} }); }
          };
          btn.addEventListener('touchstart', wrapB((e) => { state.btnPtrs.add(e.pointerId); setBtn(e.pointerId, btn); }), { passive: false });
          btn.addEventListener('touchmove', wrapB(move), { passive: false });
          btn.addEventListener('touchend', wrapB(up), { passive: false });
          btn.addEventListener('touchcancel', wrapB(up), { passive: false });
        }
        btn.addEventListener('contextmenu', e => e.preventDefault());
      });
      // story box click to advance
      this.el.story.addEventListener('click', (e) => {
        if (e.target.closest('.vn-choice') || e.target.closest('#vnExit')) return;
        this.vnBoxClick();
      });
    }

    /** Releases every touch pointer held by the control layer (round end / pause / leave / blur / hidden). */
    resetTouchState() {
      const st = this.touchState;
      if (st) { st.stickId = null; st.btnPtrs.clear(); st.btnMap.clear(); st.counts = {}; }
      if (this.el.dpad) this.el.dpad.classList.remove('on');
      if (this.el.dpKnob) this.el.dpKnob.style.transform = '';
      if (this.el.dpCells) for (const d of ['left', 'right', 'up', 'down']) if (this.el.dpCells[d]) this.el.dpCells[d].classList.remove('active');
      if (this.el.abtns) for (const b of this.el.abtns) b.classList.remove('active');
      if (this.adapter) this.adapter.clearTouch();
    }

    /** Feedback when the v1.2 special gate refuses a press (meter <50 / cooldown / stamina): shake + tick, no meter or stamina spent. */
    onSpecialDenied(f, reason) {
      if (f && f.index !== 0) return;
      const btn = this.el.btnSpecial;
      if (btn) {
        btn.classList.remove('deny'); void btn.offsetWidth; btn.classList.add('deny');
        clearTimeout(this._spDenyT); this._spDenyT = setTimeout(() => btn.classList.remove('deny'), 340);
      }
      if (reason === 'meter' && this.el.p1Super && this.el.p1Super.parentElement) {
        const bar = this.el.p1Super.parentElement;
        bar.classList.remove('deny'); void bar.offsetWidth; bar.classList.add('deny');
        clearTimeout(this._spBarDenyT); this._spBarDenyT = setTimeout(() => bar.classList.remove('deny'), 340);
      }
      try { this.audio.play('sfx-ui', { vol: reason === 'meter' ? 0.4 : 0.55, rate: reason === 'meter' ? 0.62 : 0.9 }); } catch (e) {}
    }

    firstGesture() {
      this.audio.unlock();
      if (!this._bgmStarted) { this._bgmStarted = true; this.audio.startBgm(); }
      this.tryLockLandscape();
    }
    /** Ask for landscape where the browser allows it (Android Chrome fullscreen / installed PWA).
     *  iOS Safari exposes no Screen Orientation lock, so there the portrait guide does the job. */
    tryLockLandscape() {
      if (this._orientLockTried) return; this._orientLockTried = true;
      try {
        const so = window.screen && window.screen.orientation;
        if (so && typeof so.lock === 'function') { const p = so.lock('landscape'); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
    }

    bindGlobal() {
      const gesture = () => { this.firstGesture(); };
      window.addEventListener('pointerdown', gesture, { capture: true, passive: true });
      window.addEventListener('keydown', gesture, { capture: true });
      // drop any held touch pointers when the app loses focus or is hidden (no stuck stick/buttons)
      const dropTouches = () => this.resetTouchState();
      window.addEventListener('blur', dropTouches);
      window.addEventListener('pagehide', dropTouches);
      document.addEventListener('visibilitychange', () => { if (document.hidden) dropTouches(); });
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          if (!this.el.story.classList.contains('hidden')) { this.closeStory(); return; }
          if (document.body.classList.contains('in-match')) { this.leaveCombat(true); return; }
        }
        if (!this.el.story.classList.contains('hidden')) {
          if (e.code === 'Space' || e.code === 'Enter') { const n = this.curNode(); if (n && n.type === 'line') { e.preventDefault(); this.advanceVN(); } }
        }
      });
      const stopZoom = (e) => { e.preventDefault(); };
      ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, stopZoom, { passive: false }));
      document.addEventListener('dblclick', stopZoom, { passive: false });
    }

    /* ============================================================ viewport */
    setupViewport() {
      const apply = () => this.applyViewportMetrics();
      this._applyViewport = apply;
      // iOS Safari reports the OLD width/height while its rotation animation is still running, so
      // re-measure as it settles: 60/100/300/560ms (100ms & 300ms are the reliable ones on iOS).
      const settle = () => {
        apply();
        for (let i = 0; i < this._vpTimers.length; i++) clearTimeout(this._vpTimers[i]);
        this._vpTimers = [60, 100, 300, 560].map(ms => setTimeout(apply, ms));
      };
      this._settleViewport = settle;
      window.addEventListener('resize', apply);
      window.addEventListener('orientationchange', settle);
      window.addEventListener('pageshow', settle);
      window.addEventListener('focus', apply);
      document.addEventListener('visibilitychange', () => { if (!document.hidden) settle(); });
      if (window.visualViewport) { window.visualViewport.addEventListener('resize', apply); window.visualViewport.addEventListener('scroll', apply); }
      if (window.screen && window.screen.orientation && window.screen.orientation.addEventListener) window.screen.orientation.addEventListener('change', settle);
      if (window.matchMedia) {
        const mq = window.matchMedia('(orientation: portrait)');
        if (mq && mq.addEventListener) mq.addEventListener('change', settle);
        else if (mq && mq.addListener) mq.addListener(settle);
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
        // Mid-rotation on iOS the visualViewport can still carry the old orientation while the layout box
        // has already switched: use the layout box for that instant, the re-measure picks up the settled vv.
        const vvLand = vv.width > vv.height, iwLand = iw > ih;
        if (iw > 0 && ih > 0 && vvLand !== iwLand) { w = iw; h = ih; }
        else {
          w = vv.width; h = vv.height;
          // pinch-zoom (scale > 1) shrinks the visual viewport below the layout box: keep the smaller box
          if (iw > 0) w = Math.min(w, iw);
          if (ih > 0) h = Math.min(h, ih);
          ox = vv.offsetLeft || 0; oy = vv.offsetTop || 0;
        }
      } else { w = iw || 360; h = ih || 640; }
      w = Math.max(240, Math.round(w * 100) / 100);
      h = Math.max(200, Math.round(h * 100) / 100);
      root.style.setProperty('--app-w', w + 'px');
      root.style.setProperty('--app-h', h + 'px');
      root.style.setProperty('--app-x', ox + 'px');
      root.style.setProperty('--app-y', oy + 'px');
      this.vp = { w: w, h: h, ox: ox, oy: oy };
      this._vpReady = true;
      this.onResize();
    }
    onResize() {
      if (!this._vpReady) return;
      const w = this.vp.w, h = this.vp.h;
      this.game.resize(w, h);
      const portrait = h > w;
      // Rotating to landscape immediately hides the portrait guide; back in portrait it returns
      // unless the player chose "play in portrait anyway" in this session.
      this.el.rotateHint.classList.toggle('hidden', !(portrait && !this._hintOff));
      const coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || (navigator.maxTouchPoints || 0) > 0 || ('ontouchstart' in window) || /[?&]touch=1/.test(location.search);
      this.touchMode = !!coarse;
      document.body.classList.toggle('touch-on', this.touchMode);
    }

    /* ============================================================ hooks from engine */
    bindHooks() {
      const self = this;
      this.game.hooks = {
        announce(text, cls, dur) { self.announce(text, cls, dur); },
        result(info) { self.onResult(info); },
        roundReset() { self.onRoundReset(); },
        onFrameData(fd) { self.updateTrainPanel(fd); },
        onCombo() {},
        onSpecialDenied(f, reason) { self.onSpecialDenied(f, reason); }
      };
    }
    onRoundReset() {
      const g = this.game; if (!g.fighters.length) return;
      const c0 = g.fighters[0].combatant, c1 = g.fighters[1].combatant;
      this.el.p1Portrait.src = c0.portrait; this.el.p2Portrait.src = c1.portrait;
      this.el.p1Name.textContent = this.pick(c0.names); this.el.p2Name.textContent = this.pick(c1.names);
      this.el.p1Tag.textContent = c0.custom ? this.t('combat.customTag') : ''; this.el.p2Tag.textContent = c1.custom ? this.t('combat.customTag') : '';
      for (let i = 0; i < 2; i++) { this.trail[i].pct = 100; this.trail[i].prev = 100; this.trail[i].hold = 0; }
      this.el.p1Combo.classList.remove('on'); this.el.p2Combo.classList.remove('on');
      this.el.result.classList.add('hidden');
      clearTimeout(this._resT);
      if (g.cfg.mode === 'training') { this.el.trainData.innerHTML = `<div style="grid-column:1/3" class="tiny">${this.t('combat.noData')}</div>`; }
    }
    clearAnnounce() { clearTimeout(this._annT); this.el.announce.className = 'announce'; this.el.announce.textContent = ''; }
    announce(text, cls, dur) {
      const el = this.el.announce; el.className = 'announce'; el.textContent = text; void el.offsetWidth;
      const ms = Math.max(350, (dur || 60) * 16.67);
      el.style.setProperty('--dur', ms + 'ms');
      el.classList.add('show', 'cls-' + cls);
      clearTimeout(this._annT); this._annT = setTimeout(() => { el.classList.remove('show'); }, ms + 40);
    }

    /* ---------------- result flow ---------------- */
    onResult(info) {
      this.lastResult = info;
      const g = this.game; const mode = g.cfg.mode; const win = info.winner === 0; const t = this.t; const S = this.store;
      const p1 = g.fighters[0].combatant;
      let note = '';
      if (mode === 'free') {
        S.recordMatch(win);
        const reward = win ? 40000 : 8000, xp = win ? 25 : 8;
        S.addMoney(reward); S.addFatigue(10);
        const r = S.addMastery(this.artIdOf(p1), xp);
        note = t('world.playedMatch', { money: reward }) + ' · ' + t('story.masteryGain', { n: xp });
        if (r.leveledUp) note += '\n' + t('world.levelUp', { art: this.pick(S.artName(this.artIdOf(p1))), lv: r.after.level, name: I18N.lang === 'ko' ? r.after.nameKo : r.after.nameEn });
      } else if (mode === 'arcade') {
        if (win) {
          const last = this.arcade && this.arcade.idx >= this.arcade.bouts.length - 1;
          const reward = last ? 150000 : 30000; const xp = last ? 80 : 30;
          S.addMoney(reward); S.addFatigue(12);
          const r = S.addMastery(this.artIdOf(p1), xp);
          note = (last ? t('world.arcadeReward', { money: reward }) : t('world.playedMatch', { money: reward })) + ' · ' + t('story.masteryGain', { n: xp });
          if (r.leveledUp) note += '\n' + t('world.levelUp', { art: this.pick(S.artName(this.artIdOf(p1))), lv: r.after.level, name: I18N.lang === 'ko' ? r.after.nameKo : r.after.nameEn });
          if (last) { S.data.records.arcadeClears++; S.recordMatch(true); S.data.records.bestArcade = this.arcade.bouts.length; }
          this._arcadeLastWin = last;
        } else { S.recordMatch(false); S.addMoney(5000); note = t('world.playedMatch', { money: 5000 }); this._arcadeLastWin = false; }
        S.save();
      } else if (mode === 'story') {
        S.recordMatch(win);
        note = win ? t('story.battleWin') : t('story.battleLose');
      } else if (mode === 'online') {
        note = t('online.matchOver');
      }
      // v1.5: play-coin reward + trial-end notice (coins only unlock content — never stats: non-P2W)
      if (WM.Monetization && mode !== 'training') {
        const twoPLocal = mode === 'free' && g.cfg.sub === '2p';
        const arcFinal = mode === 'arcade' && win && this.arcade && this.arcade.idx >= this.arcade.bouts.length - 1;
        const cr = WM.Monetization.rewardMatch(mode, win, { twoP: twoPLocal, final: arcFinal });
        if (cr && cr.coins > 0) note += (note ? '\n' : '') + '🪙 +' + cr.coins;
        if (this._trialUsed && this._trialUsed.length && mode !== 'online') {
          const names = this._trialUsed.map(k => {
            const f = g.fighters.find(x => x.key === k);
            return f ? this.pick(f.combatant.names) : k;
          }).join(', ');
          note += (note ? '\n' : '') + t('shop.trialEnd') + (names ? ' (' + names + ')' : '');
        }
      }
      this._resNote = note;
      clearTimeout(this._resT);
      this._resT = setTimeout(() => this.renderResult(), 1150);
    }
    artIdOf(combatant) {
      if (combatant.custom) {
        const id = combatant.key.replace('custom:', '');
        const f = this.store.data.customFighters.find(x => x.id === id);
        return (f && f.primaryArt) || 'taekwondo';
      }
      return ({ doyun: 'taekwondo', ren: 'kyokushin', arun: 'muaythai', rafael: 'bjj', mikhail: 'sambo' })[combatant.id] || 'taekwondo';
    }
    renderResult() {
      const info = this.lastResult; if (!info) return;
      const t = this.t; const g = this.game; const mode = g.cfg.mode; const win = info.winner === 0;
      const twoP = (mode === 'free' && g.cfg.sub === '2p') || mode === 'online';
      let banner;
      if (twoP) banner = win ? t('combat.p1Win') : t('combat.p2Win');
      else banner = win ? t('combat.youWin') : t('combat.youLose');
      let sub = (info.perfect ? t('combat.perfect') + ' · ' : '') + info.score[0] + ' - ' + info.score[1];
      if (mode === 'arcade' && win) sub = (this._arcadeLastWin ? t('combat.arcadeClear') + ' · ' : t('combat.arcadeBout', { n: (this.arcade ? this.arcade.idx + 1 : 1), total: (this.arcade ? this.arcade.bouts.length : 4) }) + ' · ') + sub;
      this.el.resBanner.textContent = banner;
      this.el.resBanner.className = 'res-banner ' + ((!twoP && !win) ? 'lose' : 'win');
      this.el.resSub.textContent = sub;
      this.el.resNote.textContent = this._resNote || '';
      // buttons per mode
      this.el.rematchBtn.classList.add('hidden'); this.el.nextBoutBtn.classList.add('hidden'); this.el.continueBtn.classList.add('hidden');
      this.el.toHubBtn.classList.remove('hidden');
      if (mode === 'story') {
        this.el.continueBtn.classList.remove('hidden');
        this.el.rematchBtn.classList.remove('hidden');
      } else if (mode === 'arcade') {
        if (win && this.arcade && this.arcade.idx < this.arcade.bouts.length - 1) this.el.nextBoutBtn.classList.remove('hidden');
        this.el.rematchBtn.classList.remove('hidden');
      } else if (mode === 'free') {
        this.el.rematchBtn.classList.remove('hidden');
      }
      // v1.5 rewarded continue slot: only after a defeat in 1P free/arcade (never during combat, never online / 2P)
      if (this.el.rewardContinueBtn) {
        const canCont = !win && !twoP && (mode === 'free' || mode === 'arcade') && !!WM.Monetization;
        this.el.rewardContinueBtn.classList.toggle('hidden', !canCont);
      }
      this.el.result.classList.remove('hidden');
      if (WM.Monetization) WM.Monetization.refreshUi();
      this.audio.sfx(win ? 'sfx-train' : 'sfx-ui');
    }

    /* ---------------- training frame data ---------------- */
    updateTrainPanel(fd) {
      if (!this.el.trainData) return;
      const t = this.t;
      const resLabel = { hit: t('combat.resultHit'), block: t('combat.resultBlock'), parry: t('combat.resultParry'), grab: t('combat.resultGrab') }[fd.result] || fd.result;
      const adv = (fd.advantage > 0 ? '+' : '') + fd.advantage;
      this.el.trainData.innerHTML = `
        <div><b>${t('combat.startup')}</b><span>${fd.startup}f</span></div>
        <div><b>${t('combat.active')}</b><span>${fd.active}f</span></div>
        <div><b>${t('combat.recovery')}</b><span>${fd.recovery}f</span></div>
        <div><b>${t('combat.total')}</b><span>${fd.total}f</span></div>
        <div><b>${t('combat.advantage')}</b><span style="color:${fd.advantage >= 0 ? '#7dffb0' : '#ff8a7a'}">${adv}f</span></div>
        <div><b>${t('combat.hitstun')}</b><span>${fd.hitstun}f</span></div>
        <div><b>${t('combat.damage')}</b><span>${fd.dmg}</span></div>
        <div><b>${resLabel}</b><span>${fd.kind}</span></div>`;
    }

    /* ---------------- HUD per frame ---------------- */
    updateHud(force) {
      if (!document.body.classList.contains('in-match')) return;
      const g = this.game; if (!g.fighters.length) return;
      for (let i = 0; i < 2; i++) {
        const f = g.fighters[i];
        const hpPct = Math.max(0, Math.min(100, f.hp / f.maxHp * 100));
        const tr = this.trail[i];
        if (hpPct > tr.pct) { tr.pct = hpPct; tr.hold = 0; }
        else if (hpPct < tr.pct) { if (tr.prev > hpPct + 0.01) tr.hold = 26; if (tr.hold > 0) tr.hold--; else tr.pct = Math.max(hpPct, tr.pct - 0.85); }
        tr.prev = hpPct;
        const p = i === 0 ? 'p1' : 'p2';
        const fill = this.el[p + 'Hp'], trail = this.el[p + 'Trail'], sup = this.el[p + 'Super'], combo = this.el[p + 'Combo'], st = this.el[p + 'Stamina'];
        fill.style.width = hpPct.toFixed(1) + '%';
        trail.style.width = tr.pct.toFixed(1) + '%';
        sup.style.width = Math.max(0, Math.min(100, f.super)).toFixed(0) + '%';
        st.style.width = Math.max(0, Math.min(100, f.stamina)).toFixed(0) + '%';
        st.classList.toggle('low', f.stamina < 25);
        if (fill.parentElement) fill.parentElement.classList.toggle('low', hpPct <= 25);
        if (sup.parentElement) sup.parentElement.classList.toggle('max', f.super >= 100);
        const showCombo = f.comboCount >= 2 && f.comboTimer > 0 && (g.state === 'fight' || g.state === 'ko');
        if (showCombo) { const txt = f.comboCount + ' ' + this.t('combat.hit'); if (combo.textContent !== txt) combo.textContent = txt; combo.classList.add('on'); }
        else combo.classList.remove('on');
        const pips = this.el[p + 'Pips'].children;
        for (let k = 0; k < pips.length; k++) pips[k].classList.toggle('on', g.roundWins[i] > k);
        // 6-part body damage micro-badges
        const zroot = this.el[p + 'Zones'];
        for (const z of zroot.children) {
          const zone = z.dataset.zone;
          const ratio = Math.min(1, (f.partDamage[zone] || 0) / Math.max(1, f.maxHp) / 0.5);
          const bar = z.querySelector('i');
          if (bar) bar.style.width = Math.round(ratio * 100) + '%';
          z.classList.toggle('warn', ratio >= 0.45 && ratio < 0.8);
          z.classList.toggle('hurt', ratio >= 0.8);
        }
      }
      const secs = g.cfg.mode === 'training' ? 99 : (g.state === 'intro' ? 99 : Math.max(0, Math.ceil(g.timerFrames / 60)));
      const txt = (secs < 10 ? '0' : '') + secs;
      if (this.el.timer.textContent !== txt) this.el.timer.textContent = txt;
      this.el.timer.classList.toggle('low', secs <= 10 && g.state === 'fight' && g.cfg.mode !== 'training');
      const tag = g.cfg.mode === 'training' ? this.t('combat.trainingTitle') : (g.round >= 3 ? this.t('combat.finalRound') : (this.t('combat.round') + ' ' + g.round));
      if (this.el.roundTag.textContent !== tag) this.el.roundTag.textContent = tag;
      if (this.el.btnSpecial) {
        const btn = this.el.btnSpecial;
        const s0 = g.fighters[0].super;
        const pct = Math.round(Math.max(0, Math.min(100, s0)));
        btn.classList.toggle('locked', pct < 50);
        btn.classList.toggle('ready', pct >= 50 && pct < 100);
        btn.classList.toggle('max', pct >= 100);
        if (this._spPct !== pct) { this._spPct = pct; btn.style.setProperty('--sp', pct + '%'); }
        const tag = pct >= 100 ? 'EX' : (pct >= 50 ? '' : '50%');
        if (this.el.spTag && this.el.spTag.textContent !== tag) this.el.spTag.textContent = tag;
        const tip = this.t('combat.btnSpecialTip');
        if (btn.title !== tip) btn.title = tip;
      }
      // leaving the fight (K.O. / round end / match end): release any held touch pointers so nothing sticks
      if (this._hudGState !== g.state) {
        this._hudGState = g.state;
        if (g.state === 'ko' || g.state === 'roundEnd' || g.state === 'matchEnd') this.resetTouchState();
      }
    }

    /* ---------------- i18n / misc ---------------- */
    applyLang() {
      I18N.apply(document);
      this.el.abtns.forEach(btn => { const lbl = btn.querySelector('.lbl'); const key = { light: 'combat.btnLight', heavy: 'combat.btnHeavy', guard: 'combat.btnGuard', grab: 'combat.btnGrab', special: 'combat.btnSpecial' }[btn.dataset.btn]; if (lbl && key) lbl.textContent = this.t(key); });
      if (this.el.btnSpecial) {
        const tip = this.t('combat.btnSpecialTip');
        this.el.btnSpecial.title = tip;
        this.el.btnSpecial.setAttribute('aria-label', this.t('combat.btnSpecial') + ' · ' + tip);
      }
      this.updateMuteUi();
      this.updateWallet();
      if (WM.Monetization) WM.Monetization.refreshUi();
      // re-render dynamic views
      if (!this.el.hub.classList.contains('hidden')) this.renderTab();
      if (this.story && !this.el.story.classList.contains('hidden')) this.renderVN();
      if (this.lastResult && !this.el.result.classList.contains('hidden')) this.renderResult();
    }
    updateMuteUi() {
      const m = this.audio.muted;
      if (this.el.muteBtn) {
        this.el.muteBtn.classList.toggle('off', m);
        const waves = this.el.muteBtn.querySelector('.waves'); const slash = this.el.muteBtn.querySelector('.slash');
        if (waves) waves.style.display = m ? 'none' : ''; if (slash) slash.style.display = m ? '' : 'none';
      }
    }
    setProgress(done, total) { if (this.el.loadBar) this.el.loadBar.style.width = (total > 0 ? Math.min(100, Math.round(done / total * 100)) : 0) + '%'; }
    finishLoading() {
      this.el.loading.classList.add('done');
      setTimeout(() => { this.el.loading.classList.add('hidden'); }, 420);
      this.updateMuteUi(); this.applyLang();
    }
  }

  /* mitt drill helper (defined out of the class for readability) */
  function regularMitt(stage) {
    const t = this.t;
    stage.innerHTML = `<div class="drill-msg" id="mittMsg">${t('world.drillMitt')} 0/3</div>
      <div class="mitt-track" id="mittTrack"><div class="mitt-zone" id="mittZone"></div><div class="mitt-mark" id="mittMark"></div></div>
      <div class="tiny">${t('world.drillMittDesc')}</div>`;
    const track = stage.querySelector('#mittTrack'); const zone = stage.querySelector('#mittZone'); const mark = stage.querySelector('#mittMark');
    const zpos = 25 + Math.random() * 45; const zw = 24;
    zone.style.left = zpos + '%'; zone.style.width = zw + '%';
    const d = this.drill = { kind: 'mitt', x: 4, dir: 1, speed: 1.35, tries: 0, hits: 0, raf: 0, last: performance.now() };
    const step = (now) => {
      if (this.drill !== d) return;
      const dt = Math.min(60, now - d.last); d.last = now;
      d.x += d.dir * d.speed * dt / 16.67 * 0.9;
      if (d.x >= 100) { d.x = 100; d.dir = -1; } if (d.x <= 0) { d.x = 0; d.dir = 1; }
      mark.style.left = Math.max(0, Math.min(98, d.x)) + '%';
      d.raf = requestAnimationFrame(step);
    };
    d.raf = requestAnimationFrame(step);
    const attempt = (e) => {
      e.preventDefault();
      if (this.drill !== d || d.tries >= 3) return;
      d.tries++;
      const inZone = d.x >= zpos && d.x <= zpos + zw;
      if (inZone) { d.hits++; this.audio.sfx('sfx-light'); } else this.audio.sfx('sfx-ui');
      stage.querySelector('#mittMsg').textContent = t('world.drillMitt') + ' ' + d.tries + '/3';
      if (d.tries >= 3) {
        cancelAnimationFrame(d.raf);
        const acc = Math.round(d.hits / 3 * 100);
        this.store.setBest('mittBest', acc);
        this.finishDrill('mitt', Math.max(6, Math.round(acc / 100 * 34) + 6));
      }
    };
    track.addEventListener('pointerdown', attempt);
  }

  WM.UI = UI;
  WM.REGIONS = REGIONS;
})();
