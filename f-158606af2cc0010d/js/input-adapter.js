/* IRON FIST — input-adapter.js
 * Frame-snapshot input contract (network ready):
 *   Every simulation frame the game asks the adapter for two snapshots:
 *   { left, right, up, down, light, heavy, guard, special, dashL, dashR }  (all booleans)
 *   The combat simulation (fighter.js / game.js) NEVER reads keyboard, touch or DOM events directly.
 *   A future WebRTC P2P adapter only needs to implement poll(frame) -> [snapP1, snapP2]:
 *   send the local snapshot over the DataChannel and return the remote player's snapshot for frame-N
 *   (input delay or rollback). No combat code needs to change.
 *   `IF.makeAdapter(kind)` is the single place where a network adapter would be registered.
 */
(function () {
  'use strict';
  const P1_MAP = {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    light: ['KeyF'], heavy: ['KeyG'], guard: ['KeyH'], special: ['KeyJ']
  };
  const P2_MAP = {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    light: ['KeyU', 'Digit1', 'Numpad1'], heavy: ['KeyI', 'Digit2', 'Numpad2'],
    guard: ['KeyO', 'Digit3', 'Numpad3'], special: ['KeyP', 'Digit0', 'Numpad0']
  };
  const BTN_KEYS = ['left', 'right', 'up', 'down', 'light', 'heavy', 'guard', 'special'];
  const DOUBLE_TAP_FRAMES = 15;

  function emptySnap() {
    return { left: false, right: false, up: false, down: false, light: false, heavy: false, guard: false, special: false, dashL: false, dashR: false };
  }

  class LocalInputAdapter {
    constructor() {
      this.codeDown = new Set();
      this.touch = [{}, {}];
      this.prev = [emptySnap(), emptySnap()];
      this.lastTap = [{ left: -999, right: -999 }, { left: -999, right: -999 }];
      this.map = [P1_MAP, P2_MAP];
      this._bound = {};
      this.allowP2Touch = false;
    }
    attach(win) {
      this._bound.down = (e) => {
        if (e.repeat) return;
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        this.codeDown.add(e.code);
        // stop arrows/space from scrolling the page
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].indexOf(e.code) >= 0) e.preventDefault();
      };
      this._bound.up = (e) => { this.codeDown.delete(e.code); };
      this._bound.blur = () => { this.codeDown.clear(); this.touch = [{}, {}]; };
      win.addEventListener('keydown', this._bound.down);
      win.addEventListener('keyup', this._bound.up);
      win.addEventListener('blur', this._bound.blur);
    }
    setTouch(player, btn, down) {
      if (!this.touch[player]) return;
      if (down) this.touch[player][btn] = true; else delete this.touch[player][btn];
    }
    clearTouch() { this.touch = [{}, {}]; }
    clearKeys() { this.codeDown.clear(); }
    rawState(p) {
      const s = emptySnap();
      for (const b of BTN_KEYS) {
        if (this.touch[p] && this.touch[p][b]) { s[b] = true; continue; }
        const codes = this.map[p][b];
        for (const c of codes) if (this.codeDown.has(c)) { s[b] = true; break; }
      }
      return s;
    }
    poll(frame) {
      const out = [];
      for (let p = 0; p < 2; p++) {
        const s = this.rawState(p);
        const prev = this.prev[p];
        // double-tap dash detection (press edge of left/right twice within DOUBLE_TAP_FRAMES)
        for (const d of ['left', 'right']) {
          if (s[d] && !prev[d]) {
            if (frame - this.lastTap[p][d] <= DOUBLE_TAP_FRAMES && frame !== this.lastTap[p][d]) {
              s[d === 'left' ? 'dashL' : 'dashR'] = true;
              this.lastTap[p][d] = -999;
            } else {
              this.lastTap[p][d] = frame;
            }
          }
        }
        this.prev[p] = s;
        out.push(s);
      }
      return out;
    }
  }

  /** Stub for a future online adapter (WebRTC P2P). Not active in v1.0. */
  class NetworkAdapterStub {
    constructor(local) { this.local = local; }
    poll(frame) {
      // Remote snapshot would come from the DataChannel queue for this frame.
      return this.local.poll(frame);
    }
  }

  window.IF = window.IF || {};
  window.IF.LocalInputAdapter = LocalInputAdapter;
  window.IF.NetworkAdapterStub = NetworkAdapterStub;
  window.IF.makeAdapter = function (kind) {
    if (kind === 'network') return new NetworkAdapterStub(new LocalInputAdapter());
    return new LocalInputAdapter();
  };
  window.IF.emptySnap = emptySnap;
})();
