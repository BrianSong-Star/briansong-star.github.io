/* WORLD MARTIAL ARTS : LEGACY — input-adapter.js
 * Frame-snapshot input contract (network-ready, Article 15):
 *   Every simulation frame the game asks the adapter for two snapshots:
 *   { left, right, up, down, light, heavy, guard, grab, special, dashL, dashR }  (booleans)
 *   The combat simulation (fighter.js / game.js) NEVER reads keyboard, touch, gamepad or DOM events directly.
 *   A future WebRTC P2P adapter implements poll(frame) -> [snapP1, snapP2] (rollback / input delay).
 *
 * Sources merged here:
 *   - Keyboard P1: WASD + F(약) G(강) H(가드) J(잡기) K(필살), double-tap A/D = dodge roll
 *   - Keyboard P2: Arrows + U(약) I(강) O(가드) P(잡기) [(필살)
 *   - Gamepad API (standard mapping): dpad/left stick move, A=약, B=강, X=가드, Y=잡기, RB=필살, double-tap = dodge
 *   - Touch buttons (setTouch by ui.js): dpad + 약/강/가드/잡기/필살
 */
(function () {
  'use strict';
  const P1_MAP = {
    left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], down: ['KeyS'],
    light: ['KeyF'], heavy: ['KeyG'], guard: ['KeyH'], grab: ['KeyJ'], special: ['KeyK']
  };
  const P2_MAP = {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
    light: ['KeyU', 'Digit1'], heavy: ['KeyI', 'Digit2'], guard: ['KeyO', 'Digit3'], grab: ['KeyP', 'Digit4'], special: ['BracketLeft', 'Digit0']
  };
  const BTN_KEYS = ['left', 'right', 'up', 'down', 'light', 'heavy', 'guard', 'grab', 'special'];
  const DOUBLE_TAP_FRAMES = 15;

  function emptySnap() {
    return { left: false, right: false, up: false, down: false, light: false, heavy: false, guard: false, grab: false, special: false, dashL: false, dashR: false };
  }

  /** Reads the standard Gamepad API mapping into the same snapshot shape. */
  function gamepadSnap(pad) {
    const s = emptySnap();
    if (!pad) return s;
    const ax = pad.axes || [], bt = pad.buttons || [];
    const pressed = i => !!(bt[i] && (bt[i].pressed || bt[i].value > 0.5));
    if (ax[0] < -0.35 || pressed(14)) s.left = true;
    if (ax[0] > 0.35 || pressed(15)) s.right = true;
    if (ax[1] < -0.55 || pressed(12)) s.up = true;
    if (ax[1] > 0.55 || pressed(13)) s.down = true;
    if (pressed(0)) s.light = true;    // A
    if (pressed(1)) s.heavy = true;    // B
    if (pressed(2)) s.guard = true;    // X
    if (pressed(3)) s.grab = true;     // Y
    if (pressed(5)) s.special = true;  // RB
    return s;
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
      this.gamepadEnabled = true;
      this.gamepadIndex = [null, 1];
      this._padPrev = [null, null];
    }
    attach(win) {
      this._bound.down = (e) => {
        if (e.repeat) return;
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        this.codeDown.add(e.code);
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
    clearTouch() { this.touch = [{}, {}]; for (const d in this._padPrev) this._padPrev[d] = null; }
    clearKeys() { this.codeDown.clear(); }
    rawState(p) {
      const s = emptySnap();
      for (const b of BTN_KEYS) {
        if (this.touch[p] && this.touch[p][b]) { s[b] = true; continue; }
        const codes = this.map[p][b];
        for (const c of codes) if (this.codeDown.has(c)) { s[b] = true; break; }
      }
      if (this.gamepadEnabled && navigator.getGamepads) {
        let pads = [];
        try { pads = navigator.getGamepads(); } catch (e) { pads = []; }
        let pad = null;
        // P1 takes the first connected pad, P2 the second.
        const connected = [];
        for (const g of pads) if (g && g.connected) connected.push(g);
        if (connected.length === 1 && p === 0) pad = connected[0];
        else if (connected.length >= 2) pad = connected[p];
        if (pad) {
          const gs = gamepadSnap(pad);
          for (const b of BTN_KEYS) if (gs[b]) s[b] = true;
        }
      }
      return s;
    }
    poll(frame) {
      const out = [];
      for (let p = 0; p < 2; p++) {
        const s = this.rawState(p);
        const prev = this.prev[p];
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

  /** Stub for a future online adapter (WebRTC P2P + rollback). Not active in v0.1 — Article 15 NOT_STARTED. */
  class NetworkAdapterStub {
    constructor(local) { this.local = local; }
    poll(frame) { return this.local.poll(frame); }
  }

  window.WM = window.WM || {};
  window.WM.LocalInputAdapter = LocalInputAdapter;
  window.WM.NetworkAdapterStub = NetworkAdapterStub;
  window.WM.makeAdapter = function (kind) {
    if (kind === 'network') return new NetworkAdapterStub(new LocalInputAdapter());
    return new LocalInputAdapter();
  };
  window.WM.emptySnap = emptySnap;
})();
