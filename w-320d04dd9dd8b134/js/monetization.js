/* WORLD MARTIAL ARTS : LEGACY — monetization.js (v1.5)
 * Non-P2W partial-paid design (cost 0 — no real SDK / server / account required):
 *   - Free roster: doyun, ren (always unlocked)
 *   - arun: free route guaranteed — play coins (match rewards) OR one rewarded ad
 *   - rafael / mikhail: individual SKU (char_rafael / char_mikhail) OR season pass 1 OR 1-match rewarded trial
 *   - season_pass_1: rafael + mikhail + golden aura (cosmetic)
 *   - remove_ads: hides the menu/result banner slot (there are NEVER ads during combat)
 *   - 3 cosmetic auras: zero combat stat change (render-only), coins / rewarded ad
 * Everything is honest about its state: no billing/ads SDK is wired yet, so all purchases/ads run in an
 * explicit SANDBOX / TEST MODE (no real charges) badged in the shop UI.
 *
 * Native bridge hooks for a future Android build (Google Play Billing / AdMob plugin):
 *   window.NativeBilling = { isAvailable(): bool, purchase(skuId): '{ "ok": true }' | '{ "ok": false, "error": "..." }' }
 *   window.NativeAds     = { isAvailable(): bool, showRewarded(placement): bool, showBanner(), hideBanner() }
 *     → native rewarded completion calls window.__onNativeAdEvent({ placement, ok })
 * When a bridge reports isAvailable() === true, this module delegates to it instead of the sandbox.
 */
(function () {
  'use strict';
  const WM = window.WM;
  const KEY = 'wm_v15_monetization';
  const AD_SIM_MS = 900;

  /* ---------------- catalog (mirrors play-store-kit/monetization-sku-table.md) ---------------- */
  const SKUS = {
    char_rafael:   { id: 'char_rafael',   kind: 'character', usd: '$0.99', krw: '₩1,400', usdNum: 0.99, krwNum: 1400, grants: ['char_rafael', 'rafael'] },
    char_mikhail:  { id: 'char_mikhail',  kind: 'character', usd: '$0.99', krw: '₩1,400', usdNum: 0.99, krwNum: 1400, grants: ['char_mikhail', 'mikhail'] },
    season_pass_1: { id: 'season_pass_1', kind: 'pass',      usd: '$3.99', krw: '₩5,500', usdNum: 3.99, krwNum: 5500, grants: ['season_pass_1', 'rafael', 'mikhail', 'aura_gold'] },
    remove_ads:    { id: 'remove_ads',    kind: 'no_ads',    usd: '$1.99', krw: '₩2,900', usdNum: 1.99, krwNum: 2900, grants: ['remove_ads'] }
  };
  const AURAS = {
    aura_flame: { id: 'aura_flame', name: { ko: '불꽃의 오라', en: 'Ember Aura' }, color: '#ff7a2a', color2: '#ffd166', coins: 150 },
    aura_azure: { id: 'aura_azure', name: { ko: '청람의 오라', en: 'Azure Aura' }, color: '#3fa9ff', color2: '#9fe8ff', coins: 150 },
    aura_gold:  { id: 'aura_gold',  name: { ko: '황금의 오라', en: 'Golden Aura' }, color: '#ffcf4d', color2: '#fff2b0', coins: 250 }
  };
  const CHARS = {
    doyun:   { free: true },
    ren:     { free: true },
    arun:    { coins: 200, ad: 'unlock_arun' },
    rafael:  { sku: 'char_rafael',  adTrial: 'trial_rafael',  pass: 'season_pass_1' },
    mikhail: { sku: 'char_mikhail', adTrial: 'trial_mikhail', pass: 'season_pass_1' }
  };
  const AD_REWARDS = {
    unlock_arun:    { kind: 'char',     id: 'arun' },
    trial_rafael:   { kind: 'trial',    id: 'rafael' },
    trial_mikhail:  { kind: 'trial',    id: 'mikhail' },
    aura_flame:     { kind: 'aura',     id: 'aura_flame' },
    aura_azure:     { kind: 'aura',     id: 'aura_azure' },
    aura_gold:      { kind: 'aura',     id: 'aura_gold' },
    coins:          { kind: 'coins',    n: 50 },
    continue:       { kind: 'continue' }
  };
  const COIN_REWARD = { freeWin: 60, freeLose: 20, arcadeWin: 60, arcadeFinal: 150, arcadeLose: 20, onlineWin: 40, onlineLose: 15, storyWin: 30, storyLose: 10 };

  function defaults() {
    return {
      version: 1, coins: 0,
      owned: { arun: false, rafael: false, mikhail: false, char_rafael: false, char_mikhail: false, season_pass_1: false, remove_ads: false, aura_flame: false, aura_azure: false, aura_gold: false },
      trials: { rafael: 0, mikhail: 0 },
      equippedAura: null,
      testUnlockAll: false,
      stats: { rewarded: 0, purchases: 0, trialMatches: 0, matches: 0 },
      created: Date.now()
    };
  }

  function t(k, v) { return WM.I18N ? WM.I18N.t(k, v) : k; }
  function pick(o) {
    if (o == null) return '';
    if (typeof o === 'string') return o;
    const l = WM.I18N ? WM.I18N.lang : 'ko';
    return o[l] != null ? o[l] : (o.ko != null ? o.ko : (o.en || ''));
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function el(id) { return document.getElementById(id); }

  const M = {
    KEY, SKUS, AURAS, CHARS, AD_REWARDS, COIN_REWARD, SANDBOX: true,
    state: defaults(),
    ui: null, audio: null,
    _pendingSku: null, _adResolve: null, _adTimer: null, _adPlacement: null, _focus: null, _bound: false,

    /* ============================================================ lifecycle */
    init(ctx) {
      ctx = ctx || {};
      this.ui = ctx.ui || null; this.audio = ctx.audio || null;
      this.load();
      this.bind();
      this.refreshUi();
      return this;
    },

    load() {
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
      const base = defaults();
      if (saved && saved.version === 1) {
        this.state = Object.assign(base, saved);
        this.state.owned = Object.assign(defaults().owned, saved.owned || {});
        this.state.trials = Object.assign(defaults().trials, saved.trials || {});
        this.state.stats = Object.assign(defaults().stats, saved.stats || {});
        this.state.coins = Math.max(0, Math.round(Number(this.state.coins) || 0));
        for (const k of Object.keys(this.state.trials)) this.state.trials[k] = Math.max(0, Math.min(9, Math.round(Number(this.state.trials[k]) || 0)));
      } else {
        this.state = base;
      }
      return this.state;
    },

    save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (e) {} },

    notify() {
      try { window.dispatchEvent(new CustomEvent('wm:monetization')); } catch (e) {}
      if (this.isShopOpen()) this.renderShop();
      this.refreshUi();
      if (WM.NetPlay && WM.NetPlay.el && WM.NetPlay.el.lobby && !WM.NetPlay.el.lobby.classList.contains('hidden')) { try { WM.NetPlay.render(); } catch (e) {} }
    },

    /* ============================================================ native bridge hooks */
    nativeBilling() {
      try { const nb = window.NativeBilling; return (nb && typeof nb.isAvailable === 'function' && nb.isAvailable()) ? nb : null; } catch (e) { return null; }
    },
    nativeAds() {
      try { const na = window.NativeAds; return (na && typeof na.isAvailable === 'function' && na.isAvailable()) ? na : null; } catch (e) { return null; }
    },
    isSandbox() { return !(this.nativeBilling() || this.nativeAds()); },

    /* ============================================================ ownership queries */
    coins() { return this.state.coins; },
    owns(id) { return !!this.state.owned[id] || !!this.state.testUnlockAll; },
    ownsSku(sku) { return !!this.state.owned[sku] || !!this.state.testUnlockAll; },
    charOwned(key) { return !!(CHARS[key] && CHARS[key].free) || !!this.state.owned[key] || !!this.state.owned['char_' + key] || !!this.state.testUnlockAll; },
    trialLeft(key) { return this.state.trials[key] || 0; },
    isTrial(key) { return !!CHARS[key] && !CHARS[key].free && !this.charOwned(key) && this.trialLeft(key) > 0; },
    isUnlocked(key) {
      if (String(key).indexOf('custom:') === 0) return true;
      const c = CHARS[key];
      if (!c) return true;
      if (c.free) return true;
      if (this.state.testUnlockAll) return true;
      if (this.charOwned(key)) return true;
      if (this.trialLeft(key) > 0) return true;
      return false;
    },
    isSelectable(key) { return !CHARS[key] || this.isUnlocked(key); },
    charState(key) {
      const c = CHARS[key]; if (!c) return 'free';
      if (c.free) return 'free';
      if (this.charOwned(key)) return 'owned';
      if (this.trialLeft(key) > 0) return 'trial';
      return 'locked';
    },
    firstSelectable(keys, exclude) {
      const list = (keys || []).filter(k => k !== exclude && this.isSelectable(k));
      if (list.length) return list[0];
      const any = (keys || []).find(k => this.isSelectable(k));
      return any || 'doyun';
    },
    hasAura(id) { return !!this.state.owned[id] || !!this.state.testUnlockAll; },
    adsRemoved() { return !!this.state.owned.remove_ads || !!this.state.testUnlockAll; },
    activeAura() {
      const id = this.state.equippedAura; if (!id) return null;
      if (!this.hasAura(id)) return null;
      return AURAS[id] || null;
    },
    /** cosmetic aura for game.js drawFighters — local player slot only (P1; client slot in online). Pure visual. */
    auraForFighter(f, game) {
      const a = this.activeAura(); if (!a) return null;
      let idx = 0;
      if (game && game.net && game.net.role === 'client') idx = 1;
      return f.index === idx ? a : null;
    },
    priceLabel(sku) {
      const s = SKUS[sku]; if (!s) return '';
      return (WM.I18N && WM.I18N.lang === 'en') ? s.usd : s.krw;
    },

    /* ============================================================ coins */
    addCoins(n) { this.state.coins = Math.max(0, Math.round(this.state.coins + Math.round(n || 0))); this.save(); this.notify(); return this.state.coins; },
    rewardMatch(mode, win, opts) {
      opts = opts || {};
      let n = 0;
      if (mode === 'free') { if (opts.twoP) return { coins: 0 }; n = win ? COIN_REWARD.freeWin : COIN_REWARD.freeLose; }
      else if (mode === 'arcade') { n = win ? (opts.final ? COIN_REWARD.arcadeFinal : COIN_REWARD.arcadeWin) : COIN_REWARD.arcadeLose; }
      else if (mode === 'online') { n = win ? COIN_REWARD.onlineWin : COIN_REWARD.onlineLose; }
      else if (mode === 'story') { n = win ? COIN_REWARD.storyWin : COIN_REWARD.storyLose; }
      if (n > 0) { this.state.coins += n; this.state.stats.matches++; this.save(); this.notify(); }
      return { coins: n };
    },

    /* ============================================================ trials (1-match rewarded trial) */
    consumeTrialForMatch(p1, p2) {
      const used = [];
      for (const k of [p1, p2]) {
        if (!k || !CHARS[k] || CHARS[k].free) continue;
        if (this.charOwned(k) || this.state.testUnlockAll) continue;
        if (this.trialLeft(k) > 0) { this.state.trials[k] = Math.max(0, this.state.trials[k] - 1); used.push(k); }
      }
      if (used.length) { this.state.stats.trialMatches++; this.save(); this.notify(); }
      return used;
    },

    /* ============================================================ grants */
    grantSku(sku) {
      const s = SKUS[sku]; if (!s) return { ok: false, reason: 'unknown_sku' };
      for (const g of s.grants) this.state.owned[g] = true;
      this.state.stats.purchases++;
      this.save(); this.notify();
      return { ok: true, sku: sku, grants: s.grants.slice() };
    },
    grantAd(placement) {
      const r = AD_REWARDS[placement]; if (!r) return { ok: false, reason: 'unknown_placement' };
      this.state.stats.rewarded++;
      if (r.kind === 'char') this.state.owned[r.id] = true;
      else if (r.kind === 'trial') this.state.trials[r.id] = Math.max(1, this.trialLeft(r.id));
      else if (r.kind === 'aura') { this.state.owned[r.id] = true; this.state.equippedAura = r.id; }
      else if (r.kind === 'coins') this.state.coins += r.n;
      this.save(); this.notify();
      return { ok: true, placement: placement, reward: r };
    },

    /* unlock with play coins (arun / cosmetic auras) */
    coinCost(id) { if (id === 'arun') return CHARS.arun.coins; return AURAS[id] ? AURAS[id].coins : null; },
    unlockWithCoins(id) {
      const cost = this.coinCost(id);
      if (cost == null) return { ok: false, reason: 'not_coin_item' };
      if (id === 'arun' ? this.charOwned('arun') : this.hasAura(id)) return { ok: false, reason: 'already_owned' };
      if (this.state.coins < cost) return { ok: false, reason: 'coins', need: cost, have: this.state.coins };
      this.state.coins -= cost;
      if (id === 'arun') this.state.owned.arun = true;
      else { this.state.owned[id] = true; this.state.equippedAura = id; }
      this.save(); this.notify();
      return { ok: true, id: id, cost: cost };
    },

    /* cosmetics equip */
    equipAura(id) {
      if (!AURAS[id] || !this.hasAura(id)) return { ok: false, reason: 'not_owned' };
      this.state.equippedAura = id; this.save(); this.notify();
      return { ok: true, id: id };
    },
    unequipAura() { this.state.equippedAura = null; this.save(); this.notify(); return { ok: true }; },

    /* shop test toggle: unlock-all for checking both the locked UX and the 5-fighter play */
    toggleTestUnlockAll() {
      this.state.testUnlockAll = !this.state.testUnlockAll;
      this.save(); this.notify();
      return this.state.testUnlockAll;
    },

    /* ============================================================ purchase flow (native → sandbox) */
    purchase(sku) {
      const s = SKUS[sku]; if (!s) return Promise.resolve({ ok: false, sandbox: true, sku: sku, reason: 'unknown_sku' });
      if (this.state.owned[sku]) return Promise.resolve({ ok: true, sandbox: this.isSandbox(), sku: sku, already: true });
      const nb = this.nativeBilling();
      if (nb) {
        try {
          const raw = nb.purchase(sku);
          const r = typeof raw === 'string' ? JSON.parse(raw || '{}') : (raw || {});
          if (r && r.ok) { this.grantSku(sku); return Promise.resolve({ ok: true, sandbox: false, sku: sku, native: true }); }
          return Promise.resolve({ ok: false, sandbox: false, sku: sku, reason: r.error || 'native_failed' });
        } catch (e) { return Promise.resolve({ ok: false, sandbox: false, sku: sku, reason: 'native_error' }); }
      }
      // SANDBOX: no real charge — simulate a completed test purchase
      this.grantSku(sku);
      return Promise.resolve({ ok: true, sandbox: true, sku: sku });
    },

    requestPurchase(sku) {
      const s = SKUS[sku]; if (!s) return;
      if (this.state.owned[sku]) { this.toast(t('shop.ownedTag')); return; }
      if (this.nativeBilling()) { this.purchase(sku).then(r => this.toast(r.ok ? t('shop.bought', { item: this.itemName(sku) }) : (t('shop.buyFail') || 'failed'))); return; }
      this._pendingSku = sku;
      this.showConfirm();
    },
    showConfirm() {
      const elc = el('sandboxConfirm'); if (!elc) return;
      const sku = this._pendingSku; const s = SKUS[sku]; if (!s) return;
      const ttl = el('sandboxConfirmTitle'), body = el('sandboxConfirmBody'), ok = el('sandboxConfirmOk'), no = el('sandboxConfirmCancel');
      if (ttl) ttl.textContent = t('shop.confirmTitle');
      if (body) body.textContent = t('shop.confirmBody', { item: this.itemName(sku), price: this.priceLabel(sku) });
      if (ok) ok.textContent = t('shop.confirmOk');
      if (no) no.textContent = t('shop.confirmCancel');
      elc.classList.remove('hidden');
    },
    hideConfirm() { const elc = el('sandboxConfirm'); if (elc) elc.classList.add('hidden'); },
    confirmPurchase() {
      const sku = this._pendingSku; this._pendingSku = null; this.hideConfirm();
      if (!sku) return Promise.resolve({ ok: false });
      const r = this.purchase(sku);
      return r.then(res => {
        if (res && res.ok) { this.audio && this.audio.sfx && this.audio.sfx('sfx-train'); this.toast(t('shop.bought', { item: this.itemName(sku) })); this.hideConfirm(); }
        else this.toast(t('shop.buyFail'));
        return res;
      });
    },
    cancelPurchase() { this._pendingSku = null; this.hideConfirm(); },

    /* ============================================================ rewarded ad flow (native → sandbox) */
    requestRewarded(placement) {
      if (!AD_REWARDS[placement]) return Promise.resolve({ ok: false, reason: 'unknown_placement' });
      const na = this.nativeAds();
      if (na) {
        return new Promise((resolve) => {
          this._adResolve = resolve; this._adPlacement = placement;
          try { if (na.showRewarded(placement) === false) { const res = this._adResolve; this._adResolve = null; this._adPlacement = null; res && res({ ok: false, reason: 'native_ad_unavailable' }); } }
          catch (e) { const res = this._adResolve; this._adResolve = null; this._adPlacement = null; res && res({ ok: false, reason: 'native_ad_error' }); }
        });
      }
      return new Promise((resolve) => {
        this._adResolve = resolve; this._adPlacement = placement;
        const ad = el('sandboxAd');
        if (!ad) { this.finishAd(true); return; }
        const ttl = el('sandboxAdTitle'), body = el('sandboxAdBody'), claim = el('sandboxAdClaim'), bar = el('sandboxAdBar');
        if (ttl) ttl.textContent = t('shop.adTitle');
        if (body) body.textContent = t('shop.adBody');
        if (claim) claim.textContent = t('shop.adClaim');
        if (bar) bar.style.width = '0%';
        ad.classList.remove('hidden');
        const t0 = (window.performance && performance.now) ? performance.now() : Date.now();
        clearInterval(this._adTimer);
        this._adTimer = setInterval(() => {
          if (!this._adResolve) { clearInterval(this._adTimer); this._adTimer = null; return; }
          const now = (window.performance && performance.now) ? performance.now() : Date.now();
          const p = Math.min(100, Math.round((now - t0) / AD_SIM_MS * 100));
          if (bar) bar.style.width = p + '%';
          if (p >= 100) this.finishAd(true);
        }, 60);
      });
    },
    finishAd(ok) {
      clearInterval(this._adTimer); this._adTimer = null;
      const ad = el('sandboxAd'); if (ad) ad.classList.add('hidden');
      const placement = this._adPlacement; this._adPlacement = null;
      const resolve = this._adResolve; this._adResolve = null;
      let out = { ok: !!ok, sandbox: true, placement: placement };
      if (ok && placement) { const g = this.grantAd(placement); out = Object.assign(out, g); }
      if (resolve) resolve(out);
      return out;
    },
    /** native AdMob completion callback (future plugin) */
    onNativeAdEvent(ev) {
      ev = ev || {};
      if (!this._adResolve) return;
      if (ev.placement && this._adPlacement && ev.placement !== this._adPlacement) return;
      if (!ev.ok) { const res = this._adResolve; this._adResolve = null; this._adPlacement = null; res({ ok: false, sandbox: false, reason: ev.reason || 'closed' }); return; }
      const placement = this._adPlacement; this._adPlacement = null;
      const resolve = this._adResolve; this._adResolve = null;
      resolve(Object.assign({ ok: true, sandbox: false, placement: placement }, this.grantAd(placement)));
    },

    /* ============================================================ DOM binding */
    bind() {
      if (this._bound) return; this._bound = true;
      const shop = el('shop');
      if (shop) {
        shop.addEventListener('click', (e) => {
          if (e.target === shop) { this.closeShop(); return; }
          const b = e.target && e.target.closest ? e.target.closest('[data-shop-act]') : null;
          if (!b) return;
          this.onShopAction(b);
        });
      }
      const close = el('shopClose'); if (close) close.addEventListener('click', () => this.closeShop());
      const ok = el('sandboxConfirmOk'); if (ok) ok.addEventListener('click', () => { this.confirmPurchase(); });
      const cancel = el('sandboxConfirmCancel'); if (cancel) cancel.addEventListener('click', () => this.cancelPurchase());
      const claim = el('sandboxAdClaim'); if (claim) claim.addEventListener('click', () => { if (this._adResolve) this.finishAd(true); });
      window.addEventListener('wm:lang', () => { if (shop && !shop.classList.contains('hidden')) this.renderShop(); });
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape') {
          const ad = el('sandboxAd'); if (ad && !ad.classList.contains('hidden')) { return; }
          const cf = el('sandboxConfirm'); if (cf && !cf.classList.contains('hidden')) { this.cancelPurchase(); return; }
          if (shop && !shop.classList.contains('hidden')) this.closeShop();
        }
      }, true);
      window.__onNativeAdEvent = (ev) => this.onNativeAdEvent(ev);
      // Android hardware/gesture back button hook (MainActivity.onBackPressed): close the topmost overlay first
      window.__wmaHandleBack = () => {
        const ad = el('sandboxAd'); if (ad && !ad.classList.contains('hidden')) return true; // sandbox ad finishes on its own
        const cf = el('sandboxConfirm'); if (cf && !cf.classList.contains('hidden')) { this.cancelPurchase(); return true; }
        const shop = el('shop'); if (shop && !shop.classList.contains('hidden')) { this.closeShop(); return true; }
        if (this.ui) {
          if (this.ui.el && this.ui.el.story && !this.ui.el.story.classList.contains('hidden')) { try { this.ui.closeStory(); } catch (e) {} return true; }
          if (WM.NetPlay && WM.NetPlay.el && WM.NetPlay.el.lobby && !WM.NetPlay.el.lobby.classList.contains('hidden')) { try { WM.NetPlay.closeLobby(); } catch (e) {} return true; }
        }
        return false;
      };
    },

    onShopAction(btn) {
      const act = btn.dataset.shopAct; const M = this;
      if (act === 'close') { this.closeShop(); return; }
      if (act === 'toggle-test') { this.toggleTestUnlockAll(); this.audio && this.audio.sfx && this.audio.sfx('sfx-ui'); return; }
      if (act === 'buy') { this.audio && this.audio.sfx && this.audio.sfx('sfx-ui'); this.requestPurchase(btn.dataset.sku); return; }
      if (act === 'ad') {
        this.audio && this.audio.sfx && this.audio.sfx('sfx-ui');
        const placement = btn.dataset.placement;
        this.requestRewarded(placement).then((r) => {
          if (!r || !r.ok) return;
          if (r.placement === 'continue') { this.onContinueDone(); return; }
          if (r.placement === 'coins') this.toast(t('shop.rewarded') + ' 🪙 +' + AD_REWARDS.coins.n);
          else this.toast(t('shop.rewarded'));
        });
        return;
      }
      if (act === 'coin') {
        this.audio && this.audio.sfx && this.audio.sfx('sfx-ui');
        const r = this.unlockWithCoins(btn.dataset.id);
        if (r.ok) this.toast(t('shop.rewarded') + ' 🪙 -' + r.cost);
        else if (r.reason === 'coins') this.toast(t('shop.coinShort', { n: r.need }));
        return;
      }
      if (act === 'equip') { this.equipAura(btn.dataset.aura); this.audio && this.audio.sfx && this.audio.sfx('sfx-ui'); return; }
      if (act === 'unequip') { this.unequipAura(); this.audio && this.audio.sfx && this.audio.sfx('sfx-ui'); return; }
    },

    onContinueDone() {
      // rewarded continue (sandbox): restart the same bout from the result screen
      if (this.ui && this.ui.lastResult) {
        const res = el('result'); if (res) res.classList.add('hidden');
        this.toast(t('shop.adContinueDone'));
        if (this.ui.rematch) this.ui.rematch();
      }
    },

    /* ============================================================ shop modal UI */
    isShopOpen() { const s = el('shop'); return !!(s && !s.classList.contains('hidden')); },
    openShop(focusChar) {
      const s = el('shop'); if (!s) return;
      this._focus = focusChar || null;
      this.renderShop();
      s.classList.remove('hidden');
      this.audio && this.audio.sfx && this.audio.sfx('sfx-ui');
      this.scrollToFocus();
    },
    closeShop() { const s = el('shop'); if (s) s.classList.add('hidden'); this._focus = null; },
    scrollToFocus() {
      if (!this._focus) return;
      const row = document.querySelector('#shopBody [data-row="' + this._focus + '"]');
      if (row && row.scrollIntoView) { try { row.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    },
    itemName(id) {
      if (AURAS[id]) return pick(AURAS[id].name);
      if (id === 'season_pass_1') return t('shop.skuSeasonPass');
      if (id === 'remove_ads') return t('shop.skuRemoveAds');
      const ch = id.replace(/^char_/, '');
      if (CHARS[ch] && this.ui && this.ui.game && this.ui.game.combatants && this.ui.game.combatants[ch]) return pick(this.ui.game.combatants[ch].names);
      return t('shop.sku' + id);
    },
    charPortrait(key) {
      const c = this.ui && this.ui.game && this.ui.game.combatants && this.ui.game.combatants[key];
      return c ? c.portrait : '';
    },

    renderShop() {
      const body = el('shopBody'); if (!body) return;
      const st = this.state;
      const coinsEl = el('shopCoins'); if (coinsEl) coinsEl.textContent = '🪙 ' + st.coins.toLocaleString('ko-KR');
      const badEl = el('shopSandbox'); if (badEl) badEl.textContent = t('shop.sandboxBadge');
      const noteEl = el('shopSandboxNote'); if (noteEl) noteEl.textContent = st.testUnlockAll ? t('shop.testUnlockedNote') : t('shop.sandboxNote');
      const tg = el('shopTestToggle');
      if (tg) { tg.textContent = st.testUnlockAll ? t('shop.testToggleOn') : t('shop.testToggleOff'); tg.classList.toggle('on', !!st.testUnlockAll); }

      const ownedTag = (extra) => `<span class="shop-owned">${st.testUnlockAll && !extra ? t('shop.testOwnedTag') : t('shop.ownedTag')}</span>`;
      const row = (id, main, acts, cls) => `<div class="shop-row${cls ? ' ' + cls : ''}${this._focus === id ? ' focus' : ''}" data-row="${esc(id)}"><div class="shop-row-main">${main}</div><div class="shop-row-act">${acts}</div></div>`;

      // ---- character rows ----
      const charRow = (key) => {
        const c = this.ui && this.ui.game ? this.ui.game.combatants[key] : null;
        const nm = c ? esc(pick(c.names)) : key;
        const art = c ? esc(pick(c.primaryArt).replace(/\s*\(.*?\)\s*/g, ' ').trim()) : '';
        const port = this.charPortrait(key) ? `<img class="shop-port" src="${esc(this.charPortrait(key))}" alt="">` : '';
        const main = `${port}<span class="shop-txt"><b class="shop-nm">${nm}</b><span class="shop-sub">${art}</span></span>`;
        const locked = this.charState(key) === 'locked';
        const cdef = CHARS[key];
        const hasReal = this.charOwned(key) && !st.testUnlockAll;
        let acts = '';
        if (!locked) {
          const trialNote = this.isTrial(key) ? `<span class="shop-trial-tag">${esc(t('shop.trialLeft', { n: this.trialLeft(key) }))}</span>` : '';
          acts = trialNote + `<span class="shop-owned">${hasReal ? t('shop.ownedTag') : t('shop.testOwnedTag')}</span>`;
        } else if (key === 'arun') {
          const cost = cdef.coins; const can = st.coins >= cost;
          acts = `<button class="shop-b btn small gold" type="button" data-shop-act="coin" data-id="arun"${can ? '' : ' disabled'}>${esc(t('shop.coinUnlock', { n: cost }))}</button>` +
                 `<button class="shop-b btn small ghost" type="button" data-shop-act="ad" data-placement="unlock_arun">${esc(t('shop.adUnlock'))}</button>`;
        } else {
          const sku = cdef.sku;
          acts = `<button class="shop-b btn small gold" type="button" data-shop-act="buy" data-sku="${sku}"${st.testUnlockAll ? ' disabled' : ''}>${esc(t('shop.buy', { price: this.priceLabel(sku) }))}</button>` +
                 `<button class="shop-b btn small ghost" type="button" data-shop-act="ad" data-placement="${cdef.adTrial}"${st.testUnlockAll ? ' disabled' : ''}>${esc(t('shop.adTrial'))}</button>` +
                 `<span class="shop-sub-inline">${esc(t('shop.passIncludesShort'))}</span>`;
        }
        return row(key, main, acts, 'char' + (locked ? ' locked' : ''));
      };

      // ---- pass / remove ads ----
      const passMain = `<span class="shop-ico">🎟</span><span class="shop-txt"><b class="shop-nm">${esc(t('shop.skuSeasonPass'))}</b><span class="shop-sub">${esc(t('shop.passIncludes'))}</span></span>`;
      const passAct = this.ownsSku('season_pass_1')
        ? `<span class="shop-owned">${st.testUnlockAll && !st.owned.season_pass_1 ? t('shop.testOwnedTag') : t('shop.ownedTag')}</span>`
        : `<button class="shop-b btn small gold" type="button" data-shop-act="buy" data-sku="season_pass_1">${esc(t('shop.buy', { price: this.priceLabel('season_pass_1') }))}</button>`;
      const adsMain = `<span class="shop-ico">🚫📢</span><span class="shop-txt"><b class="shop-nm">${esc(t('shop.skuRemoveAds'))}</b><span class="shop-sub">${esc(t('shop.removeAdsDesc'))}</span></span>`;
      const adsAct = this.ownsSku('remove_ads')
        ? `<span class="shop-owned">${st.testUnlockAll && !st.owned.remove_ads ? t('shop.testOwnedTag') : t('shop.adRemovedTag')}</span>`
        : `<button class="shop-b btn small gold" type="button" data-shop-act="buy" data-sku="remove_ads">${esc(t('shop.buy', { price: this.priceLabel('remove_ads') }))}</button>`;

      // ---- cosmetic aura rows ----
      const auraRow = (a) => {
        const main = `<span class="aura-dot" style="background:linear-gradient(135deg, ${a.color}, ${a.color2})"></span><span class="shop-txt"><b class="shop-nm">${esc(pick(a.name))}</b><span class="shop-sub">${esc(t('shop.auraDesc'))}</span></span>`;
        let acts;
        if (this.hasAura(a.id)) {
          const eq = st.equippedAura === a.id && this.activeAura();
          acts = eq
            ? `<span class="shop-owned">${t('shop.equippedTag')}</span><button class="shop-b btn small ghost" type="button" data-shop-act="unequip">${esc(t('shop.unequip'))}</button>`
            : `<button class="shop-b btn small gold" type="button" data-shop-act="equip" data-aura="${a.id}">${esc(t('shop.equip'))}</button>`;
        } else {
          const can = st.coins >= a.coins;
          acts = `<button class="shop-b btn small gold" type="button" data-shop-act="coin" data-id="${a.id}"${can ? '' : ' disabled'}>${esc(t('shop.coinUnlock', { n: a.coins }))}</button>` +
                 `<button class="shop-b btn small ghost" type="button" data-shop-act="ad" data-placement="${a.id}">${esc(t('shop.adTrialShort'))}</button>`;
        }
        return row(a.id, main, acts, 'aura' + (this.hasAura(a.id) ? ' owned' : ''));
      };

      const coinsMain = `<span class="shop-ico">🪙</span><span class="shop-txt"><b class="shop-nm">${esc(t('shop.secCoins'))} · 🪙 ${st.coins.toLocaleString('ko-KR')}</b><span class="shop-sub">${esc(t('shop.adCoinsDesc', { w: COIN_REWARD.freeWin, l: COIN_REWARD.freeLose }))}</span></span>`;
      const coinsAct = `<button class="shop-b btn small ghost" type="button" data-shop-act="ad" data-placement="coins">${esc(t('shop.adCoins', { n: AD_REWARDS.coins.n }))}</button>`;

      body.innerHTML =
        `<div class="shop-sec" data-sec="chars"><div class="shop-sec-title">${esc(t('shop.secChars'))}</div>` +
          charRow('arun') + charRow('rafael') + charRow('mikhail') +
        `</div>` +
        `<div class="shop-sec" data-sec="pass"><div class="shop-sec-title">${esc(t('shop.secPass'))}</div>` +
          row('season_pass_1', passMain, passAct, 'pass') + row('remove_ads', adsMain, adsAct, 'noads') +
        `</div>` +
        `<div class="shop-sec" data-sec="auras"><div class="shop-sec-title">${esc(t('shop.secAuras'))}</div>` +
          auraRow(AURAS.aura_flame) + auraRow(AURAS.aura_azure) + auraRow(AURAS.aura_gold) +
        `</div>` +
        `<div class="shop-sec" data-sec="coins"><div class="shop-sec-title">${esc(t('shop.secCoins'))}</div>` +
          row('coins', coinsMain, coinsAct, 'coins') +
        `</div>`;

      this.scrollToFocus();
    },

    /** refresh hub coins / ad banner slot / footnote visibility (called from UI + notify) */
    refreshUi() {
      const ui = this.ui;
      const hubCoins = el('hubCoins'); if (hubCoins) hubCoins.textContent = '🪙' + this.state.coins;
      const removed = this.adsRemoved();
      const banner = el('adBanner'); if (banner) banner.classList.toggle('hidden', removed);
      const footNote = el('hubFootNote'); if (footNote) footNote.classList.toggle('hidden', !removed);
      const resAd = el('resAdSlot'); if (resAd) resAd.classList.toggle('hidden', removed);
      if (ui && ui.refreshMonetizationUi) ui.refreshMonetizationUi();
    },

    toast(msg) { if (this.ui && this.ui.toast) this.ui.toast(msg); },

    snapshot() {
      return JSON.parse(JSON.stringify({
        coins: this.state.coins, owned: this.state.owned, trials: this.state.trials, equippedAura: this.state.equippedAura,
        testUnlockAll: this.state.testUnlockAll, stats: this.state.stats, adsRemoved: this.adsRemoved(), sandbox: this.isSandbox()
      }));
    },
    reset() { this.state = defaults(); this.save(); this.notify(); }
  };

  window.WM = window.WM || {};
  window.WM.Monetization = M;
})();
