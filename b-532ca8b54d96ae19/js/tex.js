/* =========================================================================
   BLACKOUT 3D v2.0 — procedural high-res CanvasTexture library (zero assets)
   Exposes window.BO3D.TEX.tex(name, rx, ry)
   ========================================================================= */
(function () {
  'use strict';
  const T = (window.BO3D = window.BO3D || {});
  const cache = {};
  const canv = {};

  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function C(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rgb(r, g, b, a) { return 'rgba(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ',' + (a == null ? 1 : a) + ')'; }

  function grain(x, w, h, R, n, amp, alpha) {
    for (let i = 0; i < n; i++) {
      const px = R() * w, py = R() * h, v = (R() * 2 - 1) * amp;
      x.fillStyle = v > 0 ? rgb(255, 255, 255, alpha * R()) : rgb(0, 0, 0, alpha * R());
      x.fillRect(px, py, 1 + R() * 2, 1 + R() * 2);
    }
  }
  function blotches(x, w, h, R, n, rmin, rmax, col, alpha) {
    for (let i = 0; i < n; i++) {
      const px = R() * w, py = R() * h, r = rmin + R() * (rmax - rmin);
      const g = x.createRadialGradient(px, py, 0, px, py, r);
      g.addColorStop(0, col.replace('$A', alpha * (0.4 + R() * 0.6)));
      g.addColorStop(1, col.replace('$A', 0));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 6.2832); x.fill();
    }
  }
  function cracks(x, w, h, R, n, col, lw) {
    x.strokeStyle = col; x.lineWidth = lw || 1.2;
    for (let i = 0; i < n; i++) {
      let px = R() * w, py = R() * h; x.beginPath(); x.moveTo(px, py);
      const steps = 4 + (R() * 6 | 0);
      for (let k = 0; k < steps; k++) { px += (R() - 0.5) * 46; py += (R() - 0.2) * 34; x.lineTo(px, py); }
      x.stroke();
    }
  }
  function concrete(x, w, h, R, r, g, b, opt) {
    opt = opt || {};
    const gr = x.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, rgb(r + 8, g + 8, b + 9));
    gr.addColorStop(1, rgb(r - 10, g - 10, b - 8));
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    blotches(x, w, h, R, 26, w * 0.05, w * 0.28, 'rgba(0,0,0,$A)', 0.16);
    blotches(x, w, h, R, 18, w * 0.04, w * 0.2, 'rgba(255,255,255,$A)', 0.07);
    grain(x, w, h, R, w * h / 14, 1, 0.1);
    if (opt.cracks !== false) cracks(x, w, h, R, 4, 'rgba(0,0,0,.42)', 1.4);
  }
  function hazardStripes(x, X, Y, W, H, step, c1, c2) {
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip();
    x.fillStyle = c1; x.fillRect(X, Y, W, H);
    x.fillStyle = c2;
    for (let k = -H; k < W + H; k += step * 2) {
      x.beginPath(); x.moveTo(X + k, Y); x.lineTo(X + k + step, Y); x.lineTo(X + k + step + H, Y + H); x.lineTo(X + k + H, Y + H); x.closePath(); x.fill();
    }
    x.restore();
  }
  function stencil(x, text, px, py, size, color, font, align) {
    x.save();
    x.font = '700 ' + size + 'px ' + (font || "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif");
    x.textAlign = align || 'center'; x.textBaseline = 'middle';
    x.fillStyle = color; x.fillText(text, px, py);
    x.restore();
  }
  function wear(x, w, h, R, n) {
    for (let i = 0; i < n; i++) {
      x.fillStyle = 'rgba(' + (20 + R() * 30 | 0) + ',' + (20 + R() * 30 | 0) + ',' + (22 + R() * 30 | 0) + ',0.5)';
      x.fillRect(R() * w, R() * h, 1 + R() * 6, 1 + R() * 2);
    }
  }

  /* ---------------------------------------------------------------- builders */
  const build = {
    floorConcrete() {
      const w = 512, h = 512, c = C(w, h), x = c.getContext('2d'), R = mulberry32(11);
      concrete(x, w, h, R, 92, 98, 104);
      // slab seams 2x2
      x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 3;
      for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 256, 0); x.lineTo(i * 256, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 256); x.lineTo(w, i * 256); x.stroke(); }
      x.strokeStyle = 'rgba(255,255,255,.06)'; x.lineWidth = 1;
      for (let i = 0; i <= 2; i++) { x.beginPath(); x.moveTo(i * 256 + 3, 0); x.lineTo(i * 256 + 3, h); x.stroke(); }
      blotches(x, w, h, R, 9, 20, 80, 'rgba(10,12,14,$A)', 0.35);
      grain(x, w, h, R, 9000, 1, 0.1);
      return c;
    },
    wallConcrete() {
      const w = 512, h = 512, c = C(w, h), x = c.getContext('2d'), R = mulberry32(23);
      concrete(x, w, h, R, 112, 116, 120);
      // panels
      x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(256, 0); x.lineTo(256, h); x.stroke();
      x.beginPath(); x.moveTo(0, 128); x.lineTo(w, 128); x.stroke();
      x.beginPath(); x.moveTo(0, 384); x.lineTo(w, 384); x.stroke();
      // rivets
      x.fillStyle = 'rgba(30,32,36,.8)';
      for (let yy = 20; yy < h; yy += 62) { [14, 242, 270, 498].forEach(v => { x.beginPath(); x.arc(v, yy, 3, 0, 6.2832); x.fill(); }); }
      // stains dripping from top
      for (let i = 0; i < 16; i++) {
        const px = R() * w, len = 40 + R() * 220, ww = 4 + R() * 16;
        const g = x.createLinearGradient(0, 0, 0, len);
        const dark = R() < 0.6;
        g.addColorStop(0, dark ? 'rgba(18,16,14,.5)' : 'rgba(70,18,14,.42)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = g; x.fillRect(px, 0, ww, len);
      }
      // hazard band at bottom
      hazardStripes(x, 0, h - 54, w, 42, 16, 'rgba(196,150,20,.85)', 'rgba(18,18,18,.85)');
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(0, h - 58, w, 4);
      // stencil marks
      stencil(x, 'B-07', 384, 78, 54, 'rgba(230,230,230,.24)');
      stencil(x, '격리', 110, 200, 44, 'rgba(200,60,40,.32)', "'Black Han Sans', sans-serif");
      wear(x, w, h, R, 140);
      return c;
    },
    ceiling() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(37);
      concrete(x, w, h, R, 38, 42, 50, { cracks: false });
      x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = 4;
      x.strokeRect(0, 0, w, h); x.beginPath(); x.moveTo(0, 128); x.lineTo(w, 128); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.06)'; x.strokeRect(6, 6, w - 12, h - 12);
      grain(x, w, h, R, 2500, 1, 0.12);
      return c;
    },
    hazard() {
      const w = 128, h = 128, c = C(w, h), x = c.getContext('2d');
      hazardStripes(x, 0, 0, w, h, 22, '#d9a514', '#141414');
      const R = mulberry32(3); wear(x, w, h, R, 120);
      return c;
    },
    tileLab() {
      const w = 512, h = 512, c = C(w, h), x = c.getContext('2d'), R = mulberry32(41);
      x.fillStyle = '#8f9aa0'; x.fillRect(0, 0, w, h);
      const n = 8, s = w / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = 168 + (R() * 26 | 0), tint = R() < 0.14;
        x.fillStyle = tint ? rgb(v - 30, v + 4, v + 10) : rgb(v, v + 4, v + 6);
        x.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
        const g = x.createLinearGradient(i * s, j * s, i * s + s, j * s + s);
        g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.10)');
        x.fillStyle = g; x.fillRect(i * s + 2, j * s + 2, s - 4, s - 4);
      }
      blotches(x, w, h, R, 16, 20, 90, 'rgba(28,44,40,$A)', 0.3);
      blotches(x, w, h, R, 6, 24, 70, 'rgba(60,180,150,$A)', 0.14);
      grain(x, w, h, R, 8000, 1, 0.07);
      return c;
    },
    wallLab() {
      const w = 512, h = 512, c = C(w, h), x = c.getContext('2d'), R = mulberry32(53);
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#c3ccd2'); g.addColorStop(0.55, '#a7b2ba'); g.addColorStop(1, '#7d8890');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // panel seams
      x.strokeStyle = 'rgba(20,28,34,.55)'; x.lineWidth = 4;
      for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); }
      x.beginPath(); x.moveTo(0, 300); x.lineTo(w, 300); x.stroke();
      // glowing teal stripe
      x.fillStyle = 'rgba(40,190,200,.75)'; x.fillRect(0, 306, w, 7);
      x.fillStyle = 'rgba(120,240,255,.35)'; x.fillRect(0, 304, w, 11);
      // grime
      blotches(x, w, h, R, 22, 20, 110, 'rgba(40,50,54,$A)', 0.28);
      for (let i = 0; i < 14; i++) {
        const px = R() * w, len = 30 + R() * 160, ww = 3 + R() * 9;
        const gg = x.createLinearGradient(0, 300, 0, 300 + len);
        gg.addColorStop(0, 'rgba(30,36,30,.45)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = gg; x.fillRect(px, 300, ww, len);
      }
      stencil(x, 'BIO-LAB · B3', 256, 120, 60, 'rgba(24,60,66,.55)');
      stencil(x, '생물 격리 구역', 256, 196, 40, 'rgba(24,60,66,.4)', "'Black Han Sans', sans-serif");
      // vent grille
      x.fillStyle = 'rgba(30,36,42,.8)'; x.fillRect(360, 350, 110, 54);
      x.fillStyle = 'rgba(140,160,170,.5)';
      for (let k = 0; k < 6; k++) x.fillRect(366, 356 + k * 8, 98, 3);
      grain(x, w, h, R, 6000, 1, 0.06);
      return c;
    },
    metal() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(67);
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#6b727b'); g.addColorStop(0.5, '#4b525b'); g.addColorStop(1, '#666d76');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) { x.strokeStyle = 'rgba(255,255,255,' + (R() * 0.09) + ')'; x.lineWidth = 1; const yy = R() * h; x.beginPath(); x.moveTo(0, yy); x.lineTo(w, yy + (R() - 0.5) * 6); x.stroke(); }
      blotches(x, w, h, R, 10, 10, 60, 'rgba(20,16,12,$A)', 0.35);
      grain(x, w, h, R, 2000, 1, 0.12);
      return c;
    },
    grip() {
      const w = 64, h = 64, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#1b1d21'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#0c0d10';
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { if ((i + j) % 2 === 0) { x.beginPath(); x.arc(i * 8 + 4, j * 8 + 4, 2.4, 0, 6.2832); x.fill(); } }
      return c;
    },
    corrugated() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(71);
      x.fillStyle = '#2c3a46'; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 16; i++) {
        const g = x.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
        g.addColorStop(0, 'rgba(0,0,0,.45)'); g.addColorStop(0.45, 'rgba(255,255,255,.12)'); g.addColorStop(0.55, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,0,0,.45)');
        x.fillStyle = g; x.fillRect(i * 16, 0, 16, h);
      }
      blotches(x, w, h, R, 14, 10, 70, 'rgba(120,70,30,$A)', 0.35);
      grain(x, w, h, R, 2500, 1, 0.1);
      return c;
    },
    grating() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(79);
      x.fillStyle = '#1a1e24'; x.fillRect(0, 0, w, h);
      x.fillStyle = '#3b434d';
      for (let j = 0; j < 16; j++) x.fillRect(0, j * 16, w, 6);
      for (let i = 0; i < 8; i++) x.fillRect(i * 32, 0, 4, h);
      blotches(x, w, h, R, 8, 10, 70, 'rgba(90,40,26,$A)', 0.3);
      return c;
    },
    helipad() {
      const w = 1024, h = 1024, c = C(w, h), x = c.getContext('2d'), R = mulberry32(97);
      concrete(x, w, h, R, 52, 58, 66);
      // wet sheen
      for (let i = 0; i < 26; i++) {
        const px = R() * w, py = R() * h, r = 30 + R() * 120;
        const g = x.createRadialGradient(px, py, 0, px, py, r);
        g.addColorStop(0, 'rgba(120,150,190,.16)'); g.addColorStop(1, 'rgba(120,150,190,0)');
        x.fillStyle = g; x.beginPath(); x.ellipse(px, py, r, r * 0.5, R() * 3, 0, 6.2832); x.fill();
      }
      x.translate(w / 2, h / 2);
      // hazard outer ring
      x.save();
      x.beginPath(); x.arc(0, 0, 496, 0, 6.2832); x.arc(0, 0, 462, 0, 6.2832, true); x.clip('evenodd');
      hazardStripes(x, -512, -512, 1024, 1024, 26, '#d9a514', '#1a1a1a');
      x.restore();
      // yellow circle
      x.strokeStyle = 'rgba(232,186,40,.92)'; x.lineWidth = 30; x.beginPath(); x.arc(0, 0, 400, 0, 6.2832); x.stroke();
      x.strokeStyle = 'rgba(232,186,40,.6)'; x.lineWidth = 8; x.beginPath(); x.arc(0, 0, 330, 0, 6.2832); x.stroke();
      // H
      x.fillStyle = 'rgba(236,240,244,.92)';
      x.fillRect(-150, -190, 62, 380); x.fillRect(88, -190, 62, 380); x.fillRect(-150, -31, 300, 62);
      stencil(x, 'HELIPAD 04', 0, 268, 62, 'rgba(232,238,244,.75)');
      stencil(x, 'OMEGA · 격리 해제', 0, -268, 46, 'rgba(255,80,60,.75)', "'Black Han Sans', sans-serif");
      // wear
      for (let i = 0; i < 900; i++) { x.fillStyle = 'rgba(30,34,40,' + (0.25 + R() * 0.5) + ')'; x.fillRect((R() - 0.5) * 1000, (R() - 0.5) * 1000, 2 + R() * 9, 2 + R() * 5); }
      return c;
    },
    tankLiquid() {
      const w = 128, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(101);
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#0c3b2e'); g.addColorStop(0.5, '#1f9a68'); g.addColorStop(1, '#06231c');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 46; i++) {
        const px = R() * w, py = R() * h, r = 2 + R() * 9;
        x.fillStyle = 'rgba(170,255,210,' + (0.1 + R() * 0.35) + ')'; x.beginPath(); x.arc(px, py, r, 0, 6.2832); x.fill();
      }
      // faint silhouette
      x.fillStyle = 'rgba(4,20,16,.55)'; x.beginPath(); x.ellipse(w / 2, h * 0.55, 22, 46, 0, 0, 6.2832); x.fill();
      x.beginPath(); x.arc(w / 2, h * 0.3, 16, 0, 6.2832); x.fill();
      return c;
    },
    glassGrid() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d');
      x.clearRect(0, 0, w, h);
      x.fillStyle = 'rgba(150,220,235,.10)'; x.fillRect(0, 0, w, h);
      x.strokeStyle = 'rgba(190,240,250,.55)'; x.lineWidth = 5;
      x.strokeRect(2, 2, w - 4, h - 4); x.beginPath(); x.moveTo(128, 0); x.lineTo(128, h); x.moveTo(0, 128); x.lineTo(w, 128); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 14;
      x.beginPath(); x.moveTo(30, 200); x.lineTo(110, 60); x.stroke();
      x.beginPath(); x.moveTo(120, 240); x.lineTo(220, 60); x.stroke();
      return c;
    },
    glow() {
      const w = 128, h = 128, c = C(w, h), x = c.getContext('2d');
      const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.65)'); g.addColorStop(0.6, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      return c;
    },
    slashArc() {
      const w = 256, h = 128, c = C(w, h), x = c.getContext('2d');
      x.clearRect(0, 0, w, h);
      // crescent band
      const g = x.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, 'rgba(120,220,255,0)'); g.addColorStop(0.35, 'rgba(150,235,255,.65)'); g.addColorStop(0.7, 'rgba(235,250,255,.95)'); g.addColorStop(1, 'rgba(120,220,255,0)');
      x.strokeStyle = g; x.lineWidth = 26; x.lineCap = 'round';
      x.beginPath(); x.arc(128, 250, 170, -2.25, -0.9); x.stroke();
      x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 6;
      x.beginPath(); x.arc(128, 250, 170, -2.2, -0.95); x.stroke();
      return c;
    },
    // v3.1: darker, irregular dried-blood splatter on a 512 canvas (no round cartoon blobs)
    blood() {
      const w = 512, h = 512, c = C(w, h), x = c.getContext('2d'), R = mulberry32(131);
      x.clearRect(0, 0, w, h);
      // pooled centre: many uneven semi-transparent layers with ragged edges
      for (let i = 0; i < 150; i++) {
        const a = R() * 6.2832, rr = Math.pow(R(), 1.8) * 200;
        const px = 256 + Math.cos(a) * rr, py = 256 + Math.sin(a) * rr * 0.92;
        const rad = 5 + R() * 42 * (1 - rr / 250);
        x.fillStyle = 'rgba(' + (34 + R() * 26 | 0) + ',' + (5 + R() * 4 | 0) + ',4,' + (0.16 + R() * 0.26) + ')';
        x.beginPath(); x.ellipse(px, py, rad, rad * (0.4 + R() * 0.8), R() * 3.14, 0, 6.2832); x.fill();
      }
      // radial cast-off streaks
      for (let i = 0; i < 70; i++) {
        const a = R() * 6.2832, r0 = 30 + R() * 120, len = 10 + R() * 70;
        const px = 256 + Math.cos(a) * r0, py = 256 + Math.sin(a) * r0 * 0.92;
        x.strokeStyle = 'rgba(' + (42 + R() * 24 | 0) + ',6,5,' + (0.14 + R() * 0.24) + ')';
        x.lineWidth = 1 + R() * 4; x.lineCap = 'round';
        x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * len * (0.7 + R() * 0.6), py + Math.sin(a) * len * 0.7); x.stroke();
      }
      // fine droplets
      for (let i = 0; i < 260; i++) {
        const a = R() * 6.2832, rr = Math.pow(R(), 0.7) * 225;
        const px = 256 + Math.cos(a) * rr, py = 256 + Math.sin(a) * rr * 0.92, r = 0.8 + R() * 4.2;
        x.fillStyle = 'rgba(' + (48 + R() * 26 | 0) + ',7,5,' + (0.18 + R() * 0.32) + ')';
        x.beginPath(); x.ellipse(px, py, r, r * (0.6 + R() * 0.8), R() * 3, 0, 6.2832); x.fill();
      }
      return c;
    },
    graffitiNoExit() {
      const w = 512, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(149);
      x.clearRect(0, 0, w, h);
      x.save(); x.translate(256, 120); x.rotate(-0.05);
      x.font = "400 132px 'Black Han Sans', Impact, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = 'rgba(210,40,30,.82)'; x.fillText('NO EXIT', 6, 6); x.fillText('NO EXIT', 0, 0);
      x.font = "700 44px 'Barlow Condensed', sans-serif"; x.fillStyle = 'rgba(230,200,60,.8)'; x.fillText('출구 없음 · SECTOR 07', 4, 92);
      x.restore();
      // drips
      for (let i = 0; i < 22; i++) { const px = 60 + R() * 400; x.fillStyle = 'rgba(200,36,28,.4)'; x.fillRect(px, 130 + R() * 40, 3, 10 + R() * 70); }
      return c;
    },
    graffitiOmega() {
      const w = 512, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(151);
      x.clearRect(0, 0, w, h);
      x.save(); x.translate(256, 118); x.rotate(0.03);
      x.font = "400 150px 'Black Han Sans', Impact, sans-serif"; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = 'rgba(220,150,30,.78)'; x.fillText('ΩMEGA', 0, 0);
      x.font = "700 40px 'Barlow Condensed', sans-serif"; x.fillStyle = 'rgba(220,70,50,.8)'; x.fillText('DO NOT OPEN / 격리 실패', 0, 98);
      x.restore();
      return c;
    },
    signAlert() {
      const w = 512, h = 128, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#160707'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ff3d33'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      hazardStripes(x, 0, 0, 70, h, 16, '#d9a514', '#141414'); hazardStripes(x, w - 70, 0, 70, h, 16, '#d9a514', '#141414');
      stencil(x, 'SECTOR 07', 256, 44, 48, '#ffb02e', "'Press Start 2P', monospace");
      stencil(x, '격리 복도 · QUARANTINE', 256, 96, 34, '#ff6a5c', "'Barlow Condensed', 'Black Han Sans', sans-serif");
      return c;
    },
    signEvac() {
      const w = 512, h = 128, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#04140c'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#2fe08a'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      stencil(x, 'EVAC ◀ 로비', 256, 64, 62, '#54ffa8', "'Black Han Sans', 'Barlow Condensed', sans-serif");
      return c;
    },
    signLab() {
      const w = 512, h = 128, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#05161c'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#4fe3ff'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      stencil(x, 'BIO-LAB B3', 256, 46, 52, '#7fe9ff', "'Press Start 2P', monospace");
      stencil(x, '생물 격리 구역 · BIOHAZARD', 256, 96, 32, '#9fe9ff', "'Barlow Condensed', 'Black Han Sans', sans-serif");
      return c;
    },
    signDanger() {
      const w = 512, h = 128, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#1c0505'; x.fillRect(0, 0, w, h);
      hazardStripes(x, 0, 0, w, 16, 18, '#d9a514', '#141414'); hazardStripes(x, 0, h - 16, w, 16, 18, '#d9a514', '#141414');
      x.strokeStyle = '#ff3d33'; x.lineWidth = 5; x.strokeRect(3, 18, w - 6, h - 36);
      stencil(x, '⚠ OMEGA 격리 실패', 256, 64, 46, '#ff5a4d', "'Black Han Sans', 'Barlow Condensed', sans-serif");
      return c;
    },
    signHelipad() {
      const w = 512, h = 128, c = C(w, h), x = c.getContext('2d');
      x.fillStyle = '#0a0f16'; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#ffb02e'; x.lineWidth = 6; x.strokeRect(4, 4, w - 8, h - 8);
      stencil(x, 'HELIPAD 04', 256, 46, 54, '#ffd27a', "'Press Start 2P', monospace");
      stencil(x, '옥상 탈출 지점 · ROOFTOP', 256, 96, 32, '#ffe0b0', "'Barlow Condensed', 'Black Han Sans', sans-serif");
      return c;
    },
    muzzleFlash() {
      const w = 256, h = 256, c = C(w, h), x = c.getContext('2d');
      x.clearRect(0, 0, w, h);
      x.globalCompositeOperation = 'lighter';
      // hot core
      let g = x.createRadialGradient(128, 128, 0, 128, 128, 78);
      g.addColorStop(0, 'rgba(255,250,225,1)'); g.addColorStop(0.25, 'rgba(255,214,130,.85)'); g.addColorStop(0.6, 'rgba(255,150,50,.28)'); g.addColorStop(1, 'rgba(255,120,30,0)');
      x.fillStyle = g; x.beginPath(); x.arc(128, 128, 78, 0, 6.2832); x.fill();
      // spikes
      function spike(ang, len, wid, col) {
        x.save(); x.translate(128, 128); x.rotate(ang);
        const gg = x.createLinearGradient(0, 0, len, 0);
        gg.addColorStop(0, col); gg.addColorStop(1, 'rgba(255,140,40,0)');
        x.fillStyle = gg; x.beginPath(); x.moveTo(0, -wid); x.lineTo(len, 0); x.lineTo(0, wid); x.closePath(); x.fill();
        x.restore();
      }
      spike(0, 122, 20, 'rgba(255,240,200,.95)'); spike(Math.PI, 106, 16, 'rgba(255,230,180,.9)');
      spike(Math.PI / 2, 92, 15, 'rgba(255,220,160,.85)'); spike(-Math.PI / 2, 100, 16, 'rgba(255,230,180,.9)');
      spike(0.7, 72, 11, 'rgba(255,200,120,.8)'); spike(-0.7, 72, 11, 'rgba(255,200,120,.8)');
      spike(2.4, 62, 10, 'rgba(255,190,110,.75)'); spike(-2.4, 62, 10, 'rgba(255,190,110,.75)');
      return c;
    },
    // weathered yellow-black quarantine stencil sign (concept reference: "QUARANTINE - LEVEL 4 / RESTRICTED ACCESS")
    signQuarantine() {
      const w = 640, h = 256, c = C(w, h), x = c.getContext('2d'), R = mulberry32(211);
      const g = x.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#d6b028'); g.addColorStop(0.5, '#c69d1c'); g.addColorStop(1, '#a37f12');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      // grime + scratches
      blotches(x, w, h, R, 22, 20, 130, 'rgba(40,32,12,$A)', 0.4);
      blotches(x, w, h, R, 8, 20, 90, 'rgba(120,60,26,$A)', 0.32);
      grain(x, w, h, R, 9000, 1, 0.14);
      x.strokeStyle = '#141210'; x.lineWidth = 16; x.strokeRect(12, 12, w - 24, h - 24);
      x.strokeStyle = '#1a1712'; x.lineWidth = 4; x.strokeRect(32, 32, w - 64, h - 64);
      // wear chipping the paint
      for (let i = 0; i < 120; i++) { x.fillStyle = 'rgba(70,62,44,' + (0.25 + R() * 0.5) + ')'; x.fillRect(R() * w, R() * h, 2 + R() * 14, 1 + R() * 4); }
      stencil(x, 'QUARANTINE - LEVEL 4', w / 2, 104, 62, '#16130d');
      stencil(x, 'RESTRICTED ACCESS', w / 2, 186, 40, '#1d1912');
      // faint rust streaks from top
      for (let i = 0; i < 10; i++) {
        const px = 40 + R() * (w - 80), len = 30 + R() * 120, ww = 3 + R() * 8;
        const gg = x.createLinearGradient(0, 0, 0, len);
        gg.addColorStop(0, 'rgba(96,48,18,.45)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = gg; x.fillRect(px, 12, ww, len);
      }
      return c;
    }
  };

  const repeatDefaults = {};

  T.TEX = {
    canvases: canv,
    build: function () {
      for (const k in build) canv[k] = build[k]();
    },
    tex: function (name, rx, ry) {
      const key = name + '|' + (rx || 1) + '|' + (ry || 1);
      if (cache[key]) return cache[key];
      const t = new THREE.CanvasTexture(canv[name]);
      t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx || 1, ry || 1);
      t.anisotropy = 4;
      t.encoding = THREE.sRGBEncoding;
      cache[key] = t;
      return t;
    }
  };
})();
