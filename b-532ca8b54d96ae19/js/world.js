/* =========================================================================
   BLACKOUT PBR v3.0 — real 3D world built from CC0 PBR materials, HDRI and
   glTF props:  Corridor -> 90° corner & Atrium -> Bio-Lab -> Rooftop Helipad
   Exposes window.BO3D.buildWorld(scene) -> W
   ========================================================================= */
(function () {
  'use strict';
  const T = (window.BO3D = window.BO3D || {});
  const V3 = THREE.Vector3;
  const UP = new V3(0, 1, 0);

  /* ------------------------------------------------------------ rail path (unchanged from v2) */
  const PTS = [
    [0, 8], [0, 0], [0, -14], [0, -28], [0, -40], [0, -44.5], [0, -46],
    [-0.381, -47.913], [-1.464, -49.536], [-3.087, -50.619], [-5, -51],
    [-14, -51], [-24, -51], [-40, -51], [-56, -51], [-72, -51], [-78, -51],
    [-75.321, -50.467], [-73.05, -48.95], [-71.533, -46.679], [-71, -44],
    [-71, -36], [-71, -28], [-71, -20], [-71, -12]
  ];
  function buildCurve() {
    const pts = PTS.map(p => new V3(p[0], 0, p[1]));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
    curve.arcLengthDivisions = 900;
    return curve;
  }

  T.buildWorld = function (scene) {
    const TEX = T.TEX, A = T.A;
    const curve = buildCurve();
    const L = curve.getLength();
    const NS = 1400, samp = [];
    for (let i = 0; i <= NS; i++) { const t = i / NS, p = curve.getPointAt(t); samp.push({ s: L * t, x: p.x, z: p.z }); }
    function clampS(s) { return s < 0 ? 0 : (s > L ? L : s); }
    function pointAt(s) { return curve.getPointAt(clampS(s) / L); }
    function frameAt(s) {
      const t = clampS(s) / L, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
      tan.y = 0; tan.normalize();
      return { pos: p, fwd: tan, right: new V3().crossVectors(tan, UP).normalize() };
    }
    function headingAt(s) { const tan = curve.getTangentAt(clampS(s) / L); return Math.atan2(tan.x, -tan.z); }
    function curvAt(s) {
      let d = headingAt(s + 0.8) - headingAt(s - 0.8);
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      return d / 1.6;
    }
    function sAt(x, z) {
      let best = 0, bd = 1e18;
      for (let i = 0; i < samp.length; i++) { const dx = samp[i].x - x, dz = samp[i].z - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; best = samp[i].s; } }
      return best;
    }

    /* ------------------------------------------------------------ helpers */
    const flickers = [], spinners = [], pulses = [], beacons = [];
    function bmat(o) { return new THREE.MeshBasicMaterial(o); }
    function glowTex() { return TEX.tex('glow', 1, 1); }
    function glowSprite(color, size, x, y, z, opacity) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: color, transparent: true, opacity: opacity == null ? 0.9 : opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sp.scale.set(size, size, 1); sp.position.set(x, y, z); scene.add(sp); return sp;
    }
    function flickerMat(r, g, b, mode, speed, phase) {
      const m = bmat({ color: new THREE.Color(r, g, b) });
      flickers.push({ mat: m, base: [r, g, b], mode: mode || 'steady', speed: speed || 1, phase: phase || 0 });
      return m;
    }

    /* PBR mesh builders (UV repeat is baked into geometry so all meshes share textures) */
    function P(kind, o, ru, rv) { return A.mat(kind, o); }
    function boxP(w, h, d, kind, o, x, y, z, ry, ru, rv) {
      const g = new THREE.BoxGeometry(w, h, d);
      A.uv(g, ru || 1, rv || 1); A.uv2(g);
      const m = new THREE.Mesh(g, A.mat(kind, o));
      m.position.set(x, y, z); if (ry) m.rotation.y = ry;
      m.receiveShadow = true;
      scene.add(m); return m;
    }
    function planeP(w, h, kind, o, x, y, z, rx, ry, rz, ru, rv) {
      const g = new THREE.PlaneGeometry(w, h);
      A.uv(g, ru || 1, rv || 1); A.uv2(g);
      const m = new THREE.Mesh(g, A.mat(kind, o));
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      m.receiveShadow = true;
      scene.add(m); return m;
    }
    function cylP(rt, rb, h, kind, o, x, y, z, rx, ry, rz, seg, ru, rv) {
      const g = new THREE.CylinderGeometry(rt, rb, h, seg || 10);
      A.uv(g, ru || 1, rv || 1); A.uv2(g);
      const m = new THREE.Mesh(g, A.mat(kind, o));
      m.position.set(x, y, z);
      if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; if (rz) m.rotation.z = rz;
      scene.add(m); return m;
    }
    function box(w, h, d, m, x, y, z, ry, rx, rz, parent) {
      const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      me.position.set(x, y, z);
      if (ry) me.rotation.y = ry; if (rx) me.rotation.x = rx; if (rz) me.rotation.z = rz;
      (parent || scene).add(me); return me;
    }
    function plane(w, h, m, x, y, z, rx, ry, rz, parent) {
      const me = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || scene).add(me); return me;
    }
    function cyl(rt, rb, h, m, x, y, z, rx, ry, rz, seg, parent) {
      const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 10), m);
      me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || scene).add(me); return me;
    }
    function stdMat(o) { return new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.8, metalness: 0.0, envMapIntensity: 0.4 }, o)); }
    function signMat(name, ei, tint) {
      const map = TEX.tex(name, 1, 1);
      return new THREE.MeshStandardMaterial({ map: map, emissiveMap: map, emissive: new THREE.Color(tint || 0xffffff), emissiveIntensity: ei == null ? 0.35 : ei, color: new THREE.Color(0xbfc4ca), roughness: 0.62, metalness: 0.05, envMapIntensity: 0.35, side: THREE.DoubleSide });
    }
    // add a Poly Haven glTF prop
    function prop(name, x, y, z, o) {
      o = o || {};
      const g = A.inst(name, o);
      if (!g) return null;
      g.position.set(x, y, z);
      if (o.scaleX) g.scale.x = o.scaleX;
      if (o.rotX) g.rotation.x = o.rotX;
      if (o.rotZ) g.rotation.z = o.rotZ;
      scene.add(g); return g;
    }

    /* model-driven ceiling fluorescent fixture (real Poly Haven model + emissive tube) */
    function fluorescent(z, i, mode, opts) {
      opts = opts || {};
      const x = opts.x == null ? 0.0 : opts.x, y = opts.y == null ? 3.25 : opts.y, len = opts.len || 1.9;
      const g = new THREE.Group(); g.position.set(x, y, z); if (opts.rotY) g.rotation.y = opts.rotY; scene.add(g);
      // fixture housing (model) — single tube fixture from the Poly Haven set, runs along local Z
      const m = A.instPart('mounted_fluorescent_lights', 'mounted_fluorescent_lights_d', { scale: opts.scale || 2.0, rotY: Math.PI / 2 });
      if (m) { m.position.y = -0.02; g.add(m); }
      // diffuser housing strip
      box(len + 0.16, 0.075, 0.34, stdMat({ color: 0x24282e, roughness: 0.5, metalness: 0.7, envMapIntensity: 0.6 }), 0, -0.055, 0, Math.PI / 2, 0, 0, g);
      // emissive tube (HDR colour -> ACES + bloom halo)
      const tubeMat = flickerMat(3.0, 3.5, 4.3, mode, 1 + i * 0.13, i * 1.7);
      const tube = box(len, 0.04, 0.13, tubeMat, 0, -0.108, 0, Math.PI / 2, 0, 0, g);
      tube.userData.noProbe = true;
      // soft halo
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xcfe2ff, transparent: true, opacity: mode === 'steady' ? 0.30 : 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      halo.scale.set(3.2, 3.2, 1); halo.position.set(0, -0.22, 0); g.add(halo);
      flickers.push({ mat: halo.material, base: [0.81, 1.0, 1.0], mode: mode, speed: 1 + i * 0.13, phase: i * 1.7, halo: true, op: mode === 'steady' ? 0.30 : 0.22 });
      return g;
    }

    /* emergency red beacon (glTF caged sconce + emissive dome + real red light) */
    function beacon(x, y, z, ry, opts) {
      opts = opts || {};
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; scene.add(g);
      const sc = A.instPart('industrial_caged_sconce', 'industrial_caged_sconce_c', { scale: 1.15 });
      if (sc) { sc.rotation.x = 0; g.add(sc); }
      // glowing red dome
      const domeMat = bmat({ color: new THREE.Color(3.0, 0.24, 0.12) });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10), domeMat);
      dome.position.set(0, 0.02, 0.18); g.add(dome);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xff2a14, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      halo.scale.set(2.2, 2.2, 1); halo.position.set(0, 0.02, 0.2); g.add(halo);
      const light = opts.lit ? new THREE.PointLight(0xff2c14, opts.intensity == null ? 1.5 : opts.intensity, opts.dist || 12, 2.0) : null;
      if (light) { light.position.set(0, 0.05, 0.55); g.add(light); }
      beacons.push({ domeMat: domeMat, halo: halo, light: light, phase: rnd(0, 6.28), base: opts.intensity == null ? 1.5 : opts.intensity, mode: opts.mode || 'pulse' });
      return g;
    }
    function rnd(a, b) { return a + Math.random() * (b - a); }

    /* ====================================================== ZONE 1: CORRIDOR */
    // x -2.5..2.5, z 8..-44, h 3.25  (layout composed to mirror the concept preview:
    // right rusty door beside camera -> glowing pillar + red beacon + QUARANTINE sign ~7m ahead)
    {
      // ---- floor: Poly Haven hangar_concrete_floor + puddle roughness contrast
      planeP(5.2, 52.4, 'floor', { env: 0.30, roughness: 1.0, metalness: 0.02, normalScale: 0.9, tint: 0x62676c }, 0, 0, -18, -Math.PI / 2, 0, 0, 2.6, 26.2);
      // hazard stripe floor lines
      plane(0.24, 52.4, new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 1, 30), roughness: 0.7, metalness: 0.05, envMapIntensity: 0.3, color: 0x8f8f8f }), 2.30, 0.011, -18, -Math.PI / 2);
      plane(0.24, 52.4, new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 1, 30), roughness: 0.7, metalness: 0.05, envMapIntensity: 0.3, color: 0x8f8f8f }), -2.30, 0.011, -18, -Math.PI / 2);

      // ---- ceiling: concrete + cross beams
      planeP(5.2, 52.4, 'ceiling', { tint: 0x232831, env: 0.04, roughness: 1.0, normalScale: 1.1 }, 0, 3.25, -18, Math.PI / 2, 0, 0, 2.6, 26.2);
      for (let z = 4; z > -45; z -= 8) boxP(5.0, 0.3, 0.4, 'ceiling', { tint: 0x1b1f26, env: 0.03 }, 0, 3.09, z, 0, 2.2, 2.2);

      // ---- walls: Poly Haven concrete_slab_wall_02 (grey precast panels)
      const WOPT = { tint: 0x4b5058, env: 0.07, roughness: 1.0, normalScale: 1.25 };
      boxP(0.3, 3.25, 52.4, 'wall', WOPT, -2.65, 1.625, -18, 0, 20, 1.0);
      boxP(0.3, 3.25, 52.4, 'wall', WOPT, 2.65, 1.625, -18, 0, 20, 1.0);
      // skirting / base trim
      boxP(0.1, 0.3, 52.4, 'rust', { tint: 0x1d2024, metalness: 0.55, env: 0.3, roughness: 0.9 }, -2.46, 0.15, -18, 0, 20, 0.4);
      boxP(0.1, 0.3, 52.4, 'rust', { tint: 0x1d2024, metalness: 0.55, env: 0.3, roughness: 0.9 }, 2.46, 0.15, -18, 0, 20, 0.4);
      // ceiling trim strips
      boxP(0.14, 0.16, 52.4, 'rust', { tint: 0x22262b, metalness: 0.6, env: 0.4 }, -2.43, 3.14, -18, 0, 20, 0.3);
      boxP(0.14, 0.16, 52.4, 'rust', { tint: 0x22262b, metalness: 0.6, env: 0.4 }, 2.43, 3.14, -18, 0, 20, 0.3);

      // ---- pipes on walls & ceiling
      const PM = { tint: 0x4e535a, metalness: 0.72, env: 0.85, roughness: 1.0 };
      const PM2 = { tint: 0x54402f, metalness: 0.55, env: 0.65, roughness: 1.0 };
      const PMD = { tint: 0x282c31, metalness: 0.6, env: 0.5 };
      // thick main pipes
      cylP(0.105, 0.105, 52.4, 'rust', PM, 2.30, 2.70, -18, Math.PI / 2, 0, 0, 14, 2, 38);
      cylP(0.10, 0.10, 52.4, 'rust', PM2, -2.30, 2.74, -18, Math.PI / 2, 0, 0, 14, 2, 38);
      // secondary pipes
      cylP(0.055, 0.055, 52.4, 'rust', PM, 2.36, 2.46, -18, Math.PI / 2, 0, 0, 10, 2, 52);
      cylP(0.062, 0.062, 52.4, 'rust', PM2, -2.35, 2.50, -18, Math.PI / 2, 0, 0, 10, 2, 52);
      // small conduits
      cylP(0.028, 0.028, 52.4, 'rust', PMD, 2.41, 2.24, -18, Math.PI / 2, 0, 0, 8, 1, 66);
      cylP(0.03, 0.03, 52.4, 'rust', PMD, -2.41, 2.28, -18, Math.PI / 2, 0, 0, 8, 1, 66);
      // ceiling pipes
      cylP(0.055, 0.055, 52.4, 'rust', PMD, -1.15, 3.02, -18, Math.PI / 2, 0, 0, 10, 2, 40);
      cylP(0.045, 0.045, 52.4, 'rust', PM, 0.85, 3.02, -18, Math.PI / 2, 0, 0, 10, 2, 40);
      // brackets + flanges
      const brMat = stdMat({ color: 0x0d0f12, roughness: 0.6, metalness: 0.7, envMapIntensity: 0.45 });
      for (let z = 5; z > -45; z -= 6.5) {
        box(0.20, 0.10, 0.12, brMat, 2.38, 2.70, z); box(0.05, 0.34, 0.12, brMat, 2.46, 2.62, z);
        box(0.20, 0.10, 0.12, brMat, -2.38, 2.74, z - 2); box(0.05, 0.34, 0.12, brMat, -2.46, 2.66, z - 2);
      }
      for (let z = 1; z > -45; z -= 9.5) {
        cylP(0.145, 0.145, 0.085, 'rust', PMD, 2.30, 2.70, z, Math.PI / 2, 0, 0, 14, 1, 1);
        cylP(0.14, 0.14, 0.085, 'rust', PMD, -2.30, 2.74, z - 4.2, Math.PI / 2, 0, 0, 14, 1, 1);
      }
      // vertical pipe drops with elbows (right near the entrance door, left further down)
      [[1.0, 1], [-22.5, -1]].forEach(function (d, i) {
        const z = d[0], sd = d[1];
        const sx = sd * 2.30;
        cylP(0.085, 0.085, 2.1, 'rust', sd > 0 ? PM : PM2, sx, 1.10, z, 0, 0, 0, 12, 1, 10);
        const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), A.mat('rust', sd > 0 ? PM : PM2));
        elbow.position.set(sx, 2.16, z); scene.add(elbow);
        cylP(0.10, 0.10, 0.06, 'rust', PMD, sx, 1.45, z, 0, 0, 0, 12, 1, 1);
        const vw = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 18), stdMat({ color: 0x3a130d, roughness: 0.55, metalness: 0.5, envMapIntensity: 0.7 }));
        vw.position.set(sx - sd * 0.15, 1.28, z); vw.rotation.y = Math.PI / 2; scene.add(vw);
      });

      // ---- fluorescent ceiling fixtures (Poly Haven model + emissive tubes, some flicker)
      const FZ = [4.0, -3.5, -11.0, -18.5, -26.0, -33.5, -40.5];
      FZ.forEach(function (z, i) {
        const mode = (i === 2 || i === 5) ? 'flicker' : (i === 4 ? 'buzz' : 'steady');
        fluorescent(z, i, mode, { x: -0.4, len: 2.0 });
      });

      // ---- doors (left & right)
      function makeDoor(side, z, w, h, o) {
        o = o || {};
        const xw = side * 2.5;
        const frameM = stdMat({ color: 0x131619, roughness: 0.55, metalness: 0.7, envMapIntensity: 0.55 });
        box(0.16, 0.14, w + 0.3, frameM, xw - side * 0.07, h + 0.07, z);
        box(0.16, h, 0.14, frameM, xw - side * 0.07, h / 2, z - w / 2 - 0.07);
        box(0.16, h, 0.14, frameM, xw - side * 0.07, h / 2, z + w / 2 + 0.07);
        // slab — Poly Haven rusty_metal_04 PBR
        const slab = boxP(0.07, h, w, 'door', { tint: o.tint != null ? o.tint : 0x3e444a, env: 0.35, roughness: 1.0, normalScale: 1.2 }, xw - side * 0.045, h / 2, z, 0, 1.25, 2.35);
        // window with wire glass
        const glassM = new THREE.MeshStandardMaterial({ color: 0x060d12, roughness: 0.16, metalness: 0.55, envMapIntensity: 1.4 });
        box(0.085, 0.52, 0.46, glassM, xw - side * 0.05, 1.60, z);
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.52), new THREE.MeshStandardMaterial({ map: TEX.tex('glassGrid', 1, 1.2), transparent: true, opacity: 0.62, roughness: 0.5, metalness: 0.4, depthWrite: false, color: 0x9aa7ad }));
        mesh.position.set(xw - side * 0.097, 1.60, z); mesh.rotation.y = -side * Math.PI / 2; scene.add(mesh);
        // handle + plate
        const steel = stdMat({ color: 0x4b5259, roughness: 0.35, metalness: 0.9, envMapIntensity: 1.2 });
        box(0.05, 0.24, 0.09, steel, xw - side * 0.105, 1.02, z + w * 0.34);
        box(0.06, 0.035, 0.17, steel, xw - side * 0.14, 1.06, z + w * 0.30);
        // hazard threshold strip on floor
        if (!o.noStripe) plane(0.42, w + 0.34, new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 1.6, 0.5), roughness: 0.7, metalness: 0.05, envMapIntensity: 0.28, color: 0x9a9a9a }), xw - side * 0.42, 0.012, z, -Math.PI / 2, 0, Math.PI / 2);
        return slab;
      }
      // right wall: big rusty door beside the camera start (concept layout) then every ~11m
      makeDoor(1, 2.2, 1.18, 2.22, { tint: 0x40464d });
      makeDoor(1, -8.8, 1.05, 2.12, { tint: 0x3c4248 });
      makeDoor(1, -21.5, 1.05, 2.12, { tint: 0x3a4046 });
      makeDoor(1, -33.0, 1.05, 2.12, { tint: 0x3c4248 });
      makeDoor(1, -41.0, 1.05, 2.12, { tint: 0x3a4046 });
      // left wall
      makeDoor(-1, -2.8, 1.05, 2.12, { tint: 0x3e444a });
      makeDoor(-1, -10.8, 1.05, 2.12, { tint: 0x3c4248 });
      makeDoor(-1, -18.6, 1.05, 2.12, { tint: 0x3a4046 });
      makeDoor(-1, -27.2, 1.05, 2.12, { tint: 0x3c4248 });
      makeDoor(-1, -36.2, 1.05, 2.12, { tint: 0x3a4046 });

      // protruding concrete pillar holding the hero beacon + QUARANTINE sign on its camera-facing side
      boxP(0.66, 3.25, 0.55, 'wall', { tint: 0x60646b, env: 0.07, normalScale: 1.3 }, 2.20, 1.625, -3.35, 0, 0.35, 1.3);

      // ---- signs
      plane(0.60, 0.40, signMat('signQuarantine', 0.34), 2.20, 1.70, -3.065, 0, 0);
      plane(1.30, 0.54, signMat('signQuarantine', 0.26), 2.455, 1.66, -6.2, 0, -Math.PI / 2);
      plane(1.30, 0.54, signMat('signQuarantine', 0.26), 2.47, 1.70, -19.4, 0, -Math.PI / 2);
      plane(1.30, 0.54, signMat('signQuarantine', 0.24), -2.455, 1.74, -30.6, 0, Math.PI / 2);
      plane(2.2, 0.56, signMat('signAlert', 0.45), -2.455, 2.12, -13.6, 0, Math.PI / 2);
      plane(2.2, 0.56, signMat('signAlert', 0.45), 2.455, 2.10, -35.0, 0, -Math.PI / 2);
      plane(2.0, 0.5, signMat('signEvac', 0.5), 2.455, 2.10, -15.4, 0, -Math.PI / 2);

      // ---- emergency red beacons (hero beacon = real red PointLight on the pillar)
      beacon(2.20, 2.22, -3.07, 0, { intensity: 2.0, dist: 12, lit: true });
      beacon(-2.44, 2.05, -32.8, Math.PI / 2, { intensity: 0, lit: false });

      // ---- blood decals
      const bloodM = new THREE.MeshStandardMaterial({ map: TEX.tex('blood', 1, 1), transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.18, color: 0xb8b0ac });
      plane(1.9, 1.9, bloodM, 1.05, 0.021, -15.5, -Math.PI / 2, 0, 0.7);
      plane(1.5, 1.5, bloodM, -0.95, 0.021, -34.2, -Math.PI / 2, 0, 2.4);
      plane(1.3, 1.3, bloodM, -0.3, 0.021, -8.2, -Math.PI / 2, 0, 1.1);
      plane(1.25, 1.25, bloodM, -2.44, 1.05, -10.0, 0, Math.PI / 2, 0.9);
      plane(1.1, 1.1, bloodM, 2.44, 0.95, -24.6, 0, -Math.PI / 2, -0.5);

      // ---- real glTF props
      // gurney (old_bed_frame + mattress + sheet) at the left mid-corridor, like the preview
      prop('old_bed_frame', -1.70, 0, -6.4, { scale: 1.0, rotY: 0.05 });
      box(0.80, 0.10, 1.78, stdMat({ color: 0x4f544c, roughness: 0.94, envMapIntensity: 0.18 }), -1.70, 0.55, -6.4, 0.05);
      const sheet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 8), stdMat({ color: 0x5c6158, roughness: 0.96, envMapIntensity: 0.15 }));
      sheet.scale.set(1.0, 0.32, 1.4); sheet.position.set(-1.70, 0.63, -6.85); sheet.rotation.y = 0.2; scene.add(sheet);
      const pillow = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), stdMat({ color: 0x686c62, roughness: 0.96, envMapIntensity: 0.15 }));
      pillow.scale.set(1.1, 0.42, 0.8); pillow.position.set(-1.70, 0.65, -5.75); scene.add(pillow);
      plane(0.55, 0.7, bloodM, -1.68, 0.615, -6.7, -Math.PI / 2, 0, 0.4);
      // wheelchair near the far end
      prop('wheelchair_01', 1.70, 0, -30.6, { scale: 1.0, rotY: -1.15 });
      // crutches leaning on the left wall near the start
      prop('vintage_crutches_01', -2.24, 0, -1.4, { scale: 1.0, rotY: 0.25, rotZ: -0.2 });
      // crates / boxes / barrels / clutter
      prop('old_military_crate', 1.92, 0.04, -15.6, { scale: 1.0, rotY: -0.32 });
      prop('old_military_crate', -1.92, 0.04, -29.4, { scale: 1.0, rotY: 0.42 });
      prop('cardboard_box_01', 1.98, 0.20, -25.8, { scale: 1.0, rotY: 0.5 });
      prop('cardboard_box_01', 1.62, 0.18, -26.5, { scale: 0.86, rotY: -0.2 });
      prop('cardboard_box_01', -2.02, 0.19, -20.8, { scale: 1.0, rotY: 1.1 });
      prop('Barrel_01', -1.95, 0, -22.0, { scale: 1.0 });
      prop('Barrel_01', 1.95, 0, -37.8, { scale: 1.0, rotY: 1.2 });
      prop('Barrel_01', 1.95, 0, -12.6, { scale: 1.0, rotY: 2.2 });
      prop('metal_tool_chest', 1.95, 0.19, -19.2, { scale: 1.0, rotY: 0.35 });
      prop('WetFloorSign_01', 1.55, 0, -10.4, { scale: 1.0, rotY: -0.5 });
      // wall mounted: utility box, fire extinguisher, fire alarm, cctv
      prop('utility_box_01', -2.22, 0, -7.6, { scale: 1.0, rotY: Math.PI / 2 });
      prop('utility_box_01', 2.22, 0, -42.0, { scale: 1.0, rotY: -Math.PI / 2 });
      prop('korean_fire_extinguisher_01', 2.34, 0.72, -7.2, { scale: 1.0, rotY: -Math.PI / 2 });
      prop('fire_alarm', -2.455, 1.5, -11.4, { scale: 1.2, rotY: Math.PI / 2 });
      prop('fire_alarm', 2.455, 1.5, -20.6, { scale: 1.2, rotY: -Math.PI / 2 });
      prop('security_camera_01', 2.1, 2.86, -1.2, { scale: 1.25, rotY: 2.5 });
      prop('security_camera_01', -2.1, 2.86, -27.6, { scale: 1.25, rotY: -0.6 });
    }

    /* ================================================== ZONE 2: TURN & ATRIUM */
    {
      planeP(36.4, 20.4, 'floor', { tint: 0x63686e, env: 0.30, roughness: 1.0, normalScale: 0.9 }, -12, 0.004, -54, -Math.PI / 2, 0, 0, 18, 10);
      planeP(36.4, 20.4, 'ceiling', { tint: 0x383c42, env: 0.05 }, -12, 4.3, -54, Math.PI / 2, 0, 0, 18, 10);
      const WL = { tint: 0x62676e, env: 0.08, normalScale: 1.2 };
      boxP(27.6, 4.3, 0.32, 'wallAlt', WL, -16.3, 2.15, -43.84, 0, 12, 1.2);
      boxP(3.6, 4.3, 0.32, 'wallAlt', WL, 4.3, 2.15, -43.84, 0, 1.6, 1.2);
      boxP(36.6, 4.3, 0.32, 'wallAlt', { tint: 0x585d64, env: 0.08, normalScale: 1.2 }, -12, 2.15, -64.16, 0, 16, 1.2);
      boxP(0.32, 4.3, 20.4, 'wallAlt', WL, 6.16, 2.15, -54, 0, 9, 1.2);
      boxP(0.32, 4.3, 7.2, 'wallAlt', { tint: 0x5c6168, env: 0.08 }, -30.16, 2.15, -60.5, 0, 3.2, 1.2);
      boxP(0.32, 4.3, 1.2, 'wallAlt', { tint: 0x5c6168, env: 0.08 }, -30.16, 2.15, -44.5, 0, 0.6, 1.2);
      // portal bulkhead (lab entrance)
      boxP(0.5, 1.1, 12.6, 'rust', { tint: 0x6d757e, metalness: 0.6, env: 0.7 }, -30.2, 4.0, -51, 0, 6, 0.5);
      boxP(0.7, 3.5, 0.55, 'rust', { tint: 0x5a6570, metalness: 0.65, env: 0.7 }, -30.2, 1.75, -44.9, 0, 0.8, 3);
      boxP(0.7, 3.5, 0.55, 'rust', { tint: 0x5a6570, metalness: 0.65, env: 0.7 }, -30.2, 1.75, -57.1, 0, 0.8, 3);

      // pillars — PBR concrete
      const PZ = [[-9, -45.9], [-17, -45.9], [-25, -45.9], [2, -56.2], [-9, -56.2], [-17, -56.2], [-25, -56.2]];
      PZ.forEach(function (p) {
        boxP(0.72, 4.3, 0.72, 'wall', { tint: 0x5e636a, env: 0.08, normalScale: 1.2 }, p[0], 2.15, p[1], 0, 0.9, 1.3);
        box(0.9, 0.26, 0.9, stdMat({ color: 0x2a2f36, roughness: 0.6, metalness: 0.5 }), p[0], 0.13, p[1]);
        box(0.9, 0.22, 0.9, stdMat({ color: 0x2a2f36, roughness: 0.6, metalness: 0.5 }), p[0], 4.19, p[1]);
      });
      // ceiling fluorescent panels (long tubes)
      let pi = 0;
      [[-11, -51.5], [-19, -51.5], [-27, -51.5], [-6, -57.5], [-15, -57.5], [-24, -57.5], [-12, -46.4], [-22, -46.4], [0, -56.5], [-3, -46.4]].forEach(function (p) {
        const i = pi++;
        fluorescent(p[1], i + 10, (i === 1 || i === 5) ? 'flicker' : 'steady', { x: p[0], y: 4.3, len: 1.6, rotY: i % 2 ? Math.PI / 2 : 0, scale: 1.7 });
      });

      // hanging evac sign
      plane(2.4, 0.6, signMat('signEvac', 0.7), -14.5, 3.55, -51.4, 0, Math.PI / 2);
      box(0.05, 0.7, 0.05, stdMat({ color: 0x23272d, roughness: 0.5, metalness: 0.7 }), -14.5, 4.0, -51.1);
      box(0.05, 0.7, 0.05, stdMat({ color: 0x23272d, roughness: 0.5, metalness: 0.7 }), -14.5, 4.0, -51.7);

      // reception desk + monitors + benches
      boxP(3.8, 0.96, 0.62, 'rust', { tint: 0x8b939c, metalness: 0.5, env: 0.7 }, -20, 0.48, -59.4, 0, 2.4, 0.8);
      box(4.0, 0.09, 0.86, stdMat({ color: 0x1c2026, roughness: 0.3, metalness: 0.4, envMapIntensity: 1.0 }), -20, 1.0, -59.4);
      const scr = bmat({ color: 0x0f5560 });
      pulses.push({ mat: scr, base: [0.06, 0.33, 0.38], speed: 2.2, phase: 1.1, kind: 'color' });
      box(0.62, 0.4, 0.04, scr, -20.9, 1.26, -59.2, 0.25);
      box(0.62, 0.4, 0.04, bmat({ color: 0x14161a }), -19.4, 1.26, -59.3, -0.35, 0, 0.06);
      box(2.4, 0.14, 0.62, stdMat({ color: 0x4d5a66, roughness: 0.7, metalness: 0.3 }), -13, 0.44, -59.8);
      box(0.2, 0.42, 0.5, stdMat({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 }), -14, 0.21, -59.8);
      box(0.2, 0.42, 0.5, stdMat({ color: 0x2a3038, roughness: 0.6, metalness: 0.4 }), -12, 0.21, -59.8);

      // graffiti NO EXIT + shutter — rusty metal PBR
      const gNo = bmat({ map: TEX.tex('graffitiNoExit', 1, 1), transparent: true, opacity: 0.95, depthWrite: false });
      plane(4.4, 2.2, gNo, -11.5, 2.5, -63.97, 0, 0);
      boxP(4.6, 3.1, 0.16, 'door', { tint: 0x40474e, env: 0.3, normalScale: 1.3 }, -24, 1.55, -63.96, 0, 5, 3.2);
      box(5.0, 0.3, 0.3, new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 4, 0.4), roughness: 0.7 }), -24, 3.25, -63.9);

      // east wall glass storefront
      plane(7, 2.9, new THREE.MeshStandardMaterial({ map: TEX.tex('glassGrid', 3.5, 1.5), transparent: true, opacity: 0.45, color: 0x9fd8e8, roughness: 0.1, metalness: 0.5, envMapIntensity: 1.2, depthWrite: false }), 5.98, 1.55, -54, 0, -Math.PI / 2);
      box(0.12, 3.1, 0.24, stdMat({ color: 0x30363e, roughness: 0.5, metalness: 0.6 }), 5.95, 1.55, -57.5);
      box(0.12, 3.1, 0.24, stdMat({ color: 0x30363e, roughness: 0.5, metalness: 0.6 }), 5.95, 1.55, -50.5);
      box(0.12, 0.24, 7.4, stdMat({ color: 0x30363e, roughness: 0.5, metalness: 0.6 }), 5.95, 3.1, -54);

      // red beacons (fake — emissive + halo)
      beacon(-6, 4.0, -47.6, Math.PI * 0.15, { intensity: 0, lit: false });
      beacon(-26, 4.0, -55.2, -Math.PI * 0.6, { intensity: 0, lit: false });

      // blood + debris + props
      const bloodM = new THREE.MeshStandardMaterial({ map: TEX.tex('blood', 1, 1), transparent: true, opacity: 0.58, depthWrite: false, roughness: 0.62, envMapIntensity: 0.18, color: 0xb8b0ac });
      plane(2.2, 2.2, bloodM, -6.5, 0.02, -53.6, -Math.PI / 2, 0, 1.1);
      plane(1.6, 1.6, bloodM, -21, 0.02, -49.4, -Math.PI / 2, 0, 0.3);
      plane(1.8, 1.8, bloodM, -28.2, 0.02, -52.4, -Math.PI / 2, 0, 2.2);
      prop('concrete_road_barrier', -8.4, 0, -49.2, { scale: 1.0, rotY: 0.25 });
      prop('concrete_road_barrier', -17.6, 0, -58.6, { scale: 1.0, rotY: -0.4 });
      prop('old_military_crate', -4.6, 0.04, -57.6, { scale: 1.1, rotY: 0.5 });
      prop('Barrel_01', -7.6, 0, -57.2, { scale: 1.0 });
      prop('Barrel_01', -7.0, 0, -57.9, { scale: 1.0, rotY: 0.8 });
      prop('wheelchair_01', -27.4, 0, -47.6, { scale: 1.0, rotY: 0.9 });
      prop('cardboard_box_01', -22.6, 0.2, -63.2, { scale: 1.0, rotY: 0.2 });
      prop('metal_tool_chest', -27.6, 0.19, -61.8, { scale: 1.0, rotY: 1.0 });
      prop('WetFloorSign_01', -10.8, 0, -54.3, { scale: 1.1, rotY: 0.3 });
    }

    /* ======================================================= ZONE 3: BIO-LAB */
    {
      planeP(48.4, 12.4, 'floor', { tint: 0x636b6d, env: 0.30, roughness: 1.0, normalScale: 0.9 }, -54, 0.006, -51, -Math.PI / 2, 0, 0, 24, 6);
      const HM = new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 1, 24), roughness: 0.7, color: 0xbdbdbd });
      plane(48, 0.24, HM, -54, 0.014, -55.65, -Math.PI / 2);
      plane(48, 0.24, HM, -54, 0.014, -46.35, -Math.PI / 2);
      planeP(48.4, 12.4, 'ceiling', { tint: 0x383d43, env: 0.05 }, -54, 3.6, -51, Math.PI / 2, 0, 0, 24, 6);
      const WL = { tint: 0x646c70, env: 0.08, normalScale: 1.2 };
      boxP(48.4, 3.6, 0.3, 'wallAlt', WL, -54, 1.8, -44.85, 0, 20, 1.2);
      boxP(48.4, 3.6, 0.3, 'wallAlt', WL, -54, 1.8, -57.15, 0, 20, 1.2);

      // pilasters
      [-35, -45, -55, -65, -75].forEach(function (x) {
        boxP(0.55, 3.6, 0.4, 'rust', { tint: 0x6c7783, metalness: 0.55, env: 0.7 }, x, 1.8, -45.1, 0, 0.7, 3);
        boxP(0.55, 3.6, 0.4, 'rust', { tint: 0x6c7783, metalness: 0.55, env: 0.7 }, x, 1.8, -56.9, 0, 0.7, 3);
      });
      // ceiling light strips
      [-33, -41, -49, -57, -65, -73].forEach(function (x, i) {
        const mode = (i === 1 || i === 4) ? 'flicker' : 'steady';
        fluorescent(-51, i + 20, mode, { x: x, y: 3.6, len: 1.7, rotY: Math.PI / 2, scale: 1.6 });
      });
      // cable trays (rusty grating)
      boxP(47.6, 0.1, 0.55, 'rust', { tint: 0x8a97a4, metalness: 0.65, env: 0.8 }, -54, 3.34, -47.4, 0, 26, 0.4);
      boxP(47.6, 0.1, 0.55, 'rust', { tint: 0x8a97a4, metalness: 0.65, env: 0.8 }, -54, 3.34, -54.6, 0, 26, 0.4);

      // glass partitions
      const GM = new THREE.MeshStandardMaterial({ map: TEX.tex('glassGrid', 5, 1.2), transparent: true, opacity: 0.5, color: 0xaee6f2, roughness: 0.08, metalness: 0.55, envMapIntensity: 1.3, depthWrite: false, side: THREE.DoubleSide });
      plane(11, 2.7, GM, -59, 1.42, -53.7, 0, 0);
      box(0.18, 2.8, 0.18, stdMat({ color: 0x5c6874, roughness: 0.5, metalness: 0.7 }), -64.6, 1.4, -53.7);
      box(0.18, 2.8, 0.18, stdMat({ color: 0x5c6874, roughness: 0.5, metalness: 0.7 }), -53.4, 1.4, -53.7);
      plane(9, 2.7, GM, -67, 1.42, -48.3, 0, 0);
      box(0.18, 2.8, 0.18, stdMat({ color: 0x5c6874, roughness: 0.5, metalness: 0.7 }), -71.6, 1.4, -48.3);
      box(0.18, 2.8, 0.18, stdMat({ color: 0x5c6874, roughness: 0.5, metalness: 0.7 }), -62.4, 1.4, -48.3);

      // culture tanks
      const TANKS = [[-38, -54.9, 1], [-47, -55.2, 0], [-58, -54.9, 1], [-69, -55.1, 0], [-42, -47.1, 0], [-66, -47.0, 1]];
      const glassM = new THREE.MeshStandardMaterial({ color: 0x9fe0d8, transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0.3, envMapIntensity: 1.5, depthWrite: false });
      const capM = stdMat({ color: 0x7c8892, roughness: 0.45, metalness: 0.75, envMapIntensity: 0.9 });
      TANKS.forEach(function (tk, i) {
        const x = tk[0], z = tk[1], cy = tk[2] ? 0x3fe8c0 : 0x2ad0ff;
        box(1.35, 0.34, 1.35, capM, x, 0.17, z);
        cyl(0.62, 0.62, 0.16, capM, x, 2.5, z);
        cyl(0.7, 0.7, 2.1, glassM, x, 1.35, z, 0, 0, 0, 14);
        const lm = bmat({ map: TEX.tex('tankLiquid', 1, 1), color: new THREE.Color(cy) });
        const liquid = cyl(0.46, 0.46, 1.95, lm, x, 1.35, z, 0, 0, 0, 12);
        pulses.push({ mat: lm, base: [1, 1, 1], speed: 0.9 + i * 0.17, phase: i * 1.1, kind: 'pulse', mesh: liquid });
        const gl = glowSprite(cy, 2.4, x, 1.5, z, 0.32);
        pulses.push({ mat: gl.material, base: [0.25, 0.9, 0.8], speed: 0.9 + i * 0.17, phase: i * 1.1, kind: 'glow' });
        cyl(0.05, 0.05, 0.7, stdMat({ color: 0x2f3a3c, roughness: 0.6, metalness: 0.4 }), x, 2.9, z, Math.PI / 2, 0, 0, 6);
      });

      // desk + monitors + props
      const deskM = A.mat('rust', { tint: 0x93a0ac, metalness: 0.5, env: 0.7 });
      [[-44, -47.6, 0.35, 0.22], [-54.5, -54.2, -0.5, -0.2], [-63, -47.5, 0.9, 0.26], [-71.5, -54.0, 2.1, -0.25]].forEach(function (d, i) {
        const b = box(1.9, 0.72, 0.82, deskM, d[0], 0.42 + i * 0.02, d[1], d[2], 0, d[3]);
        const scr = bmat({ color: i % 2 ? 0x0e4550 : 0x3a1210 });
        pulses.push({ mat: scr, base: i % 2 ? [0.05, 0.3, 0.34] : [0.3, 0.07, 0.06], speed: 3 + i, phase: i * 2, kind: 'pulse' });
        box(0.6, 0.38, 0.05, scr, d[0] + 0.2, 0.95, d[1] + 0.1, d[2] + 0.3, 0.4, d[3] * 2);
      });

      // signs + decals
      plane(3.0, 0.75, signMat('signLab', 0.7), -36, 2.62, -44.66, 0, Math.PI);
      plane(3.0, 0.75, signMat('signLab', 0.7), -58, 2.62, -57.34, 0, 0);
      plane(3.0, 0.75, signMat('signAlert', 0.6), -70, 2.62, -44.66, 0, Math.PI);
      plane(3.6, 1.8, bmat({ map: TEX.tex('graffitiOmega', 1, 1), transparent: true, opacity: 0.92, depthWrite: false }), -52.5, 1.55, -57.32, 0, 0);
      const bloodM = new THREE.MeshStandardMaterial({ map: TEX.tex('blood', 1, 1), transparent: true, opacity: 0.6, depthWrite: false, roughness: 0.62, envMapIntensity: 0.18, color: 0xb8b0ac });
      plane(2.2, 2.2, bloodM, -45, 0.02, -52.2, -Math.PI / 2, 0, 0.4);
      plane(1.8, 1.8, bloodM, -57, 0.02, -49.6, -Math.PI / 2, 0, 1.9);
      plane(2.0, 2.0, bloodM, -65, 0.02, -52.6, -Math.PI / 2, 0, 3.0);
      plane(1.5, 1.5, bloodM, -54, 1.2, -44.68, 0, Math.PI, 0.3);

      beacon(-33.5, 3.35, -51.2, 0, { intensity: 0, lit: false });
      beacon(-50, 3.35, -51.2, Math.PI, { intensity: 0, lit: false });
      beacon(-70, 3.35, -51.2, 0, { intensity: 0, lit: false });

      prop('metal_tool_chest', -40.6, 0.19, -54.9, { scale: 1.1, rotY: 0.4 });
      prop('old_military_crate', -52.2, 0.04, -47.2, { scale: 1.1, rotY: -0.3 });
      prop('old_military_crate', -61.4, 0.04, -54.6, { scale: 1.0, rotY: 0.6 });
      prop('cardboard_box_01', -49.6, 0.2, -47.4, { scale: 1.0, rotY: 0.7 });
      prop('Barrel_01', -66.4, 0, -54.8, { scale: 1.0 });
      prop('utility_box_01', -54, 0, -45.4, { scale: 1.1, rotY: 0 });
    }

    /* =================================================== ZONE 4: ROOFTOP HELIPAD */
    {
      planeP(30.6, 40.6, 'floor', { tint: 0x515861, env: 0.32, roughness: 1.0, normalScale: 0.9, metalness: 0.02 }, -71, -0.002, -26, -Math.PI / 2, 0, 0, 15, 20);
      const HP = A.mat('ceiling', { tint: 0xb9c3cf, env: 0.4 });
      plane(25, 25, new THREE.MeshStandardMaterial({ map: TEX.tex('helipad', 1, 1), roughness: 0.45, metalness: 0.05, envMapIntensity: 0.7 }), -71, 0.012, -22, -Math.PI / 2);
      // parapet walls — concrete PBR
      const PW = { tint: 0x585f69, env: 0.1, normalScale: 1.2 };
      boxP(12.8, 1.18, 0.4, 'wall', PW, -79.9, 0.59, -46.1, 0, 5, 0.35);
      boxP(12.8, 1.18, 0.4, 'wall', PW, -62.1, 0.59, -46.1, 0, 5, 0.35);
      boxP(31, 1.18, 0.4, 'wall', PW, -71, 0.59, -5.8, 0, 12, 0.35);
      boxP(0.4, 1.18, 40.6, 'wall', PW, -86.2, 0.59, -26, 0, 16, 0.35);
      boxP(0.4, 1.18, 40.6, 'wall', PW, -55.8, 0.59, -26, 0, 16, 0.35);

      const steel = stdMat({ color: 0x5f6b78, roughness: 0.5, metalness: 0.7, envMapIntensity: 0.9 });
      box(0.65, 3.9, 0.65, steel, -74.3, 1.95, -45.4);
      box(0.65, 3.9, 0.65, steel, -67.7, 1.95, -45.4);
      boxP(7.4, 1.05, 0.7, 'rust', { tint: 0x56616d, metalness: 0.6, env: 0.8 }, -71, 4.42, -45.4, 0, 4, 0.5);
      plane(3.8, 0.95, signMat('signDanger', 0.85), -71, 4.42, -45.02, 0, 0);
      boxP(9, 4.6, 5, 'wallAlt', { tint: 0xaab4bc, env: 0.3 }, -71, 2.3, -48.2, 0, 4, 1.4);
      plane(3.2, 0.8, signMat('signHelipad', 0.8), -60.5, 3.0, -45.8, 0, 0.35);

      const elM = bmat({ color: 0xffb02e });
      pulses.push({ mat: elM, base: [1.0, 0.65, 0.16], speed: 2.6, phase: 0, kind: 'blink' });
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * Math.PI * 2;
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), elM);
        s.position.set(-71 + Math.cos(a) * 6.6, 0.09, -22 + Math.sin(a) * 6.6); scene.add(s);
      }

      // containers (rust PBR tinted)
      [[-82.2, -36.5, 0.06, 0x7f95a8], [-60.2, -32.5, -0.1, 0xa07a5a], [-83.2, -12.5, 1.5, 0x5f8a78], [-59.0, -11.0, 0.12, 0x8a7a9a]].forEach(function (c) {
        boxP(2.6, 2.6, 6.2, 'door', { tint: c[3], env: 0.4, normalScale: 1.4 }, c[0], 1.3, c[1], c[2], 3, 1.6);
      });
      // crates (rust PBR)
      [[-77.5, -31.5, 1.3], [-65.2, -30.8, 1.1], [-79.4, -19.5, 1.2], [-63.2, -17.2, 1.0], [-75.8, -14.2, 1.15], [-69.5, -38.4, 1.0]].forEach(function (c, i) {
        boxP(c[2], c[2], c[2], 'rust', { tint: 0x8d7f6a, metalness: 0.45, env: 0.6 }, c[0], c[2] / 2, c[1], i * 0.5, 1, 1);
        box(c[2] + 0.06, 0.1, c[2] + 0.06, new THREE.MeshStandardMaterial({ map: TEX.tex('hazard', 2, 0.3), roughness: 0.7 }), c[0], c[2] * 0.62, c[1], i * 0.5);
      });

      // floodlight towers
      const poleM = stdMat({ color: 0x2b323a, roughness: 0.5, metalness: 0.7 });
      [[-84.4, -41], [-57.6, -41], [-84.4, -8], [-57.6, -8]].forEach(function (p) {
        cyl(0.09, 0.12, 6.8, poleM, p[0], 3.4, p[1], 0, 0, 0, 8);
        const ang = Math.atan2(-71 - p[0], -22 - p[1]);
        box(0.9, 0.42, 0.28, bmat({ color: new THREE.Color(2.2, 2.0, 1.6) }), p[0] + Math.sin(ang) * 0.45, 6.7, p[1] + Math.cos(ang) * 0.45, ang, 0.35);
        glowSprite(0xffe6b8, 4.6, p[0] + Math.sin(ang) * 0.7, 6.7, p[1] + Math.cos(ang) * 0.7, 0.5);
      });

      // evac helicopter silhouette
      const heliM = stdMat({ color: 0x3d4a44, roughness: 0.55, metalness: 0.55, envMapIntensity: 0.8 });
      const heli = new THREE.Group(); heli.position.set(-80.8, 0, -24.5); heli.rotation.y = 0.5; scene.add(heli);
      const fus = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), heliM); fus.scale.set(1.45, 1.15, 2.7); fus.position.set(0, 1.6, 0); heli.add(fus);
      const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 4.6, 8), heliM); boom.rotation.x = Math.PI / 2; boom.position.set(0, 1.9, -3.6); heli.add(boom);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.3, 0.9), heliM); fin.position.set(0, 2.4, -5.5); heli.add(fin);
      const rotor = new THREE.Group(); rotor.position.set(0, 2.85, 0); heli.add(rotor);
      const rb1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 6.2), stdMat({ color: 0x1a1e22, roughness: 0.5, metalness: 0.5 })); rotor.add(rb1);
      const rb2 = rb1.clone(); rb2.rotation.y = Math.PI / 2; rotor.add(rb2);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.5, 8), poleM); mast.position.set(0, 2.6, 0); heli.add(mast);
      spinners.push({ obj: rotor, speed: 1.1 });
      const sk1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.4), poleM); sk1.position.set(-0.95, 0.14, 0); heli.add(sk1);
      const sk2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 3.4), poleM); sk2.position.set(0.95, 0.14, 0); heli.add(sk2);

      // body bags + barrels + barriers
      [[-67.5, -40.5], [-74.6, -40.7]].forEach(function (p, i) {
        box(0.8, 0.34, 1.9, stdMat({ color: 0x23282e, roughness: 0.7, metalness: 0.1 }), p[0], 0.17, p[1], i * 0.4 + 0.2);
      });
      [[-76.6, -26.8], [-65.5, -26.2], [-78.6, -12.8]].forEach(function (b) {
        prop('Barrel_01', b[0], 0, b[1], { scale: 1.0, rotY: b[0] });
      });
      prop('concrete_road_barrier', -73.2, 0, -27.5, { scale: 1.0, rotY: 0.1 });
      prop('concrete_road_barrier', -68.4, 0, -31.2, { scale: 1.0, rotY: -0.35 });
      prop('old_military_crate', -66.8, 0.04, -19.4, { scale: 1.2, rotY: 0.4 });

      // night sky: stars + moon glow
      const starGeo = new THREE.BufferGeometry();
      const sp = new Float32Array(320 * 3);
      let sd = 12345;
      function rnd2() { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }
      for (let i = 0; i < 320; i++) {
        const a = rnd2() * Math.PI * 2, el = 0.08 + rnd2() * 1.2, r = 150;
        sp[i * 3] = -71 + Math.cos(a) * Math.cos(el) * r; sp[i * 3 + 1] = Math.sin(el) * r; sp[i * 3 + 2] = -26 + Math.sin(a) * Math.cos(el) * r;
      }
      starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
      const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xcfe0ff, size: 0.9, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85 }));
      scene.add(stars);
      glowSprite(0xbcd4ff, 30, -40, 62, 96, 0.45);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(3.2, 16, 12), bmat({ color: 0xdbe8ff, fog: false }));
      moon.scale.setScalar(0.82); moon.position.set(-40, 62, 96); scene.add(moon);
    }

    /* ------------------------------------------------------------ lights */
    const hemi = new THREE.HemisphereLight(0x92a4c4, 0x3a3028, 0.08);
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0x9fb6e0, 0.08);
    dir.position.set(18, 30, 6);
    scene.add(dir);
    scene.fog = new THREE.FogExp2(0x04060a, 0.036);

    // 3 follow point lights simulating the corridor fluorescent tubes around the player
    const fluoro = [];
    const FPOW = [1.25, 0.95, 0.7];
    const FCOL = [0xd4e4ff, 0xcfe0ff, 0xc4d6f4];
    for (let i = 0; i < 3; i++) {
      const L = new THREE.PointLight(FCOL[i], 0, 17, 2.0);
      scene.add(L); fluoro.push({ light: L, base: [FPOW[i], FPOW[i], FPOW[i]], phase: i * 1.7, sOff: [1.5, 7.5, 14.5][i], lat: [-0.4, 0.25, -0.3][i] });
    }

    const W = {
      curve: curve, L: L, samples: samp,
      pointAt: pointAt, frameAt: frameAt, headingAt: headingAt, curvAt: curvAt, sAt: sAt,
      flickers: flickers, spinners: spinners, pulses: pulses, beacons: beacons, fluoro: fluoro,
      hemi: hemi, dir: dir, focusS: 0,
      update: function (t, dt) {
        for (let i = 0; i < flickers.length; i++) {
          const f = flickers[i], b = f.base;
          let k = 1;
          if (f.mode === 'flicker') {
            const v = Math.sin(t * 9.1 * f.speed + f.phase) * Math.sin(t * 3.7 + f.phase * 2.1) * Math.sin(t * 23.0 + f.phase);
            k = v > -0.12 ? 1 : (v > -0.3 ? 0.35 : 0.08);
          } else if (f.mode === 'buzz') {
            k = 0.78 + 0.22 * Math.sin(t * 47 * f.speed + f.phase) * Math.sin(t * 3 * f.speed);
          } else {
            k = 0.94 + 0.06 * Math.sin(t * 2 * f.speed + f.phase);
          }
          if (f.mat.isSpriteMaterial) f.mat.opacity = f.op * (mode0(f) ? 1 : 1) * k;
          else f.mat.color.setRGB(b[0] * k, b[1] * k, b[2] * k);
        }
        function mode0(f) { return true; }
        for (let i = 0; i < spinners.length; i++) spinners[i].obj.rotation.y += spinners[i].speed * dt;
        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          let k;
          if (p.kind === 'blink') { k = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(t * p.speed + p.phase)), 2); }
          else k = 0.72 + 0.28 * Math.sin(t * p.speed + p.phase);
          if (p.kind === 'glow') { p.mat.opacity = 0.22 + 0.16 * k; continue; }
          p.mat.color.setRGB(p.base[0] * k, p.base[1] * k, p.base[2] * k);
          if (p.kind === 'pulse' && p.mesh) { const s = 1 + 0.02 * Math.sin(t * p.speed * 2 + p.phase); p.mesh.scale.set(s, 1, s); }
        }
        // beacons: red pulse (slow heartbeat + flicker)
        for (let i = 0; i < beacons.length; i++) {
          const b = beacons[i];
          const k = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(t * 2.3 + b.phase)), 2) * (Math.sin(t * 19.1 + b.phase) > -0.8 ? 1 : 0.35);
          if (b.light) b.light.intensity = b.base * k;
          b.domeMat.color.setRGB(3.0 * k + 0.3, 0.22 * k, 0.1 * k);
          b.halo.material.opacity = 0.35 + 0.55 * k;
        }
        // follow fluorescent lights along rail ahead of the camera
        const f0 = frameAt(W.focusS);
        for (let i = 0; i < fluoro.length; i++) {
          const fl = fluoro[i], fr = frameAt(W.focusS + fl.sOff);
          fl.light.position.copy(fr.pos).addScaledVector(fr.right, fl.lat); fl.light.position.y = 2.92;
          const v = Math.sin(t * 9.1 * (1 + i * 0.13) + fl.phase) * Math.sin(t * 3.7 + fl.phase * 2.1) * Math.sin(t * 23.0 + fl.phase);
          const k = v > -0.12 ? 1 : (v > -0.3 ? 0.4 : 0.1);
          fl.light.intensity = fl.base[0] * k * (W.zone === 3 ? 0.55 : 1.0);
        }
      },
      zone: 0
    };
    return W;
  };
})();
