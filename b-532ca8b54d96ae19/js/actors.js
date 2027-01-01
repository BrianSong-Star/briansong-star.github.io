/* =========================================================================
   BLACKOUT PBR v3.0 — actors
   · Zombies: AI-generated photoreal cut-out sprites on camera-facing planes,
     lit by the real scene lights (MeshStandardMaterial + emissiveMap),
     with invisible 3D body-part hitboxes for raycast (head/torso/arm/leg/core)
   · First-person pistol: real Poly Haven CC0 glTF "service_pistol" PBR model
   · Knife / grenade: procedural models
   Exposes window.BO3D.buildEnemyModel(type), buildGun(), buildKnife(), ...
   ========================================================================= */
(function () {
  'use strict';
  const T = (window.BO3D = window.BO3D || {});
  const G = {};
  function geom(key, make) { if (!G[key]) G[key] = make(); return G[key]; }
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const CY = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 12);
  const SP = (r, a, b) => new THREE.SphereGeometry(r, a || 12, b || 9);
  function M(o) { return new THREE.MeshPhongMaterial(Object.assign({ shininess: 12, specular: 0x262626 }, o)); }

  /* ---------------------------------------------------------- enemy looks */
  T.ENEMY_LOOK = {
    normal: { tex: 'enemy_normal', h: 1.90, w: 0.76, eye: 0xff4a36, eyeY: 0.865, lean: 0.07, stride: 0.055, eyeSize: 0.20 },
    runner: { tex: 'enemy_runner', h: 1.82, w: 0.99, eye: 0xff2a1a, eyeY: 0.845, lean: 0.16, stride: 0.075, eyeSize: 0.20 },
    brute:  { tex: 'enemy_brute',  h: 2.46, w: 1.35, eye: 0xffb030, eyeY: 0.875, lean: 0.05, stride: 0.05, eyeSize: 0.30 },
    boss:   { tex: 'enemy_boss',   h: 4.30, w: 3.10, eye: 0xffe25a, eyeY: 0.845, lean: 0.04, stride: 0.04, eyeSize: 0.5, core: 0.585 }
  };

  function blobTex() {
    if (G._blob) return G._blob;
    const c = document.createElement('canvas'); c.width = 128; c.height = 128;
    const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,0.85)'); g.addColorStop(0.55, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    G._blob = new THREE.CanvasTexture(c);
    return G._blob;
  }

  T.buildEnemyModel = function (type) {
    const L = T.ENEMY_LOOK[type] || T.ENEMY_LOOK.normal;
    const A = T.A;
    const tex = (A && A.sprites[L.tex]) || null;
    const group = new THREE.Group();
    const body = new THREE.Group(); group.add(body);

    const mat = new THREE.MeshStandardMaterial({
      map: tex, alphaTest: 0.45, transparent: false, roughness: 0.78, metalness: 0.0,
      envMapIntensity: 0.14, emissiveMap: tex, emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1.0,
      color: new THREE.Color(0x7e7e7e), side: THREE.DoubleSide
    });
    mat.name = 'enemy_' + type;
    const sprite = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.h), mat);
    sprite.position.set(0, L.h * 0.5, 0);
    body.add(sprite);

    // soft contact shadow on the floor
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 1.15, L.w * 0.9), new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.022; group.add(blob);

    // glowing eyes overlay (additive) — subtle bloom fuel
    const glowMap = T.TEX.tex('glow', 1, 1);
    const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: L.eye, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    eyeGlow.scale.set(L.eyeSize, L.eyeSize * 0.6, 1);
    eyeGlow.position.set(0, L.h * L.eyeY, 0.14);
    body.add(eyeGlow);

    // boss weak core glow
    let coreGlow = null;
    if (L.core) {
      coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff7a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      coreGlow.scale.set(0.95, 1.05, 1);
      coreGlow.position.set(0, L.h * L.core, 0.32);
      body.add(coreGlow);
    }

    // -------- invisible hitboxes (raycast only)
    const hitMat = geom('hitMat', () => new THREE.MeshBasicMaterial({ visible: false }));
    const hit = [];
    function hb(w, h, d, x, y, z, part) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hitMat);
      m.position.set(x, y, z); m.userData.hit = part;
      group.add(m); hit.push(m); return m;
    }
    const s = L.h / 1.9;
    hb(0.34 * s, 0.36 * s, 0.34 * s, 0, L.h * 0.86, 0.02, 'head');
    hb(0.62 * s, 0.66 * s, 0.42 * s, 0, L.h * 0.56, 0.02, 'torso');
    hb(0.18 * s, 0.60 * s, 0.30 * s, -0.40 * s, L.h * 0.56, 0.02, 'arm');
    hb(0.18 * s, 0.60 * s, 0.30 * s, 0.40 * s, L.h * 0.56, 0.02, 'arm');
    hb(0.52 * s, 0.78 * s, 0.34 * s, 0, L.h * 0.21, 0.02, 'leg');
    if (type === 'runner') { // arms stretched wide
      hit[2].position.x = -0.52 * s; hit[3].position.x = 0.52 * s;
      hit[2].scale.set(1.4, 1.1, 1); hit[3].scale.set(1.4, 1.1, 1);
    }
    let coreMesh = null;
    if (L.core) coreMesh = hb(0.62 * s, 0.72 * s, 0.34 * s, 0, L.h * L.core, 0.18, 'core');
    if (type === 'boss') {
      hit[0].scale.set(1.25, 1.25, 1.1);
      hit[1].scale.set(1.25, 1.15, 1.1);
      hit[2].position.x = -1.02; hit[3].position.x = 1.02; hit[2].scale.set(2.6, 1.5, 1.4); hit[3].scale.set(2.6, 1.5, 1.4);
    }

    const model = {
      type: type, group: group, body: body, sprite: sprite, mat: mat, look: L,
      hit: hit, mats: [mat], flash: [mat], glowMats: [mat],
      eyeGlow: eyeGlow, coreGlow: coreGlow, core: coreMesh, blob: blob,
      eyesMat: eyeGlow.material, eyeColor: L.eye, height: L.h, phase: Math.random() * 6.28,
      /* per-frame sprite animation (billboard is handled by root yaw in game.js) */
      animate: function (e, dt, time) {
        if (!e.alive) return;
        const ph = e.walkPhase, st = e.state, gl = e.glow || 0, fl = e.flash || 0;
        const moving = e.curSpeed > 0.05 || e.title;
        const amp = moving ? 0.85 : 0.22;
        // base transforms
        let lean = L.lean, zoff = 0, ybob = 0, roll = 0, scaleX = 1, scaleY = 1;
        ybob = Math.abs(Math.sin(ph)) * L.stride * amp;
        roll = Math.sin(ph) * L.stride * 0.9 * amp;
        scaleY = 1 + 0.012 * Math.sin(time * 2.1 + model.phase);
        if (st === 'telegraph') {
          const k = Math.min(1, e.teleT / Math.max(0.01, e.teleDur));
          const kk = 1 - Math.pow(1 - k, 3);
          lean = L.lean - 0.22 * kk; zoff = -0.12 * kk; roll += Math.sin(time * 42) * 0.02 * kk;
          scaleX = 1 + 0.05 * kk; scaleY *= 1 + 0.045 * kk;
        } else if (st === 'attack') {
          const k = Math.min(1, e.stT / 0.16);
          const kk = 1 - Math.pow(1 - k, 3);
          lean = L.lean + 0.34 * kk; zoff = 0.55 * kk; scaleX = 1 + 0.1 * kk; scaleY *= 1 - 0.03 * kk;
        } else if (st === 'stagger') {
          const k = Math.min(1, e.stT / 0.6);
          lean = L.lean - 0.3 * (1 - k); zoff = -0.3 * (1 - k); roll += Math.sin(e.stT * 22) * 0.06 * (1 - k);
        }
        body.position.set(0, ybob, zoff);
        body.rotation.x = lean;
        body.rotation.z = roll;
        body.scale.set(scaleX, scaleY, 1);
        // hit feedback: subtle squash
        const hs = 1 + (e.headSnap || 0) * 0.02;
        body.scale.x *= hs;
        // emissive: hit flash (white-hot) + telegraph (crimson) + boss core pulse
        const r = fl * 1.4 + gl * 1.25, g = fl * 1.0 + gl * 0.10, b = fl * 0.8 + gl * 0.04;
        mat.emissive.setRGB(Math.min(2.2, r), Math.min(2.2, g), Math.min(2.2, b));
        // eyes / core glow
        const eyeK = 0.55 + gl * 1.5 + (e.isBoss ? 0.22 * Math.sin(time * 6 + model.phase) : 0.1 * Math.sin(time * 3 + model.phase));
        eyeGlow.material.opacity = Math.max(0.15, Math.min(1.2, eyeK));
        eyeGlow.scale.set(L.eyeSize * (1 + gl * 0.9), L.eyeSize * 0.6 * (1 + gl * 0.9), 1);
        if (coreGlow) {
          e.corePulse = (e.corePulse || 0) + dt * (2.2 + gl * 9);
          const cs = 1 + 0.16 * Math.sin(e.corePulse) + gl * 0.45;
          coreGlow.scale.set(0.95 * cs, 1.05 * cs, 1);
          coreGlow.material.opacity = 0.65 + 0.25 * Math.sin(e.corePulse) + gl * 0.3;
          coreGlow.material.color.setRGB(1.0, 0.42 + 0.16 * Math.sin(e.corePulse), 0.14);
          if (coreMesh) coreMesh.scale.setScalar(1 + 0.08 * Math.sin(e.corePulse) + gl * 0.12);
        }
        blob.material.opacity = 0.55;
      }
    };
    return model;
  };

  /* ======================================================== FIRST-PERSON GUN */
  // Real Poly Haven "service_pistol" glTF (PBR: diffuse / normal / ARM) assembled from
  // pistol_a + slide_a + hammer_a + trigger_a. Barrel points -Z, grip at +Z.
  T.buildGun = function () {
    const A = T.A;
    const g = new THREE.Group();
    // service_pistol model space: grip near x≈0, muzzle at +X (x=+0.174), top at +Y.
    // rotation.y = +90° maps model +X -> group -Z (barrel forward, away from camera).
    const SCALE = 1.42, OY = 0.028, OZ = 0.012;
    let slideG = new THREE.Group();
    g.add(slideG);
    slideG.rotation.y = Math.PI / 2; slideG.scale.setScalar(SCALE); slideG.position.set(0, OY, OZ);

    const baseG = new THREE.Group();
    g.add(baseG);
    baseG.rotation.y = Math.PI / 2; baseG.scale.setScalar(SCALE); baseG.position.set(0, OY, OZ);

    let loaded = false;
    const proto = A && A.gltf && A.gltf.service_pistol;
    if (proto) {
      const want = { service_pistol_slide_a: slideG, service_pistol_pistol_a: baseG, service_pistol_hammer_a: baseG, service_pistol_trigger_a: baseG };
      proto.traverse(function (o) {
        if (want[o.name]) { const c = o.clone(true); want[o.name].add(c); loaded = true; }
      });
      if (!loaded) { const c = proto.clone(true); c.scale.setScalar(1); baseG.add(c); loaded = true; }
      // dark tactical finish (the scanned asset is a bright steel/nickel finish)
      g.traverse(function (o) {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.color.multiplyScalar(0.17);
          o.material.roughness = Math.min(1, (o.material.roughness || 1) * 1.05 + 0.08);
          o.material.envMapIntensity = 0.95;
          o.material.needsUpdate = true;
        }
      });
    }

    // gloved hand + sleeve (dark fabric, lit by scene lights)
    const gloveM = new THREE.MeshStandardMaterial({ color: 0x05060a, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.14 });
    const padM = new THREE.MeshStandardMaterial({ color: 0x08090c, roughness: 0.76, metalness: 0.05, envMapIntensity: 0.2 });
    const sleeveM = new THREE.MeshStandardMaterial({ color: 0x090b0e, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.08 });
    function add(geo, m, x, y, z, rx, ry, rz, parent) {
      const me = new THREE.Mesh(geo, m); me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || g).add(me); return me;
    }
    // rounded gloved hand wrapped around the grip (ellipsoids / capsules, no blocky boxes)
    const ell = SP(1, 14, 10);
    function blob(m, sx, sy, sz, x, y, z, rx, ry, rz, parent) {
      const me = new THREE.Mesh(ell, m); me.scale.set(sx, sy, sz); me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || g).add(me); return me;
    }
    // palm covering the back/right of the grip
    blob(gloveM, 0.046, 0.082, 0.068, 0.030, -0.036, 0.028, -0.26, 0, 0.06);
    // heel of the hand below the grip
    blob(padM, 0.05, 0.062, 0.058, 0.022, -0.108, 0.062, -0.22, 0, 0.04);
    // three fingers wrapped around the front of the grip
    blob(gloveM, 0.036, 0.019, 0.05, 0.004, -0.006, 0.012, 0, 0, 0.1);
    blob(gloveM, 0.038, 0.019, 0.052, -0.002, -0.036, 0.014, 0, 0, 0.1);
    blob(gloveM, 0.038, 0.019, 0.05, 0.0, -0.066, 0.020, 0, 0, 0.1);
    // trigger finger reaching forward along the frame
    blob(padM, 0.019, 0.019, 0.062, 0.006, -0.002, -0.045, 0.08, 0, 0);
    // thumb over the grip
    blob(gloveM, 0.021, 0.021, 0.05, -0.012, 0.02, 0.006, 0.08, 0, 0.12);
    // forearm sleeve + cuff (dark fabric running down-right out of frame)
    add(CY(0.048, 0.058, 0.36, 12), sleeveM, 0.115, -0.205, 0.225, 0.98, 0.22, 0.30);
    add(CY(0.054, 0.054, 0.045, 12), padM, 0.072, -0.132, 0.138, 0.98, 0.22, 0.30);

    // muzzle flash — camera-facing flare plane (canvas star burst) + small core, at the real barrel tip
    const flashG = new THREE.Group();
    flashG.position.set(0, OY + 0.061 * SCALE, OZ - 0.178 * SCALE);
    g.add(flashG);
    const fm = new THREE.MeshBasicMaterial({ map: T.TEX.tex('muzzleFlash', 1, 1), color: 0xffe2b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: true });
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.26), fm);
    flare.renderOrder = 20; flashG.add(flare);
    const fm2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.32), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const core = new THREE.Mesh(SP(0.022, 8, 6), fm2); core.renderOrder = 19; flashG.add(core);
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.TEX.tex('glow', 1, 1), color: 0xffb860, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
    star.scale.set(0.13, 0.13, 1); star.renderOrder = 18; flashG.add(star);
    flashG.visible = false;

    const muzzle = new THREE.Object3D(); muzzle.position.copy(flashG.position); g.add(muzzle);
    const eject = new THREE.Object3D(); eject.position.set(0.030, OY + 0.068 * SCALE, OZ - 0.035 * SCALE); g.add(eject);

    return { group: g, slideG: slideG, baseG: baseG, flashG: flashG, flashMat: fm, flashMat2: fm2, flashStar: star, muzzle: muzzle, eject: eject, loaded: loaded, lensMat: null };
  };

  /* ============================================================ KNIFE (FP) */
  T.buildKnife = function () {
    const g = new THREE.Group();
    const blade = new THREE.MeshStandardMaterial({ color: 0xd9e4f0, roughness: 0.22, metalness: 1.0, envMapIntensity: 1.6, emissive: 0x3a4a5a, emissiveIntensity: 0.35 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 1.0, envMapIntensity: 1.8, emissive: 0x8fa4b8, emissiveIntensity: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.6, metalness: 0.5, envMapIntensity: 0.6 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x1c1e21, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.3 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.2 });
    function add(geo, m, x, y, z, rx, ry, rz) {
      const me = new THREE.Mesh(geo, m); me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      g.add(me); return me;
    }
    add(B(0.02, 0.07, 0.32), blade, 0, 0, -0.2);
    add(new THREE.ConeGeometry(0.035, 0.11, 4), blade, 0, 0, -0.415, -Math.PI / 2, 0, Math.PI / 4).scale.set(0.62, 1, 1.42);
    add(B(0.022, 0.016, 0.33), edge, 0, 0.04, -0.2);
    add(B(0.055, 0.08, 0.016), dark, 0, 0, -0.04);
    add(B(0.03, 0.046, 0.12), dark, 0, 0, 0.03);
    add(B(0.058, 0.072, 0.086), glove, 0.002, -0.005, 0.036);
    add(B(0.052, 0.052, 0.12), sleeve, 0.016, -0.018, 0.12);
    g.visible = false;

    const arcMat = new THREE.MeshBasicMaterial({ map: T.TEX.tex('slashArc', 1, 1), color: 0xc9f2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const arc = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.4), arcMat);
    return { group: g, arc: arc, arcMat: arcMat };
  };

  /* =============================================================== GRENADES */
  T.buildNadeFP = function () {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x4d5a3a, roughness: 0.55, metalness: 0.3, envMapIntensity: 0.6 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.35, metalness: 0.9, envMapIntensity: 1.2 });
    const b = new THREE.Mesh(SP(0.05, 12, 9), body); b.scale.set(1, 1.18, 1); g.add(b);
    const cap = new THREE.Mesh(CY(0.022, 0.022, 0.035, 8), metal); cap.position.y = 0.068; g.add(cap);
    const lever = new THREE.Mesh(B(0.014, 0.09, 0.024), metal); lever.position.set(0.03, 0.045, 0); lever.rotation.z = -0.35; g.add(lever);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 6, 12), metal); ring.position.set(-0.045, 0.068, 0); g.add(ring);
    const glove = new THREE.Mesh(B(0.085, 0.095, 0.1), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.82 })); glove.position.set(0.0, -0.03, 0.02); g.add(glove);
    const sleeve = new THREE.Mesh(B(0.09, 0.09, 0.3), new THREE.MeshStandardMaterial({ color: 0x2b3036, roughness: 0.9 })); sleeve.position.set(0.05, -0.1, 0.2); g.add(sleeve);
    g.visible = false;
    return { group: g };
  };
  T.buildNadeProj = function () {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x59683f, roughness: 0.55, metalness: 0.25, emissive: 0x1a2008 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8c949c, roughness: 0.35, metalness: 0.9, envMapIntensity: 1.2 });
    const b = new THREE.Mesh(SP(0.07, 12, 9), body); b.scale.set(1, 1.18, 1); g.add(b);
    const cap = new THREE.Mesh(CY(0.03, 0.03, 0.05, 8), metal); cap.position.y = 0.095; g.add(cap);
    const lever = new THREE.Mesh(B(0.018, 0.12, 0.03), metal); lever.position.set(0.042, 0.062, 0); lever.rotation.z = -0.35; g.add(lever);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.TEX.tex('glow', 1, 1), color: 0xff3a22, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    sp.scale.set(0.55, 0.55, 1); g.add(sp);
    g.visible = false;
    return { group: g, glow: sp };
  };
})();
