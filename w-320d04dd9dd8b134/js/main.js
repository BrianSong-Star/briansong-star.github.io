/* WORLD MARTIAL ARTS : LEGACY — main.js : bootstrap (DB → locale → asset loading → UI → 60Hz loop) + QA API */
(function () {
  'use strict';
  const WM = window.WM;

  async function fetchJson(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('fetch failed: ' + path + ' ' + res.status);
    return res.json();
  }

  async function boot() {
    const I18N = WM.I18N;
    const canvas = document.getElementById('game');
    const audio = new WM.GameAudio();
    const game = new WM.Game(canvas, audio, I18N);
    const adapter = WM.makeAdapter('local');
    adapter.attach(window);
    game.adapter = adapter;

    // 1) data + locale
    await I18N.load();
    const [characters, arts, story, rel] = await Promise.all([
      fetchJson('data/CHARACTER_DATABASE.json'), fetchJson('data/MARTIAL_ARTS_DATABASE.json'),
      fetchJson('data/STORY_DATABASE.json'), fetchJson('data/RELATIONSHIP_DATABASE.json')
    ]);
    WM.data = { characters: characters, arts: arts, story: story, rel: rel };
    WM.Store.load(rel);
    game.setCombatants(WM.Store.buildCombatants(characters));

    const ui = new WM.UI(game, audio, adapter);
    ui.data = WM.data;
    if (WM.Monetization && WM.Monetization.init) WM.Monetization.init({ ui: ui, audio: audio });
    if (WM.NetPlay && WM.NetPlay.init) WM.NetPlay.init({ ui: ui, game: game, audio: audio, adapter: adapter });
    game.refreshMenu();

    // debug / QA surface (available immediately; `ready` flips when assets are in)
    const snapF = f => ({ key: f.key, x: +f.x.toFixed(1), y: +f.y.toFixed(1), hp: f.hp, maxHp: f.maxHp, stamina: +f.stamina.toFixed(1), super: +f.super.toFixed(1), state: f.state, atk: f.atk, atkFrame: f.atkFrame, facing: f.facing, combo: f.comboCount, guarding: !!f.guarding, grounded: f.isGrounded(), partDamage: Object.assign({}, f.partDamage), wins: f.wins });
    window.__WMA = {
      game, ui, audio, adapter, I18N, Store: WM.Store, data: WM.data, netplay: WM.NetPlay, monetization: WM.Monetization,
      get ready() { return game.ready && document.getElementById('loading').classList.contains('done'); },
      state() {
        return {
          state: game.state, round: game.round, timer: Math.ceil(game.timerFrames / 60), wins: game.roundWins.slice(),
          p1: snapF(game.fighters[0]), p2: snapF(game.fighters[1]),
          projectiles: game.projectiles.length, fx: game.fx.length, hitstop: game.hitstop, slowmo: game.slowmo,
          worldW: +game.worldW.toFixed(1), floorY: game.floorY, view: game.view, cfg: Object.assign({}, game.cfg), frame: game.frame,
          matchInfo: game.matchInfo, touchMode: ui.touchMode, lastFrameData: game.lastFrameData, tab: ui.tab
        };
      },
      assets() { return { images: Object.keys(game.img).length, sprites: game.sprites ? Object.keys(game.sprites).length : 0, audioBuffers: Object.keys(audio.buffers).length, audioNames: Object.keys(audio.buffers) }; },
      save() { return JSON.parse(JSON.stringify(WM.Store.data)); }
    };

    // 2) assets
    try {
      const assets = await WM.Assets.loadImages((d, t) => ui.setProgress(Math.round(d / t * 70), 100));
      game.setAssets(assets.img, assets.sprites);
      game.refreshMenu();
      ui.onResize();
      await WM.Assets.loadAudio(audio, (d, t) => ui.setProgress(70 + Math.round(d / t * 30), 100));
    } catch (e) {
      if (window.console && console.warn) console.warn('[WMA] load error', e && e.message);
      ui.setProgress(100, 100);
    }
    ui.setTab('fight');
    ui.finishLoading();

    // 3) fixed 60Hz simulation + render loop
    let last = performance.now(); let acc = 0;
    function frame(now) {
      const dt = Math.min(120, now - last); last = now; acc += dt;
      let n = 0;
      while (acc >= 16.6667 && n < 5) { game.step(); acc -= 16.6667; n++; }
      if (acc > 100) acc = 0;
      game.render();
      ui.updateHud();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
