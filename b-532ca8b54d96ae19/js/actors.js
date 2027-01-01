/* =========================================================================
   BLACKOUT PBR v3.1 — actors
   · Zombies: AI-generated photoreal cut-out sprites, TWO dynamic pose frames
     per type (charge / lunge-attack), lit by the real scene lights
     (MeshStandardMaterial + emissiveMap), 3D body-part hitboxes for raycast
   · First-person weapons:
       P226  — real Poly Haven CC0 glTF "service_pistol" PBR model
       M870  — procedural pump shotgun (PBR steel + polymer, pump slide)
       MP5   — procedural SMG (bolt carrier, curved magazine)
   · Knife / grenade: procedural models
   Exposes window.BO3D.buildEnemyModel(type), buildGun(kind), buildKnife(), ...
   ========================================================================= */
(function () {
  'use strict';
  const T = (window.BO3D = window.BO3D || {});
  const G = {};
  function geom(key, make) { if (!G[key]) G[key] = make(); return G[key]; }
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const CY = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s || 12);
  const SP = (r, a, b) => new THREE.SphereGeometry(r, a || 12, b || 9);

  /* ---------------------------------------------------------- enemy looks */
  /* eyeA/eyeB: [x normalised -0.5..0.5 of sprite width, y normalised 0..1 from bottom] */
  T.ENEMY_LOOK = {
    normal: { texA: 'enemy_normal', texB: 'enemy_normal_b', h: 1.90, eye: 0xff4a36, eyeA: [-0.02, 0.895], eyeB: [-0.08, 0.885], eyeSize: 0.20, lean: 0.05, stride: 0.075 },
    runner: { texA: 'enemy_runner', texB: 'enemy_runner_b', h: 1.82, eye: 0xff2a1a, eyeA: [-0.06, 0.901], eyeB: [-0.03, 0.903], eyeSize: 0.20, lean: 0.12, stride: 0.085 },
    brute:  { texA: 'enemy_brute',  texB: 'enemy_brute_b',  h: 2.46, eye: 0xffb030, eyeA: [0.01, 0.817],  eyeB: [0.03, 0.885],  eyeSize: 0.30, lean: 0.04, stride: 0.07 },
    boss:   { texA: 'enemy_boss',   texB: 'enemy_boss_b',   h: 4.30, eye: 0xffe25a, eyeA: [0.0, 0.856],  eyeB: [0.0, 0.865],   eyeSize: 0.5,  lean: 0.03, stride: 0.05, core: 0.665 }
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

  function spriteWidth(tex, h, fallback) {
    const img = tex && tex.image;
    if (img && img.width && img.height) return h * (img.width / img.height);
    return fallback;
  }

  T.buildEnemyModel = function (type) {
    const L = T.ENEMY_LOOK[type] || T.ENEMY_LOOK.normal;
    const A = T.A;
    const texA = (A && A.sprites[L.texA]) || null;
    const texB = (A && A.sprites[L.texB]) || texA;
    const group = new THREE.Group();
    const body = new THREE.Group(); group.add(body);

    function mkMat(tex) {
      const m = new THREE.MeshStandardMaterial({
        map: tex, alphaTest: 0.42, transparent: false, roughness: 0.78, metalness: 0.0,
        envMapIntensity: 0.14, emissiveMap: tex, emissive: new THREE.Color(0, 0, 0), emissiveIntensity: 1.0,
        color: new THREE.Color(0x868686), side: THREE.DoubleSide
      });
      return m;
    }
    const matA = mkMat(texA), matB = mkMat(texB);
    matA.name = 'enemy_' + type; matB.name = 'enemy_' + type + '_b';
    const wA = spriteWidth(texA, L.h, L.h * 0.5), wB = spriteWidth(texB, L.h, L.h * 0.5);
    const spriteA = new THREE.Mesh(new THREE.PlaneGeometry(wA, L.h), matA);
    const spriteB = new THREE.Mesh(new THREE.PlaneGeometry(wB, L.h), matB);
    spriteA.position.set(0, L.h * 0.5, 0); spriteB.position.set(0, L.h * 0.5, 0);
    spriteB.visible = false;
    body.add(spriteA); body.add(spriteB);

    // soft contact shadow on the floor
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(L.h * 0.62, L.h * 0.36), new THREE.MeshBasicMaterial({ map: blobTex(), color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.022; group.add(blob);

    // glowing eyes overlay (additive) — subtle bloom fuel
    const glowMap = T.TEX.tex('glow', 1, 1);
    const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: L.eye, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    eyeGlow.scale.set(L.eyeSize, L.eyeSize * 0.55, 1);
    eyeGlow.position.set(L.eyeA[0] * wA, L.h * L.eyeA[1], 0.14);
    body.add(eyeGlow);

    // boss weak core glow
    let coreGlow = null;
    if (L.core) {
      coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowMap, color: 0xff7a2a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      coreGlow.scale.set(0.9, 1.0, 1);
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
      type: type, group: group, body: body, sprite: spriteA, spriteB: spriteB,
      mat: matA, matB: matB, look: L, hit: hit,
      mats: [matA, matB], flash: [matA, matB], glowMats: [matA, matB],
      eyeGlow: eyeGlow, coreGlow: coreGlow, core: coreMesh, blob: blob,
      eyesMat: eyeGlow.material, eyeColor: L.eye, height: L.h, phase: Math.random() * 6.28,
      frameB: false,
      /* per-frame sprite animation (billboard is handled by root yaw in game.js) */
      animate: function (e, dt, time) {
        if (!e.alive) return;
        const ph = e.walkPhase, st = e.state, gl = e.glow || 0, fl = e.flash || 0;
        const moving = e.curSpeed > 0.05 || e.title;
        const spdK = Math.min(1.3, (e.curSpeed || 1) / 2.6);
        const amp = moving ? 0.62 + 0.5 * spdK : 0.28;

        // ---------- frame pick: alternate stride frame / arms-up attack frame
        let wantB = false;
        if (st === 'telegraph') wantB = (e.teleT / Math.max(0.01, e.teleDur)) > 0.32;
        else if (st === 'attack') wantB = true;
        else if (st === 'stagger') wantB = false;
        else if (moving) wantB = Math.sin(ph) > 0.05;
        if (wantB !== model.frameB) {
          model.frameB = wantB;
          spriteA.visible = !wantB; spriteB.visible = wantB;
        }
        const ex = wantB ? L.eyeB : L.eyeA;
        eyeGlow.position.x = ex[0] * (wantB ? wB : wA);
        eyeGlow.position.y = L.h * ex[1];

        // ---------- locomotion motion: weave + lunge bounce + shoulder roll
        const weave = Math.sin(ph) * 0.085 * amp;
        const bounce = Math.max(0, Math.sin(ph * 2)) * L.stride * 1.15 * amp;
        const surge = Math.sin(ph * 2 + 0.6) * 0.05 * amp;
        let lean = L.lean + 0.12 * amp + surge * 1.2;
        let zoff = 0, roll = Math.sin(ph) * 0.085 * amp + Math.sin(ph * 0.5) * 0.03 * amp;
        let yaw = Math.sin(ph) * 0.13 * amp;
        let scaleX = 1, scaleY = 1 + 0.016 * Math.sin(time * 2.4 + model.phase);
        let xoff = weave;

        if (st === 'telegraph') {
          const k = Math.min(1, e.teleT / Math.max(0.01, e.teleDur));
          const kk = 1 - Math.pow(1 - k, 3);
          lean = L.lean - 0.26 * kk; zoff = -0.16 * kk; roll += Math.sin(time * 46) * 0.028 * kk;
          scaleX = 1 + 0.07 * kk; scaleY *= 1 + 0.06 * kk; xoff *= 0.4;
        } else if (st === 'attack') {
          const k = Math.min(1, e.stT / 0.15);
          const kk = 1 - Math.pow(1 - k, 3);
          lean = L.lean + 0.5 * kk; zoff = 0.62 * kk; roll += -0.12 * kk * Math.sin(time * 20);
          scaleX = 1 + 0.13 * kk; scaleY *= 1 - 0.04 * kk; xoff = 0;
        } else if (st === 'stagger') {
          const k = Math.max(0, Math.min(1, e.stT / 0.6));
          const kk = 1 - k;
          const hit = e.stT < 0 ? 1 : kk;
          lean = L.lean - 0.46 * (e.hitTilt || 1) * Math.min(1, (e.stT + 0.12) / 0.4) - 0.1 * hit;
          zoff = -0.42 * Math.min(1, (e.stT + 0.12) / 0.35);
          roll += Math.sin(e.stT * 24) * 0.08 * hit;
          scaleY *= 1 - 0.05 * Math.min(1, Math.max(0, e.stT) / 0.2);
          xoff = 0;
        }
        // hit reactions
        if (e.flash > 0) {
          // snap back from the bullet impulse
          lean -= 0.22 * e.flash; zoff -= 0.16 * e.flash;
          scaleX *= 1 + 0.06 * e.flash * Math.sin(time * 60);
        }
        if (e.headSnap > 0) { roll += Math.sin(time * 55) * 0.05 * e.headSnap; }
        if (e.armSnap > 0) { yaw += 0.38 * e.armSnap; roll -= 0.16 * e.armSnap; }

        body.position.set(xoff, bounce, zoff);
        body.rotation.set(lean, yaw, roll);
        body.scale.set(scaleX, scaleY, 1);

        // emissive: hit flash (white-hot) + telegraph (crimson) + boss core pulse
        const r = fl * 1.5 + gl * 1.3, g = fl * 1.0 + gl * 0.1, b = fl * 0.8 + gl * 0.04;
        const er = Math.min(2.3, r), eg = Math.min(2.3, g), eb = Math.min(2.3, b);
        matA.emissive.setRGB(er, eg, eb); matB.emissive.setRGB(er, eg, eb);
        // eyes / core glow
        const eyeK = 0.5 + gl * 1.5 + (e.isBoss ? 0.22 * Math.sin(time * 6 + model.phase) : 0.1 * Math.sin(time * 3 + model.phase));
        eyeGlow.material.opacity = Math.max(0.12, Math.min(1.15, eyeK));
        eyeGlow.scale.set(L.eyeSize * (1 + gl * 0.9), L.eyeSize * 0.55 * (1 + gl * 0.9), 1);
        if (coreGlow) {
          e.corePulse = (e.corePulse || 0) + dt * (2.2 + gl * 9);
          const cs = 1 + 0.16 * Math.sin(e.corePulse) + gl * 0.45;
          coreGlow.scale.set(0.9 * cs, 1.0 * cs, 1);
          coreGlow.material.opacity = 0.65 + 0.25 * Math.sin(e.corePulse) + gl * 0.3;
          coreGlow.material.color.setRGB(1.0, 0.42 + 0.16 * Math.sin(e.corePulse), 0.14);
          if (coreMesh) coreMesh.scale.setScalar(1 + 0.08 * Math.sin(e.corePulse) + gl * 0.12);
        }
        blob.material.opacity = 0.55;
      }
    };
    return model;
  };

  /* ============================================================ SHARED GUN BITS */
  function makeFlash(g, x, y, z, size, color) {
    const flashG = new THREE.Group(); flashG.position.set(x, y, z); g.add(flashG);
    const fm = new THREE.MeshBasicMaterial({ map: T.TEX.tex('muzzleFlash', 1, 1), color: color || 0xffe2b0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, toneMapped: true });
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(size, size), fm);
    flare.renderOrder = 20; flashG.add(flare);
    const fm2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.32), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false });
    const core = new THREE.Mesh(SP(size * 0.085, 8, 6), fm2); core.renderOrder = 19; flashG.add(core);
    const star = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.TEX.tex('glow', 1, 1), color: 0xffb860, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, fog: false }));
    star.scale.set(size * 0.5, size * 0.5, 1); star.renderOrder = 18; flashG.add(star);
    flashG.visible = false;
    const muzzle = new THREE.Object3D(); muzzle.position.set(x, y, z); g.add(muzzle);
    return { flashG: flashG, flashMat: fm, flashMat2: fm2, flashStar: star, muzzle: muzzle };
  }

  function makeGloveParts(g) {
    // dark tactical glove tones (charcoal fabric, rubberised knuckle pads — reads as dark, not white)
    const gloveM = new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.03 });
    const padM = new THREE.MeshStandardMaterial({ color: 0x040507, roughness: 0.76, metalness: 0.05, envMapIntensity: 0.05 });
    const sleeveM = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.96, metalness: 0.0, envMapIntensity: 0.02 });
    const ell = SP(1, 14, 10);
    function blob(m, sx, sy, sz, x, y, z, rx, ry, rz, parent) {
      const me = new THREE.Mesh(ell, m); me.scale.set(sx, sy, sz); me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || g).add(me); return me;
    }
    function add(geo, m, x, y, z, rx, ry, rz, parent) {
      const me = new THREE.Mesh(geo, m); me.position.set(x, y, z);
      if (rx) me.rotation.x = rx; if (ry) me.rotation.y = ry; if (rz) me.rotation.z = rz;
      (parent || g).add(me); return me;
    }
    return { gloveM: gloveM, padM: padM, sleeveM: sleeveM, blob: blob, add: add };
  }

  /* ======================================================== P226 PISTOL (glTF) */
  function buildPistol() {
    const A = T.A;
    const g = new THREE.Group();
    // service_pistol model space: grip near x≈0, muzzle at +X (x=+0.174), top at +Y.
    // rotation.y = +90° maps model +X -> group -Z (barrel forward, away from camera).
    const SCALE = 1.42, OY = 0.028, OZ = 0.012;
    const slideG = new THREE.Group(); g.add(slideG);
    slideG.rotation.y = Math.PI / 2; slideG.scale.setScalar(SCALE); slideG.position.set(0, OY, OZ);
    const baseG = new THREE.Group(); g.add(baseG);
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

    const P = makeGloveParts(g);
    const gloveM = P.gloveM, padM = P.padM, sleeveM = P.sleeveM, blob = P.blob, add = P.add;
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

    const f = makeFlash(g, 0, OY + 0.061 * SCALE, OZ - 0.178 * SCALE, 0.26, 0xffe2b0);
    const eject = new THREE.Object3D(); eject.position.set(0.030, OY + 0.068 * SCALE, OZ - 0.035 * SCALE); g.add(eject);

    return {
      kind: 'p226', name: 'P226', group: g, slideG: slideG, baseG: baseG,
      flashG: f.flashG, flashMat: f.flashMat, flashMat2: f.flashMat2, flashStar: f.flashStar, muzzle: f.muzzle, eject: eject,
      loaded: loaded, lensMat: null, kickBase: OZ, kickDist: 0.030,
      pose: { x: 0.205, y: -0.255, z: -0.60, s: 0.84, sAsp: 0.085, minS: 0.88, maxS: 1.03, xMax: 0.35 }
    };
  }

  /* ============================================================ M870 SHOTGUN */
  function buildShotgun() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.46, metalness: 0.85, envMapIntensity: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x08090b, roughness: 0.52, metalness: 0.8, envMapIntensity: 0.45 });
    const poly = new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.74, metalness: 0.06, envMapIntensity: 0.14 });
    const poly2 = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.62, metalness: 0.05, envMapIntensity: 0.12 });
    const P = makeGloveParts(g);
    const gloveM = P.gloveM, padM = P.padM, sleeveM = P.sleeveM, blob = P.blob, add = P.add;

    // receiver
    add(B(0.060, 0.086, 0.30), steel, 0, 0.034, -0.085);
    add(B(0.064, 0.022, 0.16), dark, 0, 0.084, -0.10);            // top rail / heat shield
    // barrel + magazine tube
    add(CY(0.0135, 0.0135, 0.58, 14), dark, 0, 0.058, -0.44, Math.PI / 2, 0, 0);
    add(CY(0.0125, 0.0125, 0.46, 12), steel, 0, 0.028, -0.38, Math.PI / 2, 0, 0);
    add(B(0.02, 0.036, 0.03), steel, 0, 0.043, -0.685);            // barrel clamp
    add(B(0.014, 0.016, 0.02), steel, 0, 0.078, -0.705);           // front bead sight
    // stock (runs back toward camera)
    add(B(0.052, 0.084, 0.30), poly, 0, 0.006, 0.205, -0.16, 0, 0);
    add(B(0.056, 0.10, 0.05), padM, 0, -0.012, 0.36, -0.16, 0, 0);
    // pistol-grip style wrist
    add(B(0.046, 0.095, 0.056), poly2, 0, -0.028, 0.035, -0.32, 0, 0);
    // trigger guard
    add(B(0.012, 0.012, 0.08), dark, 0, -0.008, -0.005);
    add(B(0.012, 0.03, 0.012), dark, 0, 0.006, -0.045);

    // pump fore-end (slides back on fire)
    const slideG = new THREE.Group(); g.add(slideG);
    const pump = new THREE.Mesh(B(0.058, 0.050, 0.175), poly); pump.position.set(0, 0.008, -0.40); slideG.add(pump);
    for (let i = 0; i < 5; i++) { const rib = new THREE.Mesh(B(0.062, 0.052, 0.012), poly2); rib.position.set(0, 0.008, -0.44 - i * 0.03); slideG.add(rib); }
    // left hand wrapped around the pump
    blob(gloveM, 0.036, 0.036, 0.085, 0.006, -0.028, -0.40, 0.06, 0, 0, slideG);
    blob(gloveM, 0.034, 0.016, 0.07, -0.022, -0.004, -0.40, 0, 0, 0.2, slideG);
    blob(padM, 0.03, 0.026, 0.05, 0.026, -0.036, -0.42, 0, 0, -0.15, slideG);
    add(CY(0.042, 0.05, 0.34, 12), sleeveM, -0.10, -0.14, -0.20, 1.12, -0.34, -0.42);

    // right hand on the grip + forearm out of frame
    blob(gloveM, 0.046, 0.07, 0.058, 0.03, -0.03, 0.05, -0.3, 0, 0.06);
    blob(padM, 0.048, 0.052, 0.05, 0.03, -0.085, 0.085, -0.25, 0, 0.04);
    blob(gloveM, 0.035, 0.018, 0.046, 0.006, -0.012, 0.03, -0.3, 0, 0.1);
    blob(gloveM, 0.036, 0.018, 0.046, 0.006, -0.04, 0.045, -0.3, 0, 0.1);
    blob(padM, 0.018, 0.018, 0.05, 0.006, -0.004, -0.01, -0.2, 0, 0);
    add(CY(0.05, 0.062, 0.38, 12), sleeveM, 0.12, -0.19, 0.25, 0.95, 0.2, 0.3);

    // two spare shells in a side carrier (red hulls)
    const shellM = new THREE.MeshStandardMaterial({ color: 0x8e1d16, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.4 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb9913c, roughness: 0.35, metalness: 0.9, envMapIntensity: 0.9 });
    for (let i = 0; i < 2; i++) {
      add(CY(0.011, 0.011, 0.05, 8), shellM, 0.036, 0.04 - i * 0.032, -0.055, 0.2, 0, 0);
      add(CY(0.012, 0.012, 0.012, 8), brass, 0.036, 0.062 - i * 0.032, -0.055, 0.2, 0, 0);
    }

    const f = makeFlash(g, 0, 0.058, -0.735, 0.44, 0xffd8a0);
    const eject = new THREE.Object3D(); eject.position.set(0.035, 0.07, -0.07); g.add(eject);

    return {
      kind: 'm870', name: 'M870', group: g, slideG: slideG,
      flashG: f.flashG, flashMat: f.flashMat, flashMat2: f.flashMat2, flashStar: f.flashStar, muzzle: f.muzzle, eject: eject,
      loaded: true, lensMat: null, kickBase: 0, kickDist: 0.105,   // pump slides back toward camera (+Z)
      pose: { x: 0.20, y: -0.30, z: -0.52, s: 0.80, sAsp: 0.055, minS: 0.84, maxS: 0.97, xMax: 0.31 }
    };
  }

  /* ================================================================== MP5 SMG */
  function buildSMG() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x0e1013, roughness: 0.47, metalness: 0.85, envMapIntensity: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x07080a, roughness: 0.52, metalness: 0.8, envMapIntensity: 0.42 });
    const poly = new THREE.MeshStandardMaterial({ color: 0x090a0c, roughness: 0.7, metalness: 0.08, envMapIntensity: 0.14 });
    const poly2 = new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 0.56, metalness: 0.05, envMapIntensity: 0.12 });
    const P = makeGloveParts(g);
    const gloveM = P.gloveM, padM = P.padM, sleeveM = P.sleeveM, blob = P.blob, add = P.add;

    // receiver
    add(B(0.050, 0.072, 0.30), steel, 0, 0.032, -0.055);
    add(B(0.052, 0.016, 0.24), dark, 0, 0.074, -0.08);               // top rail
    // handguard with vent ribs
    add(B(0.050, 0.052, 0.17), poly, 0, 0.028, -0.27);
    for (let i = 0; i < 4; i++) add(B(0.054, 0.010, 0.022), poly2, 0, 0.038, -0.22 - i * 0.035);
    // barrel + muzzle device
    add(CY(0.0105, 0.0105, 0.10, 12), dark, 0, 0.032, -0.39, Math.PI / 2, 0, 0);
    add(CY(0.015, 0.015, 0.05, 10), steel, 0, 0.032, -0.445, Math.PI / 2, 0, 0);
    // front sight post + rear ring
    add(B(0.012, 0.032, 0.012), dark, 0, 0.068, -0.36);
    add(new THREE.TorusGeometry(0.014, 0.0035, 6, 12), dark, 0, 0.088, -0.16);
    add(B(0.02, 0.02, 0.03), dark, 0, 0.08, -0.16);
    // curved magazine in front of trigger guard
    const mag = add(B(0.030, 0.19, 0.052), poly2, 0, -0.075, -0.145, 0.24, 0, 0);
    add(B(0.033, 0.02, 0.055), steel, 0, -0.168, -0.168, 0.24, 0, 0);
    // grip + trigger guard + stock
    add(B(0.040, 0.085, 0.046), poly2, 0, -0.026, 0.03, -0.28, 0, 0);
    add(B(0.012, 0.012, 0.07), dark, 0, -0.004, -0.01);
    add(B(0.036, 0.042, 0.17), dark, 0, 0.036, 0.19);
    add(B(0.044, 0.062, 0.03), padM, 0, 0.024, 0.275);

    // bolt carrier (slides back on each shot)
    const slideG = new THREE.Group(); g.add(slideG);
    const bolt = new THREE.Mesh(B(0.02, 0.012, 0.07), steel); bolt.position.set(0.03, 0.052, -0.09); slideG.add(bolt);
    const handle = new THREE.Mesh(B(0.022, 0.018, 0.016), dark); handle.position.set(0.043, 0.056, -0.105); slideG.add(handle);

    // left hand under the handguard
    blob(gloveM, 0.038, 0.032, 0.08, -0.004, -0.012, -0.275, 0.05, 0, 0);
    blob(gloveM, 0.03, 0.016, 0.07, -0.026, 0.016, -0.27, 0, 0, 0.25);
    blob(padM, 0.028, 0.024, 0.05, 0.024, -0.026, -0.29, 0, 0, -0.1);
    add(CY(0.042, 0.052, 0.36, 12), sleeveM, -0.105, -0.135, -0.06, 1.1, -0.42, -0.35);

    // right hand on the grip + sleeve
    blob(gloveM, 0.044, 0.068, 0.056, 0.03, -0.028, 0.04, -0.3, 0, 0.06);
    blob(padM, 0.046, 0.05, 0.05, 0.03, -0.08, 0.075, -0.26, 0, 0.04);
    blob(gloveM, 0.034, 0.017, 0.044, 0.006, -0.01, 0.022, -0.3, 0, 0.1);
    blob(gloveM, 0.035, 0.017, 0.044, 0.006, -0.036, 0.036, -0.3, 0, 0.1);
    blob(padM, 0.018, 0.018, 0.048, 0.006, -0.002, -0.02, -0.2, 0, 0);
    add(CY(0.048, 0.06, 0.38, 12), sleeveM, 0.12, -0.19, 0.24, 0.95, 0.2, 0.3);

    const f = makeFlash(g, 0, 0.032, -0.475, 0.24, 0xffe6b8);
    const eject = new THREE.Object3D(); eject.position.set(0.032, 0.058, -0.06); g.add(eject);

    return {
      kind: 'mp5', name: 'MP5', group: g, slideG: slideG,
      flashG: f.flashG, flashMat: f.flashMat, flashMat2: f.flashMat2, flashStar: f.flashStar, muzzle: f.muzzle, eject: eject,
      loaded: true, lensMat: null, kickBase: 0, kickDist: 0.045,
      pose: { x: 0.195, y: -0.285, z: -0.54, s: 0.80, sAsp: 0.055, minS: 0.84, maxS: 0.95, xMax: 0.31 }
    };
  }

  T.buildGun = function (kind) {
    if (kind === 'm870') return buildShotgun();
    if (kind === 'mp5') return buildSMG();
    return buildPistol();
  };

  /* ============================================================ KNIFE (FP) */
  T.buildKnife = function () {
    const g = new THREE.Group();
    const blade = new THREE.MeshStandardMaterial({ color: 0xd9e4f0, roughness: 0.22, metalness: 1.0, envMapIntensity: 1.6, emissive: 0x3a4a5a, emissiveIntensity: 0.35 });
    const edge = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.15, metalness: 1.0, envMapIntensity: 1.8, emissive: 0x8fa4b8, emissiveIntensity: 0.4 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20242a, roughness: 0.6, metalness: 0.5, envMapIntensity: 0.6 });
    const glove = new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.04 });
    const sleeve = new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.02 });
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
    const glove = new THREE.Mesh(B(0.085, 0.095, 0.1), new THREE.MeshStandardMaterial({ color: 0x060709, roughness: 0.86 })); glove.position.set(0.0, -0.03, 0.02); g.add(glove);
    const sleeve = new THREE.Mesh(B(0.09, 0.09, 0.3), new THREE.MeshStandardMaterial({ color: 0x050608, roughness: 0.94 })); sleeve.position.set(0.05, -0.1, 0.2); g.add(sleeve);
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
