/* WORLD MARTIAL ARTS : LEGACY — netplay.js (v1.4)
 * 0-cost WebRTC P2P 1:1 online play (초대 코드 · 유지비 0원)
 *   Method A (default): one-tap room code WMA-XXXXXX through the free public PeerJS broker
 *                       (vendor/peerjs.min.js local bundle; ICE = Google public STUN only — no paid TURN/API).
 *   Method B (no server): manual Offer/Answer copy-paste over a plain RTCPeerConnection.
 * Roles: Host = P1 authoritative 60Hz simulation; Client = P2 sends input snapshots (reliable ordered
 * DataChannel) and renders the host's 30Hz snapshots with interpolation + event FX.
 * Local 1P vs AI / local 2P / training are untouched — this file only wraps the existing LocalInputAdapter.
 */
(function () {
  'use strict';
  const WM = window.WM;

  const STUN_CFG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
  const ROOM_PREFIX = 'wma14-';
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const CODE_LEN = 6;
  const BIT_KEYS = ['left', 'right', 'up', 'down', 'light', 'heavy', 'guard', 'grab', 'special', 'dashL', 'dashR'];
  const PART_KEYS = ['head', 'torso', 'lArm', 'rArm', 'lLeg', 'rLeg'];
  const CHAR_ORDER = ['doyun', 'ren', 'arun', 'rafael', 'mikhail'];
  const SIG_PREFIX = 'WMA14:';
  const SNAP_EVERY = 2;        // host snapshot every 2 sim frames → 30Hz
  const INPUT_HEARTBEAT = 4;   // client resends its input every 4 frames even when unchanged
  const INPUT_STALE_MS = 260;  // host releases the remote input if the client goes quiet
  const TIMEOUT_MS = 3000;     // 3s silence → "상대 연결이 끊겼습니다"
  const PING_MS = 500;

  function t(k, v) { return WM.I18N ? WM.I18N.t(k, v) : k; }
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function genCode() {
    let s = '';
    for (let i = 0; i < CODE_LEN; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    return s;
  }
  function normCode(raw) {
    let s = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.indexOf('WMA') === 0) s = s.slice(3);
    return s;
  }
  function validCode(c) {
    if (!c || c.length !== CODE_LEN) return false;
    for (let i = 0; i < c.length; i++) if (ALPHA.indexOf(c[i]) < 0) return false;
    return true;
  }

  /* ---------------- input snapshots ↔ compact bitmask ---------------- */
  function packInput(s) {
    let m = 0;
    for (let i = 0; i < BIT_KEYS.length; i++) if (s && s[BIT_KEYS[i]]) m |= (1 << i);
    return m;
  }
  function unpackInput(m) {
    const s = WM.emptySnap();
    for (let i = 0; i < BIT_KEYS.length; i++) s[BIT_KEYS[i]] = !!(m & (1 << i));
    return s;
  }
  function mergeSnap(a, b) {
    const s = WM.emptySnap();
    for (let i = 0; i < BIT_KEYS.length; i++) { const k = BIT_KEYS[i]; s[k] = !!(a[k] || b[k]); }
    return s;
  }

  /* ---------------- fighter snapshot encoding ---------------- */
  function r1(v) { return Math.round(v * 10) / 10; }
  function encFighter(f) {
    const pd = {};
    if (f.partDamage) for (let i = 0; i < PART_KEYS.length; i++) pd[PART_KEYS[i]] = Math.round(f.partDamage[PART_KEYS[i]] || 0);
    return {
      x: r1(f.x), y: r1(f.y), fc: f.facing, s: f.state, a: f.atk || null,
      af: f.atkFrame | 0, ex: f.ex ? 1 : 0, gd: f.guarding ? 1 : 0,
      hp: Math.round(f.hp), sp: Math.round(f.super), st: Math.round(f.stamina),
      fl: f.flash | 0, cc: f.comboCount | 0, ct: f.comboTimer | 0,
      tf: f.throwFrame | 0, df: f.dodgeFrame | 0, gf: f.grabFrame | 0,
      aa: f.airAttackUsed ? 1 : 0, cd: f.specialCd | 0, am: r1(f.atkPowerMul || 1), pd: pd
    };
  }
  function applySnapFighter(f, c) {
    f.facing = c.fc; f.state = c.s; f.atk = c.a; f.atkFrame = c.af; f.ex = !!c.ex; f.guarding = !!c.gd;
    f.hp = c.hp; f.super = c.sp; f.stamina = c.st;
    f.flash = c.fl; f.comboCount = c.cc; f.comboTimer = c.ct;
    f.throwFrame = c.tf; f.dodgeFrame = c.df; f.grabFrame = c.gf;
    f.airAttackUsed = !!c.aa; f.specialCd = c.cd; f.atkPowerMul = c.am;
    if (c.pd) { const pd = {}; for (let i = 0; i < PART_KEYS.length; i++) pd[PART_KEYS[i]] = c.pd[PART_KEYS[i]] || 0; f.partDamage = pd; }
  }

  /* ---------------- manual signalling (Offer / Answer text) ---------------- */
  function encodeSignal(desc) {
    const json = JSON.stringify({ type: desc.type, sdp: desc.sdp });
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return SIG_PREFIX + btoa(bin);
  }
  function decodeSignal(text) {
    const s = String(text || '').replace(/\s+/g, '');
    if (s.indexOf(SIG_PREFIX) !== 0) throw new Error('prefix');
    const bin = atob(s.slice(SIG_PREFIX.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || !obj.sdp || (obj.type !== 'offer' && obj.type !== 'answer')) throw new Error('shape');
    return obj;
  }
  function waitIce(pc, ms) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') { resolve(); return; }
      let done = false;
      const fin = () => { if (done) return; done = true; try { pc.removeEventListener('icegatheringstatechange', onEv); } catch (e) {} resolve(); };
      const onEv = () => { if (pc.iceGatheringState === 'complete') fin(); };
      pc.addEventListener('icegatheringstatechange', onEv);
      setTimeout(fin, ms || 2600);
    });
  }

  /* ---------------- adapters ---------------- */
  /** Wraps the existing LocalInputAdapter. Host: P1 = local, P2 = latest client packet. Client: sends merged local input. */
  class NetAdapter {
    constructor(session, local, role) {
      this.session = session; this.local = local; this.role = role;
      this.remote = WM.emptySnap();
      this.lastMask = -1; this.lastSentFrame = -999; this.seq = 0;
    }
    poll(frame) {
      const loc = this.local.poll(frame);
      if (this.role === 'host') {
        const s = this.session;
        if (s.lastInputAt <= 0 || now() - s.lastInputAt > INPUT_STALE_MS) this.remote = WM.emptySnap();
        s.hostSnap(frame);
        return [loc[0], this.remote];
      }
      const s = mergeSnap(loc[0], loc[1]);
      const mask = packInput(s);
      if (mask !== this.lastMask || frame - this.lastSentFrame >= INPUT_HEARTBEAT) {
        this.lastMask = mask; this.lastSentFrame = frame;
        this.session.send({ t: 'in', q: ++this.seq, m: mask });
      }
      return [WM.emptySnap(), s];
    }
    attach() {}
    setTouch(p, b, d) { this.local.setTouch(p, b, d); }
    clearTouch() { this.local.clearTouch(); }
    clearKeys() { this.local.clearKeys(); }
  }

  /* ---------------- one P2P session ---------------- */
  class NetSession {
    constructor(np, role, mode) {
      this.np = np; this.role = role; this.mode = mode || 'broker';
      this.code = null; this.peer = null; this.pc = null; this.conn = null; this.chan = null;
      this.connected = false; this.closed = false;
      this.myChar = null; this.oppChar = null; this.myReady = false; this.oppReady = false;
      this.ping = 0; this.lastRecv = 0; this.lastInputAt = 0; this.pingSeq = 0;
      this.offerText = ''; this.answerText = '';
      this.curSnap = null; this.prevSnap = null; this.snapAt = 0; this.snapInterval = 33; this._lastRound = null;
      this.timers = [];
      this.attached = false; this.prevAdapter = null; this.origHooks = null; this.netAdapter = null;
    }

    /* ---- timers ---- */
    addTimeout(fn, ms) { const id = setTimeout(() => { if (!this.closed) fn(); }, ms); this.timers.push({ k: 't', id: id }); }
    addInterval(fn, ms) { const id = setInterval(() => { if (!this.closed) fn(); }, ms); this.timers.push({ k: 'i', id: id }); }
    clearTimers() { for (const x of this.timers) { if (x.k === 't') clearTimeout(x.id); else clearInterval(x.id); } this.timers = []; }

    /* ---- method A : free PeerJS broker ---- */
    hostCode() {
      this.role = 'host'; this.mode = 'broker';
      this.tryHost(3);
    }
    tryHost(tries) {
      if (this.closed) return;
      if (!window.Peer) { this.np.brokerFail(t('online.brokerFail')); return; }
      const code = genCode();
      let peer;
      try { peer = new window.Peer(ROOM_PREFIX + code.toLowerCase(), { debug: 0, config: STUN_CFG }); }
      catch (e) { this.np.brokerFail(t('online.brokerFail')); return; }
      this.peer = peer; this.code = code;
      this.np.view = 'hostwait'; this.np.status = ''; this.np.statusBad = false; this.np.render();
      peer.on('open', () => { if (this.peer === peer) this.np.render(); });
      peer.on('connection', (conn) => {
        if (this.peer !== peer || this.closed) return;
        if (this.chan) { try { conn.close(); } catch (e) {} return; }
        this.bindPeerConn(conn);
      });
      peer.on('error', (err) => {
        if (this.peer !== peer || this.closed) return;
        const ty = err && err.type;
        if (ty === 'unavailable-id' && tries > 0) { try { peer.destroy(); } catch (e) {} this.tryHost(tries - 1); return; }
        try { peer.destroy(); } catch (e) {}
        this.peer = null;
        this.np.brokerFail(t('online.brokerFail'));
      });
    }
    joinCode(code6) {
      this.role = 'client'; this.mode = 'broker';
      if (!window.Peer) { this.np.brokerFail(t('online.brokerFail')); return; }
      this.code = code6;
      let peer;
      try { peer = new window.Peer(null, { debug: 0, config: STUN_CFG }); }
      catch (e) { this.np.brokerFail(t('online.brokerFail')); return; }
      this.peer = peer;
      this.np.view = 'joining'; this.np.status = ''; this.np.statusBad = false; this.np.render();
      peer.on('open', () => {
        if (this.peer !== peer || this.closed) return;
        let conn;
        try { conn = peer.connect(ROOM_PREFIX + code6.toLowerCase(), { reliable: true, serialization: 'json' }); }
        catch (e) { this.failJoin(t('online.connectFail')); return; }
        this.bindPeerConn(conn);
      });
      peer.on('error', (err) => {
        if (this.peer !== peer || this.closed) return;
        const ty = err && err.type;
        if (ty === 'peer-unavailable') this.failJoin(t('online.roomNotFound'));
        else this.failJoin(t('online.brokerFail'));
      });
      this.addTimeout(() => { if (!this.connected) this.failJoin(t('online.timeout')); }, 12000);
    }
    bindPeerConn(conn) {
      this.conn = conn;
      let opened = false;
      conn.on('open', () => { opened = true; this.onOpen(); });
      conn.on('data', (d) => {
        let m = d;
        if (typeof d === 'string') { try { m = JSON.parse(d); } catch (e) { return; } }
        if (m && typeof m === 'object') this.onMessage(m);
      });
      conn.on('close', () => this.onChannelClose());
      conn.on('error', () => { if (!opened) { if (this.role === 'host') this.np.brokerFail(t('online.connectFail')); else this.failJoin(t('online.connectFail')); } else this.onChannelClose(); });
      this.chan = {
        send: (o) => { try { conn.send(o); } catch (e) {} },
        close: () => { try { conn.close(); } catch (e) {} }
      };
    }
    failJoin(msg) {
      if (this.closed) return;
      this.dispose(false);
      this.np.session = null;
      this.np.showChoose(msg);
    }

    /* ---- method B : serverless manual Offer/Answer ---- */
    manualHost() {
      if (typeof RTCPeerConnection === 'undefined') { this.np.showChoose(t('online.connectFail')); return; }
      this.role = 'host'; this.mode = 'manual';
      try {
        const pc = this.pc = new RTCPeerConnection(STUN_CFG);
        pc.onconnectionstatechange = () => this.watchPc();
        const dc = pc.createDataChannel('wma', { ordered: true });
        this.attachRTC(dc);
        this.np.view = 'manualHost'; this.np.status = t('online.manualHostWait'); this.np.render();
        pc.createOffer().then((offer) => pc.setLocalDescription(offer))
          .then(() => waitIce(pc, 2600))
          .then(() => {
            if (this.closed) return;
            this.offerText = encodeSignal(pc.localDescription);
            this.np.render();
          })
          .catch(() => { if (!this.closed) { this.dispose(false); this.np.session = null; this.np.showChoose(t('online.connectFail')); } });
      } catch (e) { this.dispose(false); this.np.session = null; this.np.showChoose(t('online.connectFail')); }
    }
    acceptAnswer(text) {
      try {
        const desc = decodeSignal(text);
        if (desc.type !== 'answer') throw new Error('type');
        if (!this.pc) throw new Error('nopc');
        this.np.status = t('online.connecting'); this.np.render();
        this.pc.setRemoteDescription(desc).catch(() => { this.np.setStatus(t('online.badCode')); });
      } catch (e) { this.np.setStatus(t('online.badCode')); }
    }
    manualJoin(offerText) {
      if (typeof RTCPeerConnection === 'undefined') { this.np.showChoose(t('online.connectFail')); return; }
      let desc;
      try { desc = decodeSignal(offerText); } catch (e) { this.np.setStatus(t('online.badCode')); return; }
      if (desc.type !== 'offer') { this.np.setStatus(t('online.badCode')); return; }
      this.role = 'client'; this.mode = 'manual';
      try {
        const pc = this.pc = new RTCPeerConnection(STUN_CFG);
        pc.onconnectionstatechange = () => this.watchPc();
        pc.ondatachannel = (ev) => { this.attachRTC(ev.channel); };
        this.np.view = 'manualClient'; this.np.status = t('online.connecting'); this.np.render();
        pc.setRemoteDescription(desc).then(() => pc.createAnswer())
          .then((ans) => pc.setLocalDescription(ans))
          .then(() => waitIce(pc, 2600))
          .then(() => {
            if (this.closed) return;
            this.answerText = encodeSignal(pc.localDescription);
            this.np.status = t('online.manualWait'); this.np.render();
          })
          .catch(() => { if (!this.closed) { this.dispose(false); this.np.session = null; this.np.showChoose(t('online.connectFail')); } });
      } catch (e) { this.dispose(false); this.np.session = null; this.np.showChoose(t('online.connectFail')); }
    }
    attachRTC(dc) {
      this.dc = dc;
      dc.onopen = () => this.onOpen();
      dc.onmessage = (ev) => {
        let m = ev.data;
        if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { return; } }
        if (m && typeof m === 'object') this.onMessage(m);
      };
      dc.onclose = () => this.onChannelClose();
      dc.onerror = () => { if (!this.connected) this.failJoin(t('online.connectFail')); };
      this.chan = {
        send: (o) => { try { if (dc.readyState === 'open') dc.send(JSON.stringify(o)); } catch (e) {} },
        close: () => { try { dc.close(); } catch (e) {} }
      };
    }
    watchPc() {
      if (!this.pc || this.closed) return;
      const st = this.pc.connectionState || this.pc.iceConnectionState;
      if (st === 'failed' || st === 'closed') this.onChannelClose();
      else if (st === 'disconnected') {
        if (!this._dcGrace) this._dcGrace = setTimeout(() => {
          this._dcGrace = null;
          if (this.closed) return;
          const s2 = this.pc && (this.pc.connectionState || this.pc.iceConnectionState);
          if (s2 !== 'connected' && s2 !== 'completed') this.onChannelClose();
        }, 2500);
      } else if (st === 'connected' || st === 'completed') { this.lastRecv = now(); }
    }

    /* ---- channel open / messages ---- */
    onOpen() {
      if (this.closed || this.connected) return;
      this.connected = true; this.lastRecv = now(); this.np.brokerFailed = false;
      this.np.view = 'select'; this.np.status = ''; this.np.statusBad = false;
      this.send({ t: 'sel', c: this.myChar, r: false });
      this.addInterval(() => this.heartbeat(), PING_MS);
      this.addInterval(() => { if (this.connected && now() - this.lastRecv > TIMEOUT_MS) this.onChannelClose(); }, 500);
      this.np.render();
    }
    heartbeat() {
      if (!this.connected) return;
      this.send({ t: 'ping', q: ++this.pingSeq, ts: Date.now() });
    }
    send(o) {
      if (this.closed || !this.chan || !this.connected) return;
      this.chan.send(o);
    }
    onMessage(m) {
      if (this.closed) return;
      this.lastRecv = now();
      switch (m.t) {
        case 'ping': this.send({ t: 'pong', ts: m.ts }); break;
        case 'pong': { const rtt = Math.max(1, Date.now() - m.ts); this.ping = rtt; this.np.updatePing(); break; }
        case 'sel':
          this.oppChar = m.c || null; this.oppReady = !!m.r;
          if (this.np.view === 'select') this.np.render();
          this.maybeStart();
          break;
        case 'start':
          if (this.role === 'client' && !this.attached) this.startBattle(m.p1, m.p2);
          break;
        case 'in':
          if (this.role === 'host' && this.netAdapter) { this.netAdapter.remote = unpackInput(m.m | 0); this.lastInputAt = now(); }
          break;
        case 'snap':
          if (this.role === 'client' && !this.closed) this.onSnap(m);
          break;
        case 'ev':
          if (this.role === 'client' && !this.closed) this.onEvent(m);
          break;
        case 'bye':
          this.onChannelClose();
          break;
      }
    }
    maybeStart() {
      if (this.role !== 'host' || this.attached || !this.connected) return;
      if (!this.myReady || !this.oppReady || !this.myChar || !this.oppChar) return;
      if (!WM.I18N) return;
      const p1 = this.myChar, p2 = this.oppChar;
      this.send({ t: 'start', p1: p1, p2: p2 });
      this.startBattle(p1, p2);
    }

    /* ---- battle attach / detach ---- */
    startBattle(p1, p2) {
      const np = this.np, ui = np.ui, g = np.game;
      if (this.attached) return;
      this.prevAdapter = g.adapter;
      this.netAdapter = new NetAdapter(this, np.localAdapter, this.role);
      g.adapter = this.netAdapter;
      g.net = this;
      g.netEmit = (k, d) => { if (this.role === 'host') this.send({ t: 'ev', e: k, d: d }); };
      const orig = g.hooks;
      this.origHooks = orig;
      const self = this;
      g.hooks = Object.assign({}, orig, {
        announce: function (text, cls, dur) { if (self.role === 'host') self.send({ t: 'ev', e: 'announce', d: { text: text, cls: cls, dur: dur } }); if (orig.announce) orig.announce(text, cls, dur); },
        result: function (info) { if (self.role === 'host') self.send({ t: 'ev', e: 'result', d: info }); if (orig.result) orig.result(info); }
      });
      this.attached = true;
      this.curSnap = null; this.prevSnap = null; this._lastRound = null; this.lastRecv = now(); this.lastInputAt = 0;
      np.hideLobby();
      ui.beginCombat({ mode: 'online', sub: 'net', p1: p1, p2: p2, difficulty: 'normal', aiArchetype: 'pressure', stage: 'seoul-rooftop', bodyWear: false });
      np.updatePing();
    }
    detach() {
      if (!this.attached) return;
      const g = this.np.game;
      g.adapter = this.prevAdapter; this.prevAdapter = null;
      g.hooks = this.origHooks; this.origHooks = null;
      g.net = null; g.netEmit = null;
      this.netAdapter = null; this.attached = false;
    }
    dispose(sendBye) {
      if (this.closed) return;
      if (sendBye && this.connected) { try { this.send({ t: 'bye' }); } catch (e) {} }
      this.detach();
      this.clearTimers();
      this.closed = true; this.connected = false;
      try { if (this.chan) this.chan.close(); } catch (e) {}
      try { if (this.conn) this.conn.close(); } catch (e) {}
      try { if (this.pc) this.pc.close(); } catch (e) {}
      try { if (this.peer) this.peer.destroy(); } catch (e) {}
      this.chan = null; this.conn = null; this.pc = null; this.peer = null;
    }
    onChannelClose() {
      if (this.closed) return;
      const np = this.np, g = np.game;
      const wasBattle = this.attached;
      const resEl = np.el.result;
      const over = g.state === 'matchEnd' || (resEl && !resEl.classList.contains('hidden'));
      this.connected = false;
      this.dispose(false);
      if (np.session === this) np.session = null;
      np.hidePingBadge();
      if (wasBattle && !over) {
        try { g.refreshMenu(); } catch (e) {}
        document.body.classList.remove('in-match');
        try { np.ui.resetTouchState(); } catch (e) {}
        np.showDisconnect();
      } else if (wasBattle && over) {
        // match over: quietly drop the link, the result card stays
        np.updatePing();
      } else {
        np.showChoose(t('online.disconnect'));
      }
    }

    /* ---- host → client state ---- */
    hostSnap(frame) {
      if (!this.connected || (frame % SNAP_EVERY) !== 0) return;
      const g = this.np.game;
      if (!g || !g.fighters || g.fighters.length < 2) return;
      const pj = [];
      for (const p of g.projectiles) pj.push({ o: p.owner.index, x: r1(p.x), h: Math.round(p.h), r: p.r, ex: p.ex ? 1 : 0, t: p.t, vx: r1(p.vx) });
      this.send({
        t: 'snap', f: frame, rd: g.round, tm: g.timerFrames, rw: g.roundWins, st: g.state,
        ps: [encFighter(g.fighters[0]), encFighter(g.fighters[1])], pj: pj
      });
    }
    onSnap(m) {
      const tn = now();
      if (this.curSnap) { const dt = tn - this.snapAt; if (dt > 4 && dt < 400) this.snapInterval = this.snapInterval * 0.82 + dt * 0.18; }
      this.prevSnap = this.curSnap; this.curSnap = m; this.snapAt = tn;
    }

    /* ---- client: apply host snapshot + interpolate (called from Game.step at 60Hz) ---- */
    clientStep() {
      const g = this.np.game;
      if (!g) return;
      if (g.adapter && g.adapter.poll) { try { g.adapter.poll(g.frame); } catch (e) {} }
      const cur = this.curSnap;
      if (!cur) { g.updateFx(); return; }
      const prev = this.prevSnap || cur;
      const span = Math.max(16, this.snapInterval || 33);
      const a = clamp((now() - this.snapAt) / span, 0, 1);
      if (cur.rd !== this._lastRound) {
        const first = this._lastRound === null;
        this._lastRound = cur.rd;
        if (!first && g.hooks.roundReset) g.hooks.roundReset();
      }
      g.state = cur.st; g.round = cur.rd; g.timerFrames = cur.tm;
      if (cur.rw) { g.roundWins[0] = cur.rw[0]; g.roundWins[1] = cur.rw[1]; }
      g.hitstop = 0; g.slowmo = 0;
      for (let i = 0; i < 2; i++) {
        const f = g.fighters[i], c = cur.ps[i], p = (prev.ps && prev.ps[i]) || c;
        f.x = p.x + (c.x - p.x) * a;
        f.y = Math.max(0, p.y + (c.y - p.y) * a);
        applySnapFighter(f, c);
      }
      const pj = cur.pj || [];
      const nxt = [];
      for (let i = 0; i < pj.length; i++) {
        const o = pj[i];
        const owner = g.fighters[o.o] || g.fighters[0];
        nxt.push({ owner: owner, x: o.x, h: o.h, r: o.r, ex: !!o.ex, t: o.t, vx: o.vx, dead: false, dmg: 0, chip: 0, power: 1, range: 99999, spawnX: o.x });
        if (g.frame % 2 === 0) {
          const col = owner.color, col2 = owner.color2;
          g.fx.push({ type: 'dot', x: o.x - o.vx * 0.6 + (Math.random() - 0.5) * o.r * 0.8, h: o.h + (Math.random() - 0.5) * o.r, vx: -o.vx * 0.08 + (Math.random() - 0.5) * 1.2, vh: Math.random() * 1.0 - 0.4, life: 8 + Math.random() * 8, max: 16, size: 2.2 + Math.random() * 2.8, color: Math.random() < 0.5 ? col : col2, grav: -0.02, add: true });
        }
      }
      g.projectiles = nxt;
      g.updateFx();
    }

    /* ---- client: host event FX ---- */
    onEvent(m) {
      const g = this.np.game, ui = this.np.ui, audio = this.np.audio, d = m.d || {};
      switch (m.e) {
        case 'hit':
          if (g.spawnHitSpark) g.spawnHitSpark(d.x, d.h, d.dir, { kind: d.kind, ex: !!d.ex, proj: !!d.proj });
          if (audio) audio.sfx(d.ex ? 'sfx-special' : (d.kind === 'heavy' || d.kind === 'air' || d.kind === 'grab' ? 'sfx-heavy' : 'sfx-light'));
          break;
        case 'block':
          if (g.spawnBlockSpark) g.spawnBlockSpark(d.x, d.h, d.dir);
          if (audio) audio.sfx('sfx-guard');
          break;
        case 'parry':
          if (g.spawnParrySpark) g.spawnParrySpark(d.x, d.h, d.dir);
          if (audio) audio.sfx('sfx-parry');
          break;
        case 'grab':
          g.rings.push({ kind: 'ring', x: d.x, h: 120, t: 0, dur: 10, r0: 8, r1: 46, color: '#ffe36b', thick: 4 });
          if (audio) audio.sfx('sfx-grab');
          break;
        case 'ko':
          g.flashAlpha = 0.9; g.flashColor = '#ffffff'; g.darkAlpha = 0.42; g.addShake(18, 1);
          break;
        case 'super':
          if (g.fighters[d.o] && g.startSuperFlash) g.startSuperFlash(g.fighters[d.o]);
          break;
        case 'proj':
          if (audio) audio.sfx('sfx-special');
          break;
        case 'announce':
          if (g.hooks.announce) g.hooks.announce(d.text, d.cls, d.dur);
          break;
        case 'result':
          if (d && typeof d === 'object' && d.winner != null) {
            g.state = 'matchEnd';
            g.matchInfo = d;
            if (d.score) { g.roundWins[0] = d.score[0]; g.roundWins[1] = d.score[1]; }
            if (g.hooks.result) g.hooks.result(d);
          }
          break;
      }
    }
  }

  /* ================================================================== NetPlay (lobby UI + singleton) */
  const NetPlay = {
    ui: null, game: null, audio: null, localAdapter: null, session: null,
    view: 'choose', status: '', statusBad: false, openManual: false, brokerFailed: false, autoRoom: null,
    el: {}, _bound: false,

    init(ctx) {
      this.ui = ctx.ui; this.game = ctx.game; this.audio = ctx.audio; this.localAdapter = ctx.adapter;
      this.el.lobby = document.getElementById('netLobby');
      this.el.body = document.getElementById('netBody');
      this.el.ping = document.getElementById('netPing');
      this.el.close = document.getElementById('netClose');
      this.el.dc = document.getElementById('netDc');
      this.el.dcBtn = document.getElementById('netDcBtn');
      this.el.badge = document.getElementById('netBadge');
      this.el.result = document.getElementById('result');
      if (this.el.close) this.el.close.addEventListener('click', () => { this.closeLobby(); });
      if (this.el.body) {
        this.el.body.addEventListener('click', (e) => this.onClick(e));
        this.el.body.addEventListener('toggle', (e) => { if (e.target && e.target.id === 'netManual') this.openManual = !!e.target.open; }, true);
        this.el.body.addEventListener('input', (e) => { if (e.target && e.target.id === 'netOfferIn') this.openManual = true; }, true);
      }
      if (this.el.dcBtn) this.el.dcBtn.addEventListener('click', () => this.dcToLobby());
      window.addEventListener('wm:lang', () => { if (!I18Nh(this.el.lobby)) this.render(); });
      window.addEventListener('wm:monetization', () => { if (!I18Nh(this.el.lobby)) this.render(); });
      window.addEventListener('keydown', (e) => {
        if (e.code === 'Escape' && this.el.lobby && !this.el.lobby.classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); this.closeLobby(); }
      }, true);
      // ?room=CODE invite link → open the lobby and join automatically once the game is ready
      try {
        const m = /[?&]room=([A-Za-z0-9-]+)/.exec(location.search || '');
        if (m) this.autoRoom = m[1];
      } catch (e) {}
      if (this.autoRoom) {
        let tries = 0;
        const timer = setInterval(() => {
          tries++;
          const ready = this.game && this.game.ready && this.ui && this.ui.el && this.ui.el.loading && this.ui.el.loading.classList.contains('done');
          if (ready || tries > 120) {
            clearInterval(timer);
            if (!ready) return;
            this.openLobby();
            const c = normCode(this.autoRoom);
            if (validCode(c)) this.doJoin(c); else this.setStatus(t('online.badCode'));
          }
        }, 250);
      }
    },

    /* ---------------- lobby visibility ---------------- */
    openLobby() {
      if (!this.el.lobby) return;
      this.el.lobby.classList.remove('hidden');
      if (!this.session) { this.view = 'choose'; this.status = ''; }
      this.render();
    },
    hideLobby() { if (this.el.lobby) this.el.lobby.classList.add('hidden'); },
    closeLobby() {
      const s = this.session;
      if (s) { s.dispose(true); this.session = null; }
      this.hidePingBadge();
      this.hideLobby();
      this.view = 'choose'; this.status = ''; this.openManual = false; this.brokerFailed = false;
    },
    showChoose(msg) {
      this.session = null; this.view = 'choose'; this.status = msg || ''; this.statusBad = !!msg; this.hidePingBadge();
      this.el.lobby.classList.remove('hidden');
      this.render();
    },

    /* ---------------- disconnect banner ---------------- */
    showDisconnect() {
      this.hideLobby();
      if (this.el.dc) this.el.dc.classList.remove('hidden');
    },
    hideDisconnect() { if (this.el.dc) this.el.dc.classList.add('hidden'); },
    dcToLobby() {
      this.hideDisconnect();
      this.hideLobby();
      // game net already detached on disconnect → leave the match screen, then reopen the lobby
      this.session = null;
      try { this.ui.leaveCombat(true); } catch (e) {}
      this.openLobby();
    },
    onLeaveCombat() {
      this.hidePingBadge();
      this.hideDisconnect();
      if (this.session) { this.session.dispose(true); this.session = null; }
      this.view = 'choose'; this.status = ''; this.openManual = false; this.brokerFailed = false;
    },

    /* ---------------- ping / badge ---------------- */
    updatePing() {
      const s = this.session;
      const txt = s && s.connected ? 'P2P ' + (s.ping || 0) + 'ms' : '';
      if (this.el.badge) {
        const inMatch = document.body.classList.contains('in-match') && this.game && this.game.cfg && this.game.cfg.mode === 'online';
        this.el.badge.textContent = txt;
        this.el.badge.classList.toggle('hidden', !(txt && inMatch));
      }
      if (this.el.ping) {
        const inLobby = this.el.lobby && !this.el.lobby.classList.contains('hidden');
        this.el.ping.textContent = txt;
        this.el.ping.classList.toggle('hidden', !(txt && inLobby));
      }
    },
    hidePingBadge() {
      if (this.el.badge) { this.el.badge.classList.add('hidden'); this.el.badge.textContent = ''; }
      if (this.el.ping) { this.el.ping.classList.add('hidden'); this.el.ping.textContent = ''; }
    },

    /* ---------------- actions ---------------- */
    startHost() {
      this.closeSessionSilent();
      this.brokerFailed = false; this.status = '';
      const s = this.session = new NetSession(this, 'host', 'broker');
      s.hostCode();
    },
    doJoin(code6) {
      this.closeSessionSilent();
      this.brokerFailed = false; this.status = '';
      const s = this.session = new NetSession(this, 'client', 'broker');
      s.joinCode(code6);
    },
    closeSessionSilent() {
      if (this.session) { this.session.dispose(false); this.session = null; }
    },
    setStatus(msg) {
      this.status = msg || ''; this.statusBad = !!msg;
      const el = document.getElementById('netStatus');
      if (el) { el.textContent = this.status; el.classList.add('bad'); }
      const el2 = document.getElementById('netChooseStatus');
      if (el2) { el2.textContent = this.status; el2.classList.add('bad'); }
    },
    pick(code) { return WM.I18N ? WM.I18N.pick(code) : code; },

    onClick(e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!btn) return;
      const act = btn.dataset.act;
      const s = this.session;
      if (act === 'host') { this.audio && this.audio.sfx('sfx-ui'); this.startHost(); return; }
      if (act === 'join') {
        this.audio && this.audio.sfx('sfx-ui');
        const inp = document.getElementById('netCodeInput');
        const c = normCode(inp ? inp.value : '');
        if (validCode(c)) this.doJoin(c);
        else { this.setStatus(t('online.badCode')); if (inp) { try { inp.focus(); } catch (er) {} } }
        return;
      }
      if (act === 'manualHost') { this.startManualHost(); return; }
      if (act === 'manualJoin') { this.startManualJoin(btn); return; }
      if (act === 'copyCode') { this.copyText(s && s.code ? 'WMA-' + s.code : '', btn); return; }
      if (act === 'copyLink') { this.copyText(this.inviteLink(s), btn); return; }
      if (act === 'copyOffer') { this.copyText(s ? s.offerText : '', btn); return; }
      if (act === 'copyAnswer') { this.copyText(s ? s.answerText : '', btn); return; }
      if (act === 'applyAnswer') {
        const ta = document.getElementById('netAnswerIn');
        if (s && ta) s.acceptAnswer(ta.value);
        return;
      }
      if (act === 'pick') {
        if (!s || !s.connected) return;
        const c = btn.dataset.char;
        if (WM.Monetization && WM.Monetization.CHARS[c] && !WM.Monetization.isSelectable(c)) {
          this.audio && this.audio.sfx('sfx-ui');
          WM.Monetization.openShop(c);
          return;
        }
        if (s.myChar === c) return;
        s.myChar = c; s.myReady = false;
        s.send({ t: 'sel', c: s.myChar, r: false });
        this.audio && this.audio.sfx('sfx-ui');
        this.render();
        return;
      }
      if (act === 'ready') {
        if (!s || !s.connected || !s.myChar) return;
        s.myReady = !s.myReady;
        s.send({ t: 'sel', c: s.myChar, r: s.myReady });
        this.audio && this.audio.sfx('sfx-ui');
        this.render();
        s.maybeStart();
        return;
      }
    },
    startManualHost() {
      this.closeSessionSilent();
      this.brokerFailed = false; this.status = '';
      const s = this.session = new NetSession(this, 'host', 'manual');
      s.manualHost();
    },
    startManualJoin(btn) {
      const ta = document.getElementById('netOfferIn');
      const txt = ta ? ta.value : '';
      if (!txt || !txt.trim()) { this.setStatus(t('online.badCode')); return; }
      this.closeSessionSilent();
      this.brokerFailed = false; this.status = '';
      const s = this.session = new NetSession(this, 'client', 'manual');
      s.manualJoin(txt);
    },
    inviteLink(s) {
      if (!s || !s.code) return '';
      const base = location.origin + location.pathname;
      return base + '?room=' + s.code;
    },
    async copyText(txt, btn) {
      if (!txt) return false;
      let ok = false;
      try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(txt); ok = true; } } catch (e) { ok = false; }
      if (!ok) {
        try {
          const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.opacity = '0';
          document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); document.body.removeChild(ta);
        } catch (e) { ok = false; }
      }
      if (btn) {
        const old = btn.textContent;
        btn.textContent = ok ? t('online.copied') : t('online.copyFail');
        setTimeout(() => { try { btn.textContent = old; } catch (e) {} }, 1200);
      }
      return ok;
    },

    /* ---------------- templates ---------------- */
    tplChoose() {
      const st = `<div id="netChooseStatus" class="net-status${this.statusBad ? ' bad' : ''}">${esc(this.status || '')}</div>`;
      const open = (this.openManual || this.brokerFailed) ? ' open' : '';
      return `
        <div class="net-choose">
          <div class="net-actions">
            <button id="netHostBtn" class="btn" type="button" data-act="host">${esc(t('online.host'))}</button>
            <button id="netJoinBtn" class="btn ghost" type="button" data-act="join">${esc(t('online.join'))}</button>
          </div>
          <div class="net-join-row">
            <input id="netCodeInput" class="net-input" type="text" maxlength="14" placeholder="${esc(t('online.codePh'))}" autocomplete="off" autocapitalize="characters" spellcheck="false">
            <button id="netJoinGo" class="btn gold small" type="button" data-act="join">${esc(t('online.joinBtn'))}</button>
          </div>
          ${st}
          <details id="netManual" class="net-manual"${open}>
            <summary>${esc(t('online.manual'))}</summary>
            <div class="net-manual-btns">
              <button id="netManualHost" class="btn ghost small" type="button" data-act="manualHost">${esc(t('online.manualHost'))}</button>
              <button id="netManualJoin" class="btn ghost small" type="button" data-act="manualJoin">${esc(t('online.manualJoin'))}</button>
            </div>
            <div class="net-manual-grid">
              <div class="net-mcol">
                <div class="tiny">${esc(t('online.offerInPh'))}</div>
                <textarea id="netOfferIn" class="net-ta" rows="3" spellcheck="false" autocomplete="off"></textarea>
              </div>
              <div class="net-mcol net-mcol-hint">
                <div class="tiny">${esc(t('online.answerLabel'))}</div>
                <div class="tiny">${esc(t('online.manual'))}</div>
              </div>
            </div>
          </details>
        </div>`;
    },
    tplHostWait() {
      const s = this.session;
      const code = s && s.code ? s.code : '';
      const link = esc(this.inviteLink(s));
      const st = this.status ? esc(this.status) : esc(t('online.waiting'));
      const bad = this.statusBad;
      return `
        <div class="net-room">
          <div class="net-line">
            <span class="label">${esc(t('online.codeLabel'))}</span>
            <span id="netCode" class="net-code">WMA-${esc(code)}</span>
            <button id="netCopyCode" class="btn ghost small" type="button" data-act="copyCode">${esc(t('online.copy'))}</button>
          </div>
          <div class="net-line">
            <span class="label">${esc(t('online.linkLabel'))}</span>
            <input id="netLink" class="net-input grow" type="text" readonly value="${link}">
            <button id="netCopyLink" class="btn ghost small" type="button" data-act="copyLink">${esc(t('online.copy'))}</button>
          </div>
          <div id="netStatus" class="net-status${bad ? ' bad' : ''}">${st}</div>
        </div>`;
    },
    tplJoining() {
      return `<div class="net-room"><div id="netStatus" class="net-status">${esc(this.status || t('online.joining'))}</div></div>`;
    },
    tplManualHost() {
      const s = this.session;
      const offer = s && s.offerText ? esc(s.offerText) : '';
      return `
        <div class="net-manual-live">
          <div class="net-mcol">
            <div class="tiny">${esc(t('online.offerLabel'))}</div>
            <textarea id="netOfferOut" class="net-ta" rows="3" readonly>${offer}</textarea>
            <button id="netCopyOffer" class="btn ghost small" type="button" data-act="copyOffer">${esc(t('online.copy'))}</button>
          </div>
          <div class="net-mcol">
            <div class="tiny">${esc(t('online.answerInPh'))}</div>
            <textarea id="netAnswerIn" class="net-ta" rows="3" spellcheck="false" autocomplete="off" placeholder="${esc(t('online.answerInPh'))}"></textarea>
            <button id="netApplyAnswer" class="btn small" type="button" data-act="applyAnswer">${esc(t('online.applyAnswer'))}</button>
          </div>
        </div>
        <div id="netStatus" class="net-status${this.statusBad ? ' bad' : ''}">${esc(this.status || '')}</div>`;
    },
    tplManualClient() {
      const s = this.session;
      const ans = s && s.answerText ? esc(s.answerText) : '';
      return `
        <div class="net-manual-live">
          <div class="net-mcol">
            <div class="tiny">${esc(t('online.answerLabel'))}</div>
            <textarea id="netAnswerOut" class="net-ta" rows="3" readonly>${ans}</textarea>
            <button id="netCopyAnswer" class="btn ghost small" type="button" data-act="copyAnswer">${esc(t('online.copy'))}</button>
          </div>
          <div class="net-mcol net-mcol-hint">
            <div class="tiny">${esc(t('online.manualWait'))}</div>
          </div>
        </div>
        <div id="netStatus" class="net-status${this.statusBad ? ' bad' : ''}">${esc(this.status || '')}</div>`;
    },
    tplSelect() {
      const s = this.session;
      const cmb = this.game.combatants;
      const keys = CHAR_ORDER.filter(k => cmb[k] && cmb[k].status === 'PLAYABLE');
      const cards = keys.map(k => {
        const c = cmb[k];
        const nm = esc(this.pick(c.names));
        const art = esc(this.pick(c.primaryArt).replace(/\s*\(.*?\)\s*/g, ' ').trim());
        const locked = !!(WM.Monetization && WM.Monetization.CHARS[k] && !WM.Monetization.isSelectable(k));
        const lock = locked ? `<span class="lockmark" aria-hidden="true">🔒</span>` : '';
        return `<button class="fcard net-fcard${s.myChar === k ? ' sel' : ''}${locked ? ' lockcard' : ''}" data-act="pick" data-char="${esc(k)}" type="button"${locked ? ' data-locked="1"' : ''}>
          <img src="${esc(c.portrait)}" alt=""><span class="shade"></span>${lock}
          <span class="info"><span class="nm">${nm}</span><span class="sub">${art}</span></span>
        </button>`;
      }).join('');
      const nameOf = (k) => (k && cmb[k]) ? esc(this.pick(cmb[k].names)) : '—';
      const roleTag = s.role === 'host' ? t('online.hostBadge') : t('online.guestBadge');
      let st = t('online.pickFirst');
      if (s.myReady && s.oppReady) st = t('online.bothReady');
      else if (s.myReady) st = t('online.waitingOpp');
      else if (s.myChar) st = t('online.ready');
      const dis = s.myChar ? '' : ' disabled';
      return `
        <div class="net-select">
          <div class="net-vs">
            <span class="net-side me"><em>${esc(roleTag)}</em> ${esc(t('online.you'))}: <b id="netMeChar">${nameOf(s.myChar)}</b> <i class="${s.myReady ? 'ok' : ''}">${s.myReady ? esc(t('online.readyTag')) : esc(s.myChar ? t('online.waitTag') : '')}</i></span>
            <span class="net-side opp">${esc(t('online.opp'))}: <b id="netOppChar">${nameOf(s.oppChar)}</b> <i class="${s.oppReady ? 'ok' : ''}">${s.oppReady ? esc(t('online.readyTag')) : ''}</i></span>
          </div>
          <div class="fcards net-fcards" id="netChars">${cards}</div>
          <div class="net-ready-row">
            <button id="netReadyBtn" class="btn${s.myReady ? ' gold' : ''}" type="button" data-act="ready"${dis}>${esc(s.myReady ? t('online.unready') : t('online.ready'))}</button>
            <span id="netReadyStatus" class="net-status">${esc(st)}</span>
          </div>
        </div>`;
    },
    render() {
      if (!this.el.body) return;
      this.updatePing();
      if (this.view === 'hostwait') this.el.body.innerHTML = this.tplHostWait();
      else if (this.view === 'joining') this.el.body.innerHTML = this.tplJoining();
      else if (this.view === 'manualHost') this.el.body.innerHTML = this.tplManualHost();
      else if (this.view === 'manualClient') this.el.body.innerHTML = this.tplManualClient();
      else if (this.view === 'select' && this.session) this.el.body.innerHTML = this.tplSelect();
      else this.el.body.innerHTML = this.tplChoose();
    }
  };

  function I18Nh(el) { return !el || el.classList.contains('hidden'); }
  function that_broker(np, msg) {
    np.closeSessionSilent();
    np.brokerFailed = true; np.openManual = true; np.view = 'choose';
    np.showChoose(msg);
    np.statusBad = true;
    const el = document.getElementById('netChooseStatus');
    if (el) el.classList.add('bad');
  }
  NetPlay.brokerFail = function (msg) { that_broker(this, msg); };

  WM.NetPlay = NetPlay;
  WM.NetSession = NetSession;
  window.__WMA_NET = { packInput: packInput, unpackInput: unpackInput, encFighter: encFighter, encodeSignal: encodeSignal, decodeSignal: decodeSignal, normCode: normCode, validCode: validCode };
})();
