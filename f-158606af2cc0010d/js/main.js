/* IRON FIST — main.js : bootstrap (asset loading → UI → fixed-step 60Hz loop) + debug/QA API. */
(function () {
  'use strict';
  const IF = window.IF;

  async function boot() {
    const I18N = IF.I18N;
    const canvas = document.getElementById('game');
    const audio = new IF.GameAudio();
    const game = new IF.Game(canvas, audio, I18N);
    const adapter = IF.makeAdapter('local');
    adapter.attach(window);
    game.adapter = adapter;
    const ui = new IF.UI(game, audio, adapter);

    I18N.apply();

    // debug / QA surface (available immediately, `ready` flips when assets are in)
    const snapF = f => ({ id: f.id, x: +f.x.toFixed(1), y: +f.y.toFixed(1), hp: f.hp, super: +f.super.toFixed(1), state: f.state, atk: f.atk, atkFrame: f.atkFrame, facing: f.facing, combo: f.comboCount, comboTimer: f.comboTimer, guarding: !!f.guarding, holdingBack: !!f.holdingBack, blocking: f.isBlocking(), grounded: f.isGrounded(), wins: f.wins });
    window.__IRONFIST = {
      game, ui, audio, adapter, I18N,
      get ready() { return game.ready && document.getElementById('loading').classList.contains('done'); },
      state() {
        return {
          state: game.state, round: game.round, timer: Math.ceil(game.timerFrames / 60), wins: game.roundWins.slice(),
          p1: snapF(game.fighters[0]), p2: snapF(game.fighters[1]),
          projectiles: game.projectiles.length, fx: game.fx.length, hitstop: game.hitstop, slowmo: game.slowmo,
          worldW: +game.worldW.toFixed(1), floorY: game.floorY, view: game.view, cfg: Object.assign({}, game.cfg), frame: game.frame,
          matchInfo: game.matchInfo, touchMode: ui.touchMode, rotate: ui.rotationInfo(),
          paused: !!game.paused, moveListOpen: !!ui.moveListOpen, moveListWho: ui.moveListWho,
          tutorial: (ui.tutorial && ui.tutorial.active) ? ui.tutorial.info() : null
        };
      },
      assets() { return { images: Object.keys(game.img).length, sprites: game.sprites ? Object.keys(game.sprites).length : 0, audioBuffers: Object.keys(audio.buffers).length, audioNames: Object.keys(audio.buffers) }; }
    };

    // load images then audio with progress
    try {
      const assets = await IF.Assets.loadImages((d, t) => ui.setProgress(Math.round(d / t * 70), 100));
      game.setAssets(assets.img, assets.sprites);
      ui.onResize();
      await IF.Assets.loadAudio(audio, (d, t) => ui.setProgress(70 + Math.round(d / t * 30), 100));
    } catch (e) {
      if (window.console && console.warn) console.warn('[IRON FIST] load error', e && e.message);
      ui.setProgress(100, 100);
    }
    ui.finishLoading();

    // fixed 60Hz simulation + render loop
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
