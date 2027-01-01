/* =========================================================================
   BLACKOUT PBR v3.1 — real-time Three.js WebGL rail shooter (PBR + HDRI + Bloom)
   + landscape-first iPhone layout · arcade rush speed · dynamic two-frame zombies
   + 3 selectable weapons (P226 / M870 shotgun / MP5 SMG, auto fire, 1-2-3 keys)
   Poly Haven CC0 1K PBR maps · 1K HDRI IBL · ACESFilmic tone mapping 1.15 ·
   EffectComposer + UnrealBloomPass · glTF service_pistol · photoreal cut-out zombies
   CatmullRom rail camera · 90° corner turn · body-part raycast hitboxes · 4 zones + OMEGA
   + Android/WebView quality modes (HIGH / MOBILE)
   ========================================================================= */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = arr => arr[(Math.random() * arr.length) | 0];
  const easeOutCubic = t => 1 - Math.pow(1 - t, 3);
  const easeOutQuart = t => 1 - Math.pow(1 - t, 4);
  const easeInOutCubic = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const T = window.BO3D;
  const V3 = THREE.Vector3;
  const UP = new V3(0, 1, 0);

  /* ======================================================================
     i18n
     ====================================================================== */
  const STR = {
    ko: {
      docTitle: 'BLACKOUT PBR 3D: 격리구역',
      kicker: '비상 격리 프로토콜 발동', koTitle: '격리구역',
      tag: '통신이 끊긴 지하 연구실. 레일을 따라 전진하며\n변이체를 격리하고 옥상 헬리패드의 OMEGA를 처치하라.',
      start: '작전 개시', chip1: '마우스 · 터치', chip2: '재장전', chip3: '일시정지', chip4: '수류탄', chip5: '칼',
      stHead: '작전 구역', s1: '격리 복도', s2: '코너 · 로비', s3: '바이오 연구실', s4: '옥상 헬리패드',
      best: '최고 기록', foot: 'REAL-TIME PBR 3D RAIL SHOOTER · THREE.JS WEBGL · HDRI + BLOOM · v3.1 · COST 0',
      qLabel: '화질', loading: 'PBR 에셋 로딩 중…', qHigh: 'HIGH', qMobile: 'MOBILE', p226: 'P226 TACTICAL',
      wDesc: { p226: '권총 · 정밀 헤드샷 · 8발', m870: '샷건 · 근접 산탄 · 6발', mp5: 'SMG · 홀드 연사 · 24발' },
      rotTitle: '가로로 돌리면 더 쾌적해요', rotSub: '넓은 시야 · 엄지 버튼 최적화',
      hp: '생명력', score: '점수', bestShort: '최고', hostiles: '적', combo: '콤보', reload: '재장전', reloading: '장전 중',
      bossSub: '약점: 흉부 코어 · 머리', pausedKicker: 'SYSTEM PAUSED', paused: '일시정지', resume: '계속하기', restart: '처음부터 다시', toTitle: '타이틀로',
      failKicker: 'QUARANTINE FAILED', failTitle: '격리 실패', winKicker: 'EXTRACTION COMPLETE', winTitle: '격리 완료',
      kills: '처치', acc: '명중률', heads: '헤드샷', maxCombo: '최대 콤보', bestRec: '최고 기록', retry: '처음부터 다시',
      zoneNames: ['격리 복도', '코너 · 로비', '바이오 연구실', '옥상 헬리패드'],
      zoneTags: ['CORRIDOR', '90° TURN · ATRIUM', 'BIO-LAB', 'HELIPAD · BOSS OMEGA'],
      waveOf: (a, b) => 'WAVE ' + a + '/' + b,
      zoneOf: (a) => 'ZONE 0' + a + '/04',
      waveClear: 'WAVE CLEAR', waveClearSub: '체력 +10 · 수류탄 +1',
      advance: '전진', bossWave: 'BOSS', ing: '진행 중'
    },
    en: {
      docTitle: 'BLACKOUT PBR 3D: Quarantine Zone',
      kicker: 'EMERGENCY QUARANTINE PROTOCOL ACTIVE', koTitle: 'QUARANTINE ZONE',
      tag: 'An underground lab gone dark. Ride the rail, purge the mutants\nand take down OMEGA on the rooftop helipad.',
      start: 'START OPERATION', chip1: 'Mouse · Touch', chip2: 'Reload', chip3: 'Pause', chip4: 'Grenade', chip5: 'Knife',
      stHead: 'ZONES', s1: 'Quarantine Corridor', s2: 'Corner · Atrium', s3: 'Bio-Lab', s4: 'Rooftop Helipad',
      best: 'BEST SCORE', foot: 'REAL-TIME PBR 3D RAIL SHOOTER · THREE.JS WEBGL · HDRI + BLOOM · v3.1 · COST 0',
      qLabel: 'QUALITY', loading: 'LOADING PBR ASSETS…', qHigh: 'HIGH', qMobile: 'MOBILE', p226: 'P226 TACTICAL',
      wDesc: { p226: 'Pistol · headshot · 8 rds', m870: 'Shotgun · close spread · 6 rds', mp5: 'SMG · hold auto · 24 rds' },
      rotTitle: 'Rotate to landscape for the best view', rotSub: 'Wider view · thumb-friendly',
      hp: 'LIFE', score: 'SCORE', bestShort: 'BEST', hostiles: 'HOSTILES', combo: 'COMBO', reload: 'RELOAD', reloading: 'RELOADING',
      bossSub: 'WEAK POINT: CHEST CORE · HEAD', pausedKicker: 'SYSTEM PAUSED', paused: 'PAUSED', resume: 'RESUME', restart: 'RESTART', toTitle: 'TITLE',
      failKicker: 'QUARANTINE FAILED', failTitle: 'QUARANTINE FAILED', winKicker: 'EXTRACTION COMPLETE', winTitle: 'QUARANTINE COMPLETE',
      kills: 'KILLS', acc: 'ACCURACY', heads: 'HEADSHOTS', maxCombo: 'MAX COMBO', bestRec: 'BEST SCORE', retry: 'RESTART',
      zoneNames: ['Quarantine Corridor', 'Corner · Atrium', 'Bio-Lab', 'Rooftop Helipad'],
      zoneTags: ['CORRIDOR', '90° TURN · ATRIUM', 'BIO-LAB', 'HELIPAD · BOSS OMEGA'],
      waveOf: (a, b) => 'WAVE ' + a + '/' + b,
      zoneOf: (a) => 'ZONE 0' + a + '/04',
      waveClear: 'WAVE CLEAR', waveClearSub: 'LIFE +10 · GRENADE +1',
      advance: 'ADVANCING', bossWave: 'BOSS', ing: 'ACTIVE'
    }
  };
  let lang = 'ko';
  const Tt = k => (STR[lang] && STR[lang][k] != null) ? STR[lang][k] : STR.ko[k];

  /* ======================================================================
     Game config
     ====================================================================== */
  // v3.1 selectable weapons (brief: P226 / M870 shotgun / MP5 SMG)
  const WPN = {
    p226: { id: 'p226', name: 'P226', key: '1', label: 'P226 TACTICAL', mag: 8, reloadT: 0.9, fireGap: 0.135, auto: false,
            dmg: 1.0, pellets: 1, spread: 0.003, shake: 0.09, recoil: 1.0, flashT: 0.075, flashMul: 1.0, kickDecay: 18, snd: 'pistol', tracer: true },
    m870: { id: 'm870', name: 'M870', key: '2', label: 'M870 BREACHER', mag: 6, reloadT: 1.5, fireGap: 0.70, auto: false,
            dmg: 0.55, pellets: 5, spread: 0.036, shake: 0.44, recoil: 1.9, flashT: 0.09, flashMul: 1.75, kickDecay: 6.5, snd: 'shotgun', tracer: false },
    mp5:  { id: 'mp5',  name: 'MP5',  key: '3', label: 'MP5 TACTICAL', mag: 24, reloadT: 1.35, fireGap: 0.078, auto: true,
            dmg: 0.6, pellets: 1, spread: 0.010, shake: 0.055, recoil: 0.65, flashT: 0.05, flashMul: 0.85, kickDecay: 26, snd: 'smg', tracer: true }
  };
  const WEAPON_IDS = ['p226', 'm870', 'mp5'];
  const MAG = 8;
  const OZ_SLIDE = 0.012;
  const EYE = 1.68, AIM_NDC = 0.9;
  const KNIFE_CD = 0.55, KNIFE_T = 0.32, NADE_CD = 0.75;
  const BEST_KEY = 'bo3d_best';
  const ENEMY = {
    normal: { hp: 2, speed: 2.0, stop: 1.95, dmg: 8, cd: [1.4, 2.4], tele: 0.65, score: 100, radius: 0.36 },
    runner: { hp: 1, speed: 4.1, stop: 1.65, dmg: 6, cd: [1.0, 1.8], tele: 0.65, score: 150, radius: 0.32 },
    brute: { hp: 4, speed: 1.35, stop: 2.2, dmg: 14, cd: [1.8, 2.8], tele: 0.65, score: 300, radius: 0.5 },
    boss: { hp: 36, speed: 1.8, stop: 4.7, dmg: 18, cd: [1.5, 2.3], tele: 0.8, score: 3000, radius: 1.0, boss: true }
  };
  // s anchors are world [x,z]; resolved to rail distance after world build
  // v3.1: advance speeds ~2x, creep ~2x, spawn gaps ~0.65x and enemy approach ~1.3x (arcade rush)
  const WAVE_DEFS = [
    { zone: 0, s0: [0, 4.5], s1: [0, 1.0], adv: 0.5, creep: 0.30, q: ['normal', 'normal', 'normal'], gap: 0.66, lanes: [-1.55, 0, 1.55], spawnD: 9.0, jit: 1.2 },
    { zone: 0, s0: [0, -9.5], s1: [0, -13.0], adv: 0.55, creep: 0.30, q: ['normal', 'runner', 'normal', 'runner', 'normal'], gap: 0.56, lanes: [-1.55, -0.55, 0.55, 1.55], spawnD: 9.4, jit: 1.5 },
    { zone: 1, s0: [-11, -51], s1: [-14.5, -51], adv: 1.65, creep: 0.30, q: ['normal', 'normal', 'runner', 'normal'], gap: 0.60, lanes: [-4.0, -1.35, 1.35, 4.0], spawnD: 9.4, jit: 1.5 },
    { zone: 1, s0: [-20.5, -51], s1: [-24, -51], adv: 0.6, creep: 0.28, q: ['brute', 'normal', 'runner', 'runner', 'normal'], gap: 0.60, lanes: [-4.1, -1.5, 0, 1.5, 4.1], spawnD: 10, jit: 1.5 },
    { zone: 2, s0: [-34, -51], s1: [-38.5, -51], adv: 0.75, creep: 0.32, q: ['runner', 'normal', 'normal', 'runner'], gap: 0.54, lanes: [-5.0, -2.2, 2.2, 5.0], spawnD: 10, jit: 1.5 },
    { zone: 2, s0: [-50.0, -51], s1: [-54.5, -51], adv: 0.85, creep: 0.30, q: ['brute', 'normal', 'runner', 'brute', 'normal', 'runner'], gap: 0.58, lanes: [-5.0, -2.2, 0, 2.2, 5.0], spawnD: 10.4, jit: 1.5 },
    { zone: 3, s0: [-71, -40.5], s1: [-71, -40.0], adv: 1.5, creep: 0.05, q: ['boss'], gap: 0, lanes: [0], spawnD: 13.5, jit: 0, boss: true }
  ];
  const ZONE_WAVES = [2, 2, 2, 1];
  const ZONE_LIGHT = [
    { emg: 0xff3a22, fog: 0x04060a, dens: 0.036, hemi: 0.10 },
    { emg: 0xff5a22, fog: 0x08080c, dens: 0.026, hemi: 0.36 },
    { emg: 0x28d8e8, fog: 0x040a0c, dens: 0.028, hemi: 0.36 },
    { emg: 0xff8a2e, fog: 0x070c18, dens: 0.017, hemi: 0.56 }
  ];

  /* ======================================================================
     State
     ====================================================================== */
  const S = {
    mode: 'loading', paused: false, phase: 'title', won: false,
    hp: 100, score: 0, best: 0, combo: 0, comboT: 0, maxCombo: 0, kills: 0, headshots: 0,
    shots: 0, hits: 0, ammo: 8, reloadT: 0, autoReloadT: 0, nextShot: 0, recoil: 0, slideKick: 0,
    weapon: 'p226', wAmmo: { p226: 8, m870: 6, mp5: 24 }, switchT: 0, firing: false, pumpT: 0, rotateDismissed: false,
    flashT: 0, muzzleLight: 0, reloadAnim: 0,
    grenades: 3, grenadeCd: 0, throwT: 0,
    knifeCd: 0, knifeT: 0, knifeFxT: 0,
    zone: 0, waveIdx: 0, zoneWave: 0, zoneWaveCount: 2,
    s: 0, prevS: 0, camSpeed: 0, roll: 0, fov: 72, shake: 0, bob: 0, titlePan: 0,
    aimX: 0, aimY: -0.05, aimTx: 0, aimTy: -0.05, hover: null, autoAim: null,
    enemies: [], nextId: 1, tokens: 0, maxTokens: 2,
    wave: null, queues: 0, spawned: 0, spawnT: 0, clearT: 0, pendingWin: false, bannerT: 0,
    time: 0, timeScale: 1, slowmoT: 0, hitFlash: 0, fps: 60, pixelScale: 1, qualityLocked: false,
    quality: 'high', isMobile: false, isAndroid: false, contextLost: false, hdriReady: false, assetsReady: false,
    lastShot: null, hoverPart: null, lang: lang, bossSpawned: false, escorts: [false, false],
    hurtDir: null, titleT: 0, started: false, muted: false, lastHitTime: -9, dead: false, freeze: false, fzArc: 0, fzBoom: -1, fzGlow: 0
  };
  let BEST = 0;
  try { BEST = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { BEST = 0; }
  S.best = BEST;

  /* ======================================================================
     Three.js setup
     ====================================================================== */
  const canvas = $('game');
  let renderer, scene, camera, W, gun, knife, nadeFP, nadeArcs, shells = [], particles, tracer, laser, laserDot, skyStars = null;
  const guns = {};
  let hemi, dirL, emgLight, muzzleLight, boomLight, fillLight, spotLight = null;
  let composer = null, bloomPass = null, gammaPass = null;

  /* quality presets: PC (HIGH) vs Android/Mobile (MOBILE) — v3.1: restrained bloom, sharper output */
  const QUALITY = {
    high:   { dprMax: 2.0, bloomScale: 1.0, bloomStrength: 0.25, bloomRadius: 0.42, bloomThreshold: 0.92, blur: 0, shadow: 1024, shadows: true },
    mobile: { dprMax: 1.5, bloomScale: 0.5, bloomStrength: 0.17, bloomRadius: 0.40, bloomThreshold: 0.93, shadow: 512, shadows: false }
  };
  const hitList = [];
  const raycaster = new THREE.Raycaster();
  raycaster.far = 90;
  const tmpV = new V3(), tmpV2 = new V3(), tmpV3 = new V3(), tmpQ = new THREE.Quaternion(), tmpM = new THREE.Matrix4();
  const AIM2 = new THREE.Vector2();

  const fx = {}; // dom pools

  function detectDevice() {
    const ua = navigator.userAgent || '';
    const android = /Android/i.test(ua);
    const touch = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches) && Math.min(window.screen.width || 999, window.screen.height || 999) < 900;
    return { mobile: android || /iPhone|iPad|iPod|Mobile/i.test(ua) || touch, android: android };
  }
  function detectSoftwareGL() {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { sw: true, name: 'none' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const n = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      return { sw: /swiftshader|llvmpipe|software|basic render/i.test(n), name: n };
    } catch (e) { return { sw: false, name: '' }; }
  }

  function initThree() {
    const DET = detectSoftwareGL();
    S.software = DET.sw; S.gpuName = DET.name;
    const Q = QUALITY[S.quality];
    if (DET.sw) S.pixelScale = 0.75; // software GL: start at slightly reduced internal resolution, MSAA off
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: !DET.sw && S.quality === 'high', powerPreference: 'high-performance', stencil: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.dprMax) * S.pixelScale);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.autoClear = true;
    // ---- filmic PBR pipeline
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = !!Q.shadows && !DET.sw;
    renderer.shadowMap.type = Q.shadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070b);
    camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.06, 220);
    scene.add(camera);

    // ---- real HDRI environment (Poly Haven 1k .hdr -> PMREMGenerator IBL)
    if (T.A && T.A.hdri) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(T.A.hdri);
        scene.environment = envRT.texture;
        T.A.hdri.dispose(); T.A.hdri = null;
        pmrem.dispose();
        S.hdriReady = true;
      } catch (e) { console.warn('HDRI env failed', e); }
    }

    W = T.buildWorld(scene);
    W.focusS = S.s; W.zone = 0;

    // dynamic lights
    hemi = W.hemi; dirL = W.dir;
    emgLight = new THREE.PointLight(0xff3a22, 0.8, 15, 2);
    scene.add(emgLight);
    muzzleLight = new THREE.PointLight(0xffb060, 0, 10, 2);
    camera.add(muzzleLight); muzzleLight.position.set(0.22, -0.14, -0.85);
    boomLight = new THREE.PointLight(0xffa040, 0, 30, 2);
    scene.add(boomLight);
    fillLight = new THREE.PointLight(0xc8dcff, 0.50, 14, 2);
    scene.add(fillLight);

    // first-person weapons (3 selectable: glTF P226, procedural M870, procedural MP5)
    WEAPON_IDS.forEach(function (id) { guns[id] = T.buildGun(id); camera.add(guns[id].group); guns[id].group.visible = false; });
    gun = guns[S.weapon] || guns.p226;
    knife = T.buildKnife(); camera.add(knife.group); camera.add(knife.arc);
    nadeFP = T.buildNadeFP(); camera.add(nadeFP.group);

    // grenade projectiles pool
    nadeArcs = []; for (let i = 0; i < 3; i++) { const n = T.buildNadeProj(); scene.add(n.group); nadeArcs.push({ active: false, group: n.group, glow: n.glow, pos: new V3(), vel: new V3(), fuse: 0, bounces: 0, spin: rnd(3, 8) }); }
    // shell casings pool
    const shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.036, 6);
    const shellMat = new THREE.MeshPhongMaterial({ color: 0xd8b45a, shininess: 120, specular: 0xffffff, emissive: 0x2a1e06 });
    for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(shellGeo, shellMat); m.visible = false; scene.add(m); shells.push({ mesh: m, vel: new V3(), rot: new V3(), life: 0, active: false }); }

    // particle system (additive Points)
    const MAXP = 300;
    const pg = new THREE.BufferGeometry();
    const pos = new Float32Array(MAXP * 3), col = new Float32Array(MAXP * 3);
    for (let i = 0; i < MAXP; i++) { pos[i * 3 + 1] = -999; }
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    particles = new THREE.Points(pg, new THREE.PointsMaterial({ map: T.TEX.tex('glow', 1, 1), size: 0.17, vertexColors: true, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    particles.frustumCulled = false;
    scene.add(particles);
    fx.parts = []; fx.MAXP = MAXP; fx.pIdx = 0;
    for (let i = 0; i < MAXP; i++) fx.parts.push({ life: 0, max: 1, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0, x: 0, y: -999, z: 0, grav: 9, size: 0 });

    // tracer line
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    tracer = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xffe2a8, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false }));
    tracer.frustumCulled = false; tracer.visible = false; scene.add(tracer);
    fx.tracerT = 0;

    // laser sight
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    laser = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xff4433, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending, depthWrite: false }));
    laser.frustumCulled = false; scene.add(laser);
    laserDot = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.TEX.tex('glow', 1, 1), color: 0xff3a24, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    laserDot.scale.set(0.075, 0.075, 1); scene.add(laserDot);

    // explosions pool
    fx.booms = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group(); g.visible = false; scene.add(g);
      const fm1 = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      const fm2 = new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 9), fm1); g.add(s1);
      const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), fm2); g.add(s2);
      const rm = new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 36), rm); ring.rotation.x = -Math.PI / 2; g.add(ring);
      const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.TEX.tex('glow', 1, 1), color: 0xffc060, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
      gl.scale.set(7, 7, 1); g.add(gl);
      fx.booms.push({ active: false, t: 0, dur: 0.62, group: g, s1: s1, s2: s2, ring: ring, gl: gl, fm1: fm1, fm2: fm2, rm: rm });
    }

    // DOM pools
    fx.markers = []; fx.pops = []; fx.popPool = [];
    fx.cross = $('cross'); fx.crossLock = $('cross-lock');

    // speed-lines overlay (injected)
    const sp = document.createElement('div'); sp.id = 'speed';
    sp.style.cssText = 'position:absolute;inset:0;z-index:3;pointer-events:none;opacity:0;background:repeating-conic-gradient(from 0deg at 50% 50%,rgba(255,255,255,0) 0deg,rgba(255,255,255,0) 2.4deg,rgba(210,230,255,.20) 2.9deg,rgba(255,255,255,0) 3.4deg);-webkit-mask-image:radial-gradient(ellipse at center,transparent 34%,#000 78%);mask-image:radial-gradient(ellipse at center,transparent 34%,#000 78%)';
    $('app').appendChild(sp); fx.speed = sp;

    // shadow-casting overhead spotlight that rides with the camera
    spotLight = new THREE.SpotLight(0xcfe0ff, 0.42, 17, 1.0, 0.85, 2.0);
    spotLight.position.set(0, 3.0, 0);
    spotLight.castShadow = renderer.shadowMap.enabled;
    spotLight.shadow.mapSize.set(Q.shadow, Q.shadow);
    spotLight.shadow.camera.near = 0.5; spotLight.shadow.camera.far = 16;
    spotLight.shadow.bias = -0.0016;
    scene.add(spotLight); scene.add(spotLight.target);
    if (!renderer.shadowMap.enabled) { /* light stays, shadows off */ }

    // ---- post processing: RenderPass -> UnrealBloomPass -> gamma/sRGB output
    initComposer();

    window.addEventListener('resize', onResize);
    onResize();
  }

  function initComposer() {
    if (composer) { try { composer.renderTarget1.dispose(); composer.renderTarget2.dispose(); } catch (e) { } }
    const Q = QUALITY[S.quality];
    const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
    composer = new THREE.EffectComposer(renderer, rt);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(256, 256), Q.bloomStrength, Q.bloomRadius, Q.bloomThreshold);
    // mobile: run the bloom chain at half resolution; desktop: full (UnrealBloomPass halves internally)
    const origSetSize = bloomPass.setSize.bind(bloomPass);
    bloomPass.setSize = function (w, h) {
      const k = QUALITY[S.quality].bloomScale;
      const bw = Math.max(2, Math.round(w * k)), bh = Math.max(2, Math.round(h * k));
      bloomPass.actualRes = [bw, bh];           // bloom chain input resolution (mobile = 0.5x)
      bloomPass.resolution.set(bw, bh);
      origSetSize(bw, bh);
    };
    composer.addPass(bloomPass);
    gammaPass = new THREE.ShaderPass(THREE.GammaCorrectionShader);
    composer.addPass(gammaPass);
    composer.setPixelRatio(1); // applyPixelScale drives everything in device pixels
    applyPixelScale();
  }

  function onResize() {
    if (!renderer) return;
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fx.iw = w; fx.ih = h;
    applyPixelScale();
    updateRotateHint();
  }

  /* portrait rotate hint badge (dismissible, never locks orientation) */
  function updateRotateHint() {
    const el = $('rotate-hint'); if (!el) return;
    const portrait = window.innerHeight > window.innerWidth;
    const show = !!S.isMobile && portrait && !S.rotateDismissed && S.mode === 'play';
    el.classList.toggle('hide', !show);
  }

  /* ======================================================================
     Projection helpers / popups / markers
     ====================================================================== */
  function project(v, out) {
    tmpV.copy(v).project(camera);
    out = out || {};
    out.x = (tmpV.x * 0.5 + 0.5) * (fx.iw || window.innerWidth);
    out.y = (-tmpV.y * 0.5 + 0.5) * (fx.ih || window.innerHeight);
    out.behind = tmpV.z > 1;
    return out;
  }
  function popup(worldPos, text, cls, life, rise) {
    let el = fx.popPool.pop();
    if (!el) { el = document.createElement('div'); $('fx3d').appendChild(el); }
    el.className = 'pop ' + (cls || '');
    el.textContent = text; el.style.opacity = '1'; el.style.display = 'block';
    const p = project(worldPos);
    // v3.1: clamp popup centre inside the viewport so HEADSHOT! / COMBO never gets cut off at screen edges
    const iw = fx.iw || window.innerWidth, ih = fx.ih || window.innerHeight;
    const pw = el.offsetWidth || 150, ph = el.offsetHeight || 24;
    const mx = pw * 0.64 + 8, my = ph * 0.72 + 10;
    const px = clamp(p.x + rnd(-14, 14), Math.min(mx, iw * 0.5), Math.max(iw - mx, iw * 0.5));
    const py = clamp(p.y + rnd(-8, 8), Math.min(my, ih * 0.5), Math.max(ih - my, ih * 0.5));
    el.style.transform = 'translate(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px) translate(-50%,-50%) scale(1.15)';
    fx.pops.push({ el: el, x: px, y: py, t: 0, life: life || 0.9, rise: rise || 46 });
  }
  function updatePops(dt) {
    for (let i = fx.pops.length - 1; i >= 0; i--) {
      const p = fx.pops[i];
      p.t += dt; const k = p.t / p.life;
      if (k >= 1) { p.el.style.display = 'none'; fx.popPool.push(p.el); fx.pops.splice(i, 1); continue; }
      p.y -= p.rise * dt * (1 - k * 0.5);
      p.el.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) translate(-50%,-50%) scale(' + (1 + 0.25 * Math.max(0, 0.25 - k) * 4).toFixed(2) + ')';
      p.el.style.opacity = String(Math.min(1, (1 - k) * 1.8));
    }
  }
  function makeMarker(e) {
    const el = document.createElement('div');
    el.className = 'mk' + (e.def.boss ? ' boss' : '');
    el.innerHTML = '<div class="bang">!</div>' + (e.def.boss ? '' : '<div class="hbar"><i></i></div>');
    $('fx3d').appendChild(el);
    const bar = el.querySelector('.hbar i');
    if (bar) bar.style.transform = 'scaleX(' + clamp(e.hp / e.maxHp, 0, 1).toFixed(2) + ')';
    e.marker = el;
    fx.markers.push(e);
  }
  function removeMarker(e) {
    if (e.marker) { e.marker.remove(); e.marker = null; const i = fx.markers.indexOf(e); if (i >= 0) fx.markers.splice(i, 1); }
  }
  function updateMarkers() {
    for (let i = 0; i < fx.markers.length; i++) {
      const e = fx.markers[i];
      if (!e.marker) continue;
      tmpV.copy(e.root.position); tmpV.y += e.def.boss ? 4.9 : (e.type === 'brute' ? 2.85 : 2.2);
      const p = project(tmpV);
      if (p.behind || !e.alive) { e.marker.style.display = 'none'; continue; }
      e.marker.style.display = 'flex';
      e.marker.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) translate(-50%,-100%)';
    }
  }

  /* ======================================================================
     Banner
     ====================================================================== */
  function showBanner(kicker, title, sub, cls, dur) {
    $('bn-kicker').textContent = kicker || '';
    $('bn-title').textContent = title || '';
    $('bn-sub').textContent = sub || '';
    const b = $('banner');
    b.className = 'show' + (cls ? ' ' + cls : '');
    S.bannerT = dur || 1.5;
  }
  function updateBanner(dt) {
    if (S.bannerT > 0) { S.bannerT -= dt; if (S.bannerT <= 0) $('banner').className = ''; }
  }

  /* ======================================================================
     Enemy runtime
     ====================================================================== */
  function fieldEnemies() { return S.enemies.filter(e => e.field && e.alive && !e.title); }

  function spawnEnemy(type, opts) {
    opts = opts || {};
    const def = ENEMY[type];
    const m = T.buildEnemyModel(type);
    scene.add(m.group);
    const fr = W.frameAt(opts.s);
    const pos = new V3().copy(fr.pos).addScaledVector(fr.right, opts.lane || 0);
    m.group.position.copy(pos);
    const e = {
      id: S.nextId++, type: type, def: def, model: m, root: m.group, alive: true, field: true, title: !!opts.title,
      hp: opts.hp != null ? opts.hp : def.hp, maxHp: opts.hp != null ? opts.hp : def.hp,
      state: 'approach', stT: 0, atkCd: rnd(0.6, 1.4), teleT: 0, teleDur: def.tele, atkDone: false,
      lane: opts.lane || 0, walkPhase: rnd(0, 6.28), yaw: 0, dist: 99, moving: false, curSpeed: 0,
      slowT: 0, flash: 0, glow: 0, headSnap: 0, armSnap: 0, push: new V3(), knockT: 0,
      deathT: 0, deathDir: Math.random() < 0.78 ? -1 : 1, marker: null, isBoss: !!def.boss,
      target: opts.target ? opts.target.clone() : pos.clone(), spawnS: opts.s, hot: 0, corePulse: 0
    };
    if (opts.title) {
      e.state = 'idle'; e.atkCd = 999; e.title = true;
    }
    m.hit.forEach(function (hm) { hm.userData.enemy = e; });
    if (!e.title) m.hit.forEach(function (hm) { hitList.push(hm); });
    S.enemies.push(e);
    return e;
  }

  function removeEnemy(e) {
    removeMarker(e);
    const idx = S.enemies.indexOf(e); if (idx >= 0) S.enemies.splice(idx, 1);
    scene.remove(e.root);
  }
  function unlistHits(e) {
    for (let i = hitList.length - 1; i >= 0; i--) { if (hitList[i].userData.enemy === e) hitList.splice(i, 1); }
  }
  function clearEnemies() {
    for (let i = S.enemies.length - 1; i >= 0; i--) removeEnemy(S.enemies[i]);
    S.enemies.length = 0; hitList.length = 0; fx.markers.length = 0; S.tokens = 0;
  }

  const _fwd = new V3(), _right = new V3(), _dir = new V3();
  function angLerp(a, b, t) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }

  function comboMult() { return 1 + Math.min(S.combo, 10) * 0.1; }

  function startTelegraph(e, force) {
    if (!e.alive || e.title) return false;
    if (!force && (S.tokens >= S.maxTokens)) return false;
    e.state = 'telegraph'; e.teleT = 0; e.atkDone = false; e.glow = 0;
    S.tokens++;
    e.holdingToken = true;
    makeMarker(e);
    Sound.play('warn', 0.32);
    return true;
  }
  function releaseToken(e) { if (e.holdingToken) { e.holdingToken = false; S.tokens = Math.max(0, S.tokens - 1); } }
  // token bookkeeping: mark on telegraph start
  const _oldStartTele = startTelegraph;

  function cancelTelegraph(e, reason) {
    if (e.state !== 'telegraph' && !(e.state === 'attack' && !e.atkDone)) return false;
    e.state = 'stagger'; e.stT = 0; e.glow = 0; e.atkDone = true;
    releaseToken(e); removeMarker(e);
    const bonus = Math.round(150 * comboMult());
    S.score += bonus;
    tmpV.copy(e.root.position); tmpV.y += 2.1;
    popup(tmpV, 'CANCEL! +' + bonus, 'info', 1.0, 52);
    Sound.play('cancel');
    S.shake = Math.max(S.shake, 0.08);
    return true;
  }

  function damageEnemy(e, part, unit, point, opts) {
    opts = opts || {};
    if (!e.alive) return;
    let mul = 1, crit = false;
    if (part === 'head') { mul = 2.5; crit = true; }
    else if (part === 'core') { mul = 2.5; crit = true; }
    else if (part === 'arm') { mul = e.isBoss ? 0.6 : 1.0; }
    else if (part === 'leg') { mul = e.isBoss ? 0.5 : 0.8; }
    const dmg = unit * mul;
    e.hp -= dmg; e.flash = 1; e.hot = 0.25;
    const hp = point || tmpV.copy(e.root.position).setY(1.3);

    const inTele = e.state === 'telegraph' || (e.state === 'attack' && !e.atkDone);
    if (part === 'head' || part === 'core') {
      e.headSnap = 1; e.push.addScaledVector(getCamDirFlat(), -0.55);
      burst(hp, e.isBoss ? 16 : 8, { color: part === 'core' ? [1.0, 0.55, 0.2] : [0.55, 0.95, 1.0], speed: 2.6, life: 0.45, grav: 5 });
      burst(hp, 5, { color: [1.0, 0.86, 0.5], speed: 3.4, life: 0.22, grav: 3, spread: 0.07 });
      if (!opts.quiet) S.headshots++;
      S.lastHead = part;
    } else if (part === 'arm') {
      e.armSnap = 1;
      if (!inTele) { releaseToken(e); removeMarker(e); e.glow = 0; e.state = 'stagger'; e.stT = 0; }
    } else if (part === 'leg') {
      e.slowT = 1.6;
    }
    if (inTele && (part === 'head' || part === 'core' || part === 'arm' || opts.cancel)) { e.glow = 0; cancelTelegraph(e, part); }

    // damage number (aggregated by fire() for shotgun pellets)
    if (!opts.quiet) {
      tmpV2.copy(hp); tmpV2.y += 0.12;
      if (crit) popup(tmpV2, part === 'core' ? 'CORE! -' + dmg.toFixed(1) : 'HEADSHOT! -' + dmg.toFixed(1), 'head', 0.95, 60);
      else popup(tmpV2, '-' + (Math.round(dmg * 10) / 10), 'dot', 0.6, 40);
    }

    if (e.hp <= 0.001) killEnemy(e, part, hp);
  }

  function killEnemy(e, part, point) {
    if (!e.alive) return;
    e.alive = false; e.state = 'dead'; e.deathT = 0;
    releaseToken(e); removeMarker(e); unlistHits(e);
    const crit = part === 'head' || part === 'core';
    const base = e.def.score;
    S.combo++; S.comboT = 5.2; if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    const mult = comboMult();
    const add = Math.round(base * mult * (crit ? 1.5 : 1));
    S.score += add; S.kills++;
    tmpV.copy(e.root.position); tmpV.y += (e.def.boss ? 4.6 : (e.type === 'brute' ? 2.7 : 1.95));
    popup(tmpV, '+' + add, 'score', 1.0, 56);
    if (crit) { /* already announced */ } else { Sound.play('boss-hit', 0.32); }
    if (e.def.boss) {
      burst(tmpV2.copy(e.root.position).setY(2.6), 80, { color: [1.0, 0.6, 0.25], speed: 7, life: 1.1, grav: 6, spread: 1.2 });
      burst(tmpV2.copy(e.root.position).setY(2.2), 50, { color: [0.4, 0.95, 1.0], speed: 5, life: 1.3, grav: 3, spread: 1.4 });
      Sound.play('explosion', 0.8); Sound.play('boss-roar', 0.7);
      S.shake = Math.max(S.shake, 0.9); S.slowmoT = 1.5; S.timeScale = 0.32;
      boomLight.position.set(e.root.position.x, 2.6, e.root.position.z); boomLight.intensity = 9;
    } else {
      burst(point || tmpV.copy(e.root.position).setY(1.3), e.type === 'brute' ? 18 : 11, { color: crit ? [0.45, 0.95, 1.0] : [1.0, 0.35, 0.22], speed: 3.2, life: 0.5, grav: 8 });
      if (S.combo >= 3) popup(tmpV, 'x' + mult.toFixed(1) + ' COMBO', 'boss', 0.85, 48);
    }
    e.push.addScaledVector(getCamDirFlat(), e.isBoss ? 0 : -0.9);
  }

  function getCamDirFlat() {
    camera.getWorldDirection(_fwd); _fwd.y = 0; _fwd.normalize(); return _fwd;
  }

  /* ------------------------------------------------------------ raycast aim */
  function raycastAt(nx, ny) {
    AIM2.set(nx, ny);
    raycaster.setFromCamera(AIM2, camera);
    const hits = raycaster.intersectObjects(hitList, false);
    if (!hits.length) return null;
    const first = hits[0], e = first.object.userData.enemy;
    if (!e || !e.alive) return null;
    let part = first.object.userData.hit, point = first.point, dist = first.distance;
    let headBest = null, coreBest = null;
    for (let i = 1; i < hits.length; i++) {
      const h = hits[i], ee = h.object.userData.enemy;
      if (ee !== e) break;
      const hp = h.object.userData.hit;
      if (hp === 'head' && !headBest) headBest = h;
      if (hp === 'core' && !coreBest) coreBest = h;
    }
    const win = e.isBoss ? 1.6 : 0.5;
    if (coreBest && coreBest.distance <= dist + win) { part = 'core'; point = coreBest.point; dist = coreBest.distance; }
    else if (headBest && headBest.distance <= dist + win) { part = 'head'; point = headBest.point; dist = headBest.distance; }
    return { enemy: e, part: part, point: point, dist: dist };
  }
  function raycastAim() { return raycastAt(S.aimX * AIM_NDC, S.aimY * AIM_NDC); }

  function probeWorldAt(nx, ny) {
    // point along aim ray: enemy hit or floor intersection or fixed distance
    AIM2.set(nx, ny);
    raycaster.setFromCamera(AIM2, camera);
    const hits = raycaster.intersectObjects(hitList, false);
    if (hits.length) return { point: hits[0].point.clone(), enemy: hits[0].object.userData.enemy, dist: hits[0].distance };
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    let t = 26;
    if (d.y < -0.01) { const tf = -o.y / d.y; if (tf > 0 && tf < t) t = tf; }
    return { point: new V3().copy(o).addScaledVector(d, t), enemy: null, dist: t };
  }
  function probeWorld() { return probeWorldAt(S.aimX * AIM_NDC, S.aimY * AIM_NDC); }

  /* ======================================================================
     FX: particles / booms / shells
     ====================================================================== */
  function burst(pos, n, o) {
    o = o || {};
    const col = o.color || [1, 0.6, 0.3], sp = o.speed || 3, life = o.life || 0.5, grav = o.grav == null ? 9 : o.grav, spread = o.spread || 0.15;
    for (let i = 0; i < n; i++) {
      const p = fx.parts[fx.pIdx]; fx.pIdx = (fx.pIdx + 1) % fx.MAXP;
      p.x = pos.x + rnd(-spread, spread); p.y = pos.y + rnd(-spread, spread); p.z = pos.z + rnd(-spread, spread);
      const a = Math.random() * Math.PI * 2, el = rnd(0.1, 1.1), s = sp * rnd(0.35, 1.15);
      p.vx = Math.cos(a) * Math.cos(el) * s; p.vy = Math.sin(el) * s + (o.up || 0.8); p.vz = Math.sin(a) * Math.cos(el) * s;
      p.life = life * rnd(0.6, 1.2); p.max = p.life; p.grav = grav;
      p.r = col[0]; p.g = col[1]; p.b = col[2];
    }
  }
  function updateParticles(dt) {
    const pos = particles.geometry.attributes.position.array, col = particles.geometry.attributes.color.array;
    const parts = fx.parts;
    for (let i = 0; i < fx.MAXP; i++) {
      const p = parts[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < 0.03) { p.y = 0.03; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        const k = Math.max(0, p.life / p.max);
        pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z;
        col[i * 3] = p.r * k; col[i * 3 + 1] = p.g * k; col[i * 3 + 2] = p.b * k;
      } else if (pos[i * 3 + 1] > -900) {
        pos[i * 3 + 1] = -999; col[i * 3] = 0; col[i * 3 + 1] = 0; col[i * 3 + 2] = 0;
      }
    }
    particles.geometry.attributes.position.needsUpdate = true;
    particles.geometry.attributes.color.needsUpdate = true;
  }

  function spawnShell() {
    let s = shells.find(x => !x.active); if (!s) return;
    gun.eject.getWorldPosition(tmpV); s.mesh.position.copy(tmpV);
    camera.getWorldDirection(tmpV2);
    tmpV3.crossVectors(tmpV2, UP).normalize(); // right
    s.vel.copy(tmpV3).multiplyScalar(rnd(1.4, 2.0)).addScaledVector(UP, rnd(1.3, 1.9)).addScaledVector(tmpV2, rnd(-0.4, 0.2));
    s.rot.set(rnd(-14, 14), rnd(-14, 14), rnd(-14, 14));
    s.life = 1.3; s.active = true; s.mesh.visible = true;
  }
  function updateShells(dt) {
    for (let i = 0; i < shells.length; i++) {
      const s = shells[i]; if (!s.active) continue;
      s.life -= dt; if (s.life <= 0) { s.active = false; s.mesh.visible = false; continue; }
      s.vel.y -= 13 * dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      if (s.mesh.position.y < 0.02) { s.mesh.position.y = 0.02; s.vel.y *= -0.35; s.vel.x *= 0.5; s.vel.z *= 0.5; }
      s.mesh.rotation.x += s.rot.x * dt; s.mesh.rotation.y += s.rot.y * dt; s.mesh.rotation.z += s.rot.z * dt;
      if (s.life < 0.25) s.mesh.scale.setScalar(Math.max(0.01, s.life / 0.25));
      else s.mesh.scale.setScalar(1);
    }
  }

  function doExplode(pos) {
    let b = fx.booms.find(x => !x.active) || fx.booms[0];
    b.active = true; b.t = 0; b.group.visible = true; b.group.position.copy(pos); b.group.position.y = Math.max(0.15, pos.y);
    boomLight.position.copy(pos); boomLight.position.y += 0.6; boomLight.intensity = 10;
    S.shake = Math.max(S.shake, 0.7);
    Sound.play('explosion', 0.95);
    burst(tmpV.copy(pos).setY(Math.max(pos.y, 0.3)), 46, { color: [1.0, 0.58, 0.22], speed: 8, life: 0.75, grav: 5, spread: 0.4, up: 1.4 });
    burst(tmpV.copy(pos).setY(Math.max(pos.y, 0.3)), 22, { color: [0.45, 0.92, 1.0], speed: 5, life: 0.9, grav: 2, spread: 0.5, up: 1.2 });
    // AoE damage
    const KILL_R = 5.5, CANCEL_R = 7.0;
    for (let i = S.enemies.length - 1; i >= 0; i--) {
      const e = S.enemies[i]; if (!e.alive || e.title) continue;
      const d = Math.hypot(e.root.position.x - pos.x, e.root.position.z - pos.z);
      if (d <= CANCEL_R && (e.state === 'telegraph' || (e.state === 'attack' && !e.atkDone))) cancelTelegraph(e, 'nade');
      if (d <= KILL_R) {
        if (e.type === 'normal' || e.type === 'runner') { e.hp = 0; e.flash = 1; killEnemy(e, 'explosion', tmpV.copy(e.root.position).setY(1.3)); }
        else if (e.type === 'brute') { e.hp -= 3; e.flash = 1; e.push.addScaledVector(tmpV3.copy(e.root.position).sub(pos).setY(0).normalize(), 1.4); popup(tmpV.copy(e.root.position).setY(2.4), '-3.0', 'crit', 0.8); if (e.hp <= 0) killEnemy(e, 'explosion'); }
        else if (e.type === 'boss') { e.hp -= 5; e.flash = 1; popup(tmpV.copy(e.root.position).setY(4.0), '-5.0 BLAST', 'crit', 0.9); S.lastBossBlast = true; if (e.hp <= 0) killEnemy(e, 'explosion'); }
      }
    }
  }
  function updateBooms(dt) {
    for (let i = 0; i < fx.booms.length; i++) {
      const b = fx.booms[i]; if (!b.active) continue;
      b.t += dt; const k = b.t / b.dur; if (k >= 1) { b.active = false; b.group.visible = false; continue; }
      const s = 0.6 + 5.2 * easeOutCubic(Math.min(1, k * 1.4));
      b.s1.scale.setScalar(s * 0.8); b.s2.scale.setScalar(s * 0.55);
      b.fm1.opacity = 0.95 * (1 - k); b.fm2.opacity = 0.95 * (1 - k) * (1 - k);
      b.gl.material.opacity = 0.95 * Math.pow(1 - k, 1.6); b.gl.scale.setScalar(6 + 16 * k);
      b.ring.scale.setScalar(1.5 + 13 * easeOutCubic(k)); b.rm.opacity = 0.85 * (1 - k);
      b.s2.position.y = 0.2 * k;
    }
    boomLight.intensity *= Math.pow(0.02, dt * 2.2); if (boomLight.intensity < 0.02) boomLight.intensity = 0;
  }

  /* ======================================================================
     Weapons
     ====================================================================== */
  function curW() { return WPN[S.weapon] || WPN.p226; }

  function syncWeaponUI() {
    document.querySelectorAll('.w-btn').forEach(function (b) { b.classList.toggle('sel', b.getAttribute('data-w') === S.weapon); });
    document.querySelectorAll('.w-card').forEach(function (b) { b.classList.toggle('sel', b.getAttribute('data-w') === S.weapon); });
    const wn = $('weapon-name'); if (wn) wn.textContent = curW().label;
  }

  function selectWeaponTitle(id) {
    if (!WPN[id]) return false;
    S.weapon = id; gun = guns[id] || gun;
    S.wAmmo[id] = WPN[id].mag; S.ammo = WPN[id].mag;
    S.reloadT = 0; S.switchT = 0; S.recoil = 0; S.slideKick = 0; S.flashT = 0;
    buildPips(); syncWeaponUI(); updateHud();
    return true;
  }

  function switchWeapon(id) {
    if (!WPN[id]) return false;
    if (S.mode === 'title') return selectWeaponTitle(id);
    if (S.mode !== 'play' || S.paused) return false;
    if (id === S.weapon || S.switchT > 0) return false;
    S.wAmmo[S.weapon] = S.ammo;
    S.weapon = id; gun = guns[id];
    S.ammo = S.wAmmo[id] != null ? S.wAmmo[id] : WPN[id].mag;
    S.reloadT = 0; S.autoReloadT = 0; S.autoAim = null;
    S.switchT = 0.26; S.nextShot = Math.max(S.nextShot, S.time + 0.24);
    S.recoil = 0; S.slideKick = 0; S.flashT = 0; S.pumpT = 0;
    buildPips(); syncWeaponUI(); updateHudStatic(); updateHud();
    Sound.play('reload', 0.34, id === 'm870' ? 0.85 : 1.5);
    return true;
  }

  function fire() {
    if (S.mode !== 'play' || S.paused) return false;
    if (S.switchT > 0) return false;
    if (S.reloadT > 0) return false;
    if (S.time < S.nextShot) return false;
    const wp = curW();
    if (S.ammo <= 0) { if (S.autoReloadT <= 0) startReload(); return false; }
    S.nextShot = S.time + wp.fireGap; S.ammo--; S.shots++;
    S.recoil = wp.recoil; S.slideKick = 1; S.flashT = wp.flashT; S.muzzleLight = 1; S.shake = Math.max(S.shake, wp.shake);
    // apply first-frame muzzle visuals immediately (responsive even at low fps)
    gun.flashG.visible = true; gun.flashG.rotation.z = Math.random() * 6.283; gun.flashG.scale.setScalar((0.7 + Math.random() * 0.5) * wp.flashMul);
    gun.flashMat.opacity = 0.95; gun.flashMat2.opacity = 0.95; if (gun.flashStar) gun.flashStar.material.opacity = 0.9;
    muzzleLight.intensity = 1.7 * (wp.snd === 'shotgun' ? 1.6 : 1.0);
    gun.slideG.position.z = gun.kickBase + gun.kickDist;
    Sound.playShot(wp.snd);
    if (wp.snd !== 'shotgun') spawnShell();

    const res = { hit: false, part: null, killed: false, dmg: 0, headshot: false, enemyId: null, pellets: 0, hits: 0, weapon: wp.id };
    const agg = new Map();
    let primary = null;
    for (let p = 0; p < wp.pellets; p++) {
      let ox = 0, oy = 0;
      if (wp.spread > 0) {
        const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * wp.spread;
        ox = Math.cos(a) * rr; oy = Math.sin(a) * rr;
      }
      const nx = clamp(S.aimX * AIM_NDC + ox, -1, 1), ny = clamp(S.aimY * AIM_NDC + oy, -1, 1);
      const r = raycastAt(nx, ny);
      if (r) {
        S.hits++;
        const e = r.enemy;
        const before = e.hp;
        damageEnemy(e, r.part, wp.dmg, r.point, { quiet: true, pellet: true });
        const done = before - Math.max(0, e.hp);
        res.pellets++;
        let a0 = agg.get(e.id);
        if (!a0) { a0 = { enemy: e, dmg: 0, part: r.part, head: false, point: r.point.clone(), killed: false }; agg.set(e.id, a0); }
        a0.dmg += done;
        if (r.part === 'head' || r.part === 'core') { a0.head = true; a0.part = r.part; }
        a0.killed = !e.alive;
        if (!primary || r.part === 'head' || r.part === 'core') primary = { enemy: e, part: r.part, point: r.point.clone(), dist: r.dist, id: e.id };
        burst(r.point, wp.pellets > 1 ? 3 : 2, { color: (r.part === 'head' || r.part === 'core') ? [0.6, 0.95, 1.0] : [1.0, 0.72, 0.42], speed: 2.4, life: 0.22, grav: 6, spread: 0.04 });
      } else if (p === 0 || wp.pellets === 1) {
        const pr = probeWorldAt(nx, ny);
        if (pr.dist < 24) burst(pr.point, wp.pellets > 1 ? 5 : 3, { color: [1.0, 0.8, 0.5], speed: 1.8, life: 0.25, grav: 10, spread: 0.05 });
        if (!primary) primary = { enemy: null, part: null, point: pr.point.clone(), dist: pr.dist, id: null };
      }
    }
    // one aggregated popup per hit enemy
    agg.forEach(function (a) {
      tmpV.copy(a.point); tmpV.y += 0.12;
      if (a.head) popup(tmpV, (a.part === 'core' ? 'CORE! -' : 'HEADSHOT! -') + a.dmg.toFixed(1), 'head', 0.95, 60);
      else popup(tmpV, '-' + (Math.round(a.dmg * 10) / 10), 'dot', 0.6, 40);
    });

    if (primary && primary.enemy) {
      const e = primary.enemy;
      res.hit = true; res.part = primary.part;
      res.headshot = primary.part === 'head' || primary.part === 'core';
      res.enemyId = e.id;
      const a = agg.get(e.id); res.dmg = a ? a.dmg : 0; res.killed = a ? a.killed : !e.alive;
      if (res.headshot) {
        S.headshots++; S.lastHead = primary.part;
        Sound.play('headshot', 0.72);
        if (wp.snd === 'shotgun') { S.hitstop = 0.04; }
        else { S.timeScale = 0.2; S.slowmoT = 0.07; S.hitstop = 0.05; }
      } else {
        Sound.play('boss-hit', wp.snd === 'shotgun' ? 0.5 : (primary.part === 'arm' ? 0.35 : 0.22), rnd(0.9, 1.1));
      }
      S.flashHit = 0.12;
    }

    // tracer / slug streak to the primary point
    if (wp.tracer || wp.snd === 'shotgun') {
      const endPoint = primary ? primary.point.clone() : (S.hoverPoint ? S.hoverPoint.clone() : new V3().copy(camera.position).addScaledVector(getCamDirFlat(), 8));
      const tp = tracer.geometry.attributes.position.array;
      gun.muzzle.getWorldPosition(tmpV);
      tp[0] = tmpV.x; tp[1] = tmpV.y; tp[2] = tmpV.z; tp[3] = endPoint.x; tp[4] = endPoint.y; tp[5] = endPoint.z;
      tracer.geometry.attributes.position.needsUpdate = true; tracer.visible = true;
      fx.tracerT = wp.snd === 'shotgun' ? 0.07 : 0.045;
      tracer.material.opacity = wp.snd === 'shotgun' ? 0.55 : 0.34;
    }

    // shotgun: heavy knockback + staggers everything hit (except the boss)
    if (wp.snd === 'shotgun') {
      const fwd = getCamDirFlat();
      agg.forEach(function (a) {
        const e = a.enemy; if (!e || !e.alive) return;
        e.push.addScaledVector(fwd, e.isBoss ? 0.45 : 2.8);
        if (!e.isBoss) { releaseToken(e); removeMarker(e); e.glow = 0; e.state = 'stagger'; e.stT = 0; e.hitTilt = 1; }
      });
    }

    if (S.ammo <= 0) S.autoReloadT = 0.16;
    S.lastShot = res;
    return true;
  }

  function startReload() {
    if (S.reloadT > 0 || S.switchT > 0 || S.mode !== 'play') return false;
    const wp = curW();
    if (S.ammo >= wp.mag) return false;
    S.reloadT = wp.reloadT; S.reloadAnim = 1;
    Sound.play('reload', 0.6, wp.snd === 'shotgun' ? 0.82 : (wp.snd === 'smg' ? 1.14 : 1.0));
    return true;
  }
  function finishReload() { S.ammo = curW().mag; S.wAmmo[S.weapon] = S.ammo; }

  function useKnife() {
    if (S.mode !== 'play' || S.paused) return false;
    if (S.knifeCd > 0) return false;
    S.knifeCd = KNIFE_CD; S.knifeT = KNIFE_T; S.knifeFxT = 0.3;
    // apply first-frame visual immediately (low-fps friendly)
    knife.group.scale.setScalar(0.86); knife.group.visible = true; knife.group.position.set(0.32, 0.2, -0.78); knife.group.rotation.set(-0.35, 0.5, 0.75);
    knife.arc.visible = true; knife.arcMat.opacity = 0.4; knife.arc.position.set(0.22, 0.1, -1.0); knife.arc.rotation.set(0.05, 0.3, 0.7);
    gun.group.visible = false;
    Sound.play('knife-slash', 0.78, rnd(0.95, 1.06));
    S.shake = Math.max(S.shake, 0.06);
    const camPos = camera.position.clone();
    const fwd = getCamDirFlat().clone();
    let hitCount = 0;
    const list = S.enemies.slice();
    for (let i = 0; i < list.length; i++) {
      const e = list[i]; if (!e.alive || e.title) continue;
      tmpV.copy(e.root.position).sub(camPos); tmpV.y = 0;
      const d = tmpV.length(); if (d < 0.01) continue;
      const dot = tmpV.dot(fwd) / d;
      const reach = e.isBoss ? 5.4 : 3.4;
      if (d <= reach && dot > 0.5) {
        hitCount++;
        tmpV2.copy(e.root.position); tmpV2.y = 1.3 * (e.isBoss ? 2.0 : 1.0); tmpV2.addScaledVector(fwd, -0.3);
        damageEnemy(e, 'torso', 1, tmpV2, { cancel: true, source: 'knife' });
        if (e.alive) {
          e.push.addScaledVector(fwd, e.isBoss ? 0.15 : 2.6);
          if (e.state !== 'stagger' || e.isBoss) { e.state = 'stagger'; e.stT = e.isBoss ? -0.25 : -0.1; }
          popup(tmpV.copy(e.root.position).setY(e.isBoss ? 4.2 : 2.0), 'KNIFE!', 'info', 0.6, 40);
        }
      }
    }
    S.lastKnife = { hit: hitCount };
    return true;
  }

  function throwGrenade() {
    if (S.mode !== 'play' || S.paused) return false;
    if (S.grenades <= 0) { Sound.play('empty', 0.4); popup(tmpV.copy(camera.position).addScaledVector(getCamDirFlat(), 2).setY(1.5), 'NO GRENADE', 'info', 0.7, 30); return false; }
    if (S.grenadeCd > 0) return false;
    S.grenades--; S.grenadeCd = NADE_CD; S.throwT = 0.42;
    Sound.play('grenade-throw', 0.7);
    // ballistic solve toward aim target
    AIM2.set(S.aimX * AIM_NDC, S.aimY * AIM_NDC);
    raycaster.setFromCamera(AIM2, camera);
    const o = raycaster.ray.origin, d = raycaster.ray.direction;
    let tHit = 10.5;
    if (d.y < -0.01) { const tf = -o.y / d.y; if (tf > 0 && tf < 14) tHit = Math.max(3.5, tf); }
    tHit = clamp(tHit, 4, 13);
    const target = new V3().copy(o).addScaledVector(d, tHit); target.y = Math.max(0.12, target.y);
    const fr = W.frameAt(S.s);
    const p0 = new V3().copy(camera.position).addScaledVector(fr.fwd, 0.45).addScaledVector(fr.right, 0.22); p0.y -= 0.1;
    const Tf = clamp(target.distanceTo(p0) / 11, 0.55, 1.05);
    const g = 18;
    const vel = new V3((target.x - p0.x) / Tf, (target.y - p0.y + 0.5 * g * Tf * Tf) / Tf, (target.z - p0.z) / Tf);
    const n = nadeArcs.find(x => !x.active) || nadeArcs[0];
    n.active = true; n.pos.copy(p0); n.vel.copy(vel); n.fuse = 1.15; n.bounces = 0; n.group.visible = true; n.group.position.copy(p0);
    S.lastNade = { x: target.x, y: target.y, z: target.z };
    return true;
  }

  function updateGrenades(dt) {
    for (let i = 0; i < nadeArcs.length; i++) {
      const n = nadeArcs[i]; if (!n.active) continue;
      n.fuse -= dt;
      n.vel.y -= 18 * dt;
      n.pos.addScaledVector(n.vel, dt);
      if (n.pos.y < 0.09) {
        n.pos.y = 0.09;
        if (n.vel.y < 0) { n.vel.y *= -0.38; n.vel.x *= 0.62; n.vel.z *= 0.62; n.bounces++; if (Math.abs(n.vel.y) > 1.2) Sound.play('empty', 0.25, 0.7); }
      }
      n.group.position.copy(n.pos);
      n.group.rotation.x += n.spin * dt; n.group.rotation.z += n.spin * 0.7 * dt;
      n.glow.material.opacity = 0.55 + 0.45 * Math.sin(S.time * 28);
      if (n.fuse <= 0) {
        n.active = false; n.group.visible = false;
        doExplode(n.pos.clone());
      }
    }
  }

  /* ======================================================================
     Player damage / game over / win
     ====================================================================== */
  function hurtPlayer(dmg, fromPos) {
    if (S.mode !== 'play' || S.hp <= 0) return;
    S.hp = Math.max(0, S.hp - dmg); S.hitFlash = 1; S.shake = Math.max(S.shake, 0.5);
    S.combo = 0; S.comboT = 0;
    Sound.play('hurt', 0.66);
    if (fromPos) {
      const p = project(fromPos);
      popup(fromPos, '-' + dmg, 'head', 0.9, 44);
    }
    if (S.hp <= 0) gameOver();
  }

  function gameOver() {
    if (S.mode !== 'play') return;
    S.mode = 'result'; S.won = false; S.dead = true;
    Sound.play('gameover', 0.6); Sound.bgmStop();
    saveBest();
    showResult(false);
  }
  function win() {
    if (S.mode === 'result') return;
    S.mode = 'result'; S.won = true;
    Sound.play('clear', 0.65); Sound.bgmStop();
    saveBest();
    showResult(true);
  }
  function saveBest() {
    if (S.score > S.best) { S.best = S.score; try { localStorage.setItem(BEST_KEY, String(S.best)); } catch (e) { } S.newBest = true; }
    else S.newBest = false;
  }

  /* ======================================================================
     Wave / zone flow
     ====================================================================== */
  function resolveWaveDefs() {
    WAVE_DEFS.forEach(function (d) {
      d.s0s = W.sAt(d.s0[0], d.s0[1]);
      d.s1s = W.sAt(d.s1[0], d.s1[1]);
      if (d.s1s < d.s0s) { const t = d.s0s; d.s0s = d.s1s; d.s1s = t; }
    });
  }
  function zoneLocalIndex(globalIdx) {
    let z = 0, left = globalIdx;
    while (z < ZONE_WAVES.length && left >= ZONE_WAVES[z]) { left -= ZONE_WAVES[z]; z++; }
    return { zone: z, local: left };
  }
  function applyZone(idx) {
    S.zone = idx;
    const zl = ZONE_LIGHT[idx];
    scene.fog.color.setHex(zl.fog); scene.fog.density = zl.dens;
    scene.background.setHex(zl.fog);
    W.hemi.intensity = zl.hemi;
    emgLight.color.setHex(zl.emg);
    emgLight.intensity = idx === 3 ? 1.5 : 1.0;
  }

  function beginWave(idx, opts) {
    opts = opts || {};
    const def = WAVE_DEFS[idx];
    const zi = zoneLocalIndex(idx);
    S.waveIdx = idx; S.zoneWave = zi.local; S.zoneWaveCount = ZONE_WAVES[zi.zone];
    const zoneChanged = S.zone !== zi.zone || opts.forceZoneBanner;
    applyZone(zi.zone);
    S.wave = { def: def, s1: def.s1s, q: def.q.slice(), spawned: 0, spawnT: opts.instant ? 0 : 0.12, creep: def.creep, boss: !!def.boss };
    S.tokens = 0; S.maxTokens = def.boss ? 2 : 2; S.bossSpawned = false; S.escorts = [false, false];
    if (opts.instant) {
      S.s = def.s0s; S.phase = 'combat';
    } else {
      S.phase = 'advance';
      S.adv = { from: S.s, to: def.s0s, dur: def.adv, t: 0 };
    }
    if (zoneChanged || opts.instant) {
      showBanner('ZONE 0' + (zi.zone + 1), Tt('zoneNames')[zi.zone], Tt('zoneTags')[zi.zone], zi.zone === 3 ? 'danger' : '', 1.9);
      Sound.play(zi.zone === 3 ? 'boss-roar' : 'start', zi.zone === 3 ? 0.5 : 0.3);
    } else {
      showBanner('WAVE ' + (zi.local + 1) + '/' + S.zoneWaveCount, Tt('advance'), '', '', 1.0);
    }
    updateHudStatic();
  }

  function endAdvance() {
    S.phase = 'combat'; S.wave.spawnT = 0.05;
  }

  function updateWave(dt) {
    if (S.phase === 'advance') {
      S.adv.t += dt;
      const k = clamp(S.adv.t / S.adv.dur, 0, 1);
      S.s = lerp(S.adv.from, S.adv.to, easeInOutCubic(k));
      S.dashK = Math.sin(Math.PI * k);
      if (k >= 1) { S.dashK = 0; endAdvance(); }
      return;
    }
    if (S.phase === 'combat' && S.wave) {
      const wv = S.wave;
      // camera creep
      if (S.s < wv.s1) S.s = Math.min(wv.s1, S.s + wv.creep * dt);
      // spawn queue
      if (wv.spawned < wv.q.length) {
        wv.spawnT -= dt;
        const alive = fieldEnemies().length;
        const cap = wv.boss ? 3 : 5;
        if (wv.spawnT <= 0 && alive < cap) {
          const type = wv.q[wv.spawned++];
          wv.spawnT = wv.def.gap;
          const lane = type === 'boss' ? 0 : pick(wv.def.lanes);
          const sSp = wv.s1 + wv.def.spawnD + (wv.def.jit ? rnd(-wv.def.jit, wv.def.jit) * 0.5 : 0);
          const frT = W.frameAt(wv.s1 + ENEMY[type].stop);
          const target = new V3().copy(frT.pos).addScaledVector(frT.right, lane);
          const e = spawnEnemy(type, { s: sSp, lane: lane, target: target });
          if (type === 'boss') {
            S.bossSpawned = true; S.maxTokens = 2;
            showBanner('WARNING', 'OMEGA ' + (lang === 'ko' ? '출현' : 'APPROACHING'), lang === 'ko' ? '약점을 노려라 · 흉부 코어 / 머리' : 'AIM FOR THE CORE / HEAD', 'danger', 2.0);
            Sound.play('boss-roar', 0.85);
            $('bossbar').classList.remove('hide');
            S.shake = Math.max(S.shake, 0.35);
          }
        }
      }
      if (wv.boss && S.bossSpawned) {
        const boss = S.enemies.find(e => e.type === 'boss' && e.alive);
        if (boss) {
          const frac = boss.hp / boss.maxHp;
          const th = [0.68, 0.4];
          for (let k = 0; k < 2; k++) {
            if (!S.escorts[k] && frac <= th[k]) {
              S.escorts[k] = true;
              const q = k === 0 ? ['runner', 'runner'] : ['normal', 'runner'];
              q.forEach(function (tt, ii) {
                const lane = (ii === 0 ? -1 : 1) * (2.4 + k * 0.5);
                const frT = W.frameAt(wv.s1 + ENEMY[tt].stop);
                const target = new V3().copy(frT.pos).addScaledVector(frT.right, lane);
                spawnEnemy(tt, { s: wv.s1 + 11.5, lane: lane, target: target });
              });
              popup(tmpV.copy(boss.root.position).setY(4.4), 'ESCORT INBOUND', 'boss', 1.1, 40);
              Sound.play('warn', 0.5);
            }
          }
        }
      }
      // wave cleared?
      const anyAlive = S.enemies.some(e => e.alive && e.field && !e.title);
      if (wv.spawned >= wv.q.length && !anyAlive) {
        onWaveClear();
      }
    } else if (S.phase === 'clear') {
      S.clearT -= dt;
      if (S.clearT <= 0) {
        if (S.pendingWin) { S.pendingWin = false; win(); }
        else beginWave(S.waveIdx + 1);
      }
    }
  }

  function onWaveClear() {
    const last = S.waveIdx >= WAVE_DEFS.length - 1;
    S.phase = 'clear'; S.clearT = last ? 1.45 : 0.75; S.pendingWin = last;
    S.hp = Math.min(100, S.hp + 10); S.grenades = Math.min(5, S.grenades + 1);
    S.score += 300;
    Sound.play('clear', 0.6);
    showBanner(last ? 'QUARANTINE CLEAR' : Tt('waveClear'), last ? (lang === 'ko' ? '격리 완료' : 'AREA SECURED') : '+300', last ? '' : Tt('waveClearSub'), '', last ? 1.7 : 0.8);
    if (last) $('bossbar').classList.add('hide');
  }

  /* ======================================================================
     Run control
     ====================================================================== */
  function spawnTitlePreview() {
    const sT = W.sAt(0, 4.5);
    const defs = [['normal', 7.6, -1.35], ['runner', 9.4, 0.15], ['brute', 11.4, 1.05]];
    defs.forEach(function (d) {
      const fr = W.frameAt(sT + d[1]);
      const target = new V3().copy(fr.pos).addScaledVector(fr.right, d[2]);
      const e = spawnEnemy(d[0], { s: sT + d[1], lane: d[2], target: target, title: true });
      e.restPos = e.root.position.clone();
    });
  }

  function startRun() {
    Sound.unlock();
    if (S.mode === 'play') return;
    clearEnemies();
    S.mode = 'play'; S.paused = false; S.won = false; S.dead = false;
    S.hp = 100; S.score = 0; S.combo = 0; S.comboT = 0; S.maxCombo = 0; S.kills = 0; S.headshots = 0; S.shots = 0; S.hits = 0;
    WEAPON_IDS.forEach(function (id) { S.wAmmo[id] = WPN[id].mag; });
    gun = guns[S.weapon] || gun; S.ammo = curW().mag;
    S.reloadT = 0; S.nextShot = 0; S.autoReloadT = 0; S.grenades = 3; S.grenadeCd = 0; S.knifeCd = 0; S.knifeT = 0;
    S.switchT = 0; S.firing = false; S.pumpT = 0;
    S.time = 0; S.timeScale = 1; S.slowmoT = 0; S.hitstop = 0; S.shake = 0; S.roll = 0; S.hitFlash = 0; S.autoAim = null;
    S.recoil = 0; S.slideKick = 0; S.flashT = 0; S.throwT = 0; S.zone = -1; S.zoneWave = 0;
    S.aimTx = 0; S.aimTy = -0.05; S.aimX = 0; S.aimY = -0.05;
    S.s = Math.min(S.s, W.sAt(0, 4.5) - 1.6); S.prevS = S.s;   // intro roll always travels forward into wave 1
    S.lastShot = null; S.newBest = false; S.bossSpawned = false; S.pendingWin = false;
    $('title').classList.add('hide'); $('result').classList.add('hide'); $('pause').classList.add('hide');
    $('hud').classList.remove('hide'); $('cross').classList.remove('hide'); $('bossbar').classList.add('hide');
    buildPips(); syncWeaponUI();
    Sound.bgmStart(); Sound.bgmSetDuck(false); Sound.play('start', 0.6);
    S.started = true;
    updateRotateHint();
    beginWave(0);
  }

  function toTitle() {
    clearEnemies();
    S.mode = 'title'; S.paused = false; S.phase = 'title'; S.firing = false; S.switchT = 0; S.reloadT = 0;
    $('title').classList.remove('hide'); $('hud').classList.add('hide'); $('cross').classList.add('hide');
    $('pause').classList.add('hide'); $('result').classList.add('hide'); $('bossbar').classList.add('hide');
    $('banner').className = '';
    for (let i = fx.pops.length - 1; i >= 0; i--) { fx.pops[i].el.style.display = 'none'; fx.popPool.push(fx.pops[i].el); }
    fx.pops.length = 0;
    Sound.bgmStop();
    S.s = W.sAt(0, 5.5);
    applyZone(0);
    spawnTitlePreview();
    updateRotateHint();
    updateHud();
  }

  function setPaused(v) {
    if (S.mode !== 'play') return;
    S.paused = !!v;
    if (S.paused) S.firing = false;
    $('pause').classList.toggle('hide', !S.paused);
    if (S.paused) { $('p-note').textContent = Tt('zoneOf')(S.zone + 1) + ' · ' + Tt('zoneNames')[S.zone]; Sound.bgmSetDuck(true); }
    else Sound.bgmSetDuck(false);
  }

  function saveBestOnly() { if (S.score > S.best) { S.best = S.score; try { localStorage.setItem(BEST_KEY, String(S.best)); } catch (e) { } } }

  function showResult(won) {
    $('r-kicker').textContent = Tt(won ? 'winKicker' : 'failKicker');
    $('r-kicker').className = 'm-kicker' + (won ? '' : ' bad');
    $('r-title').textContent = Tt(won ? 'winTitle' : 'failTitle');
    $('r-score').textContent = String(S.score).padStart(6, '0');
    $('r-kills').textContent = String(S.kills);
    $('r-acc').textContent = S.shots ? Math.round(100 * S.hits / S.shots) + '%' : '0%';
    $('r-heads').textContent = String(S.headshots);
    $('r-combo').textContent = 'x' + comboMaxMult();
    $('r-best').textContent = String(S.best).padStart(6, '0') + (S.newBest ? ' ★' : '');
    $('r-kicker').textContent += S.newBest ? ' · NEW BEST' : '';
    $('r-retry-t').textContent = Tt('retry'); $('r-title-t').textContent = Tt('toTitle');
    $('result').classList.remove('hide');
    $('cross').classList.add('hide');
    S.firing = false;
    updateRotateHint();
  }
  function comboMaxMult() { return (1 + Math.min(S.maxCombo, 10) * 0.1).toFixed(1); }

  /* ======================================================================
     Input
     ====================================================================== */
  let dragging = false, firing = false;
  function setAimFromPointer(cx, cy, touch) {
    const w = fx.iw || window.innerWidth, h = fx.ih || window.innerHeight;
    const y = touch ? cy - 26 : cy;
    S.aimTx = clamp((cx / w) * 2 - 1, -1, 1);
    S.aimTy = clamp(-((y / h) * 2 - 1), -1, 1);
  }
  function onPointerDown(e) {
    Sound.unlock();
    if (S.mode !== 'play') return;
    if (S.paused) return;
    if (e.pointerType === 'touch') {
      dragging = true; S.firing = true; firing = true; S.autoAim = null;
      setAimFromPointer(e.clientX, e.clientY, true);
      S.aimX = S.aimTx; S.aimY = S.aimTy;
      fire();
    } else {
      S.autoAim = null;
      if (e.button === 2) startReload();
      else { S.firing = true; firing = true; fire(); }
    }
  }
  function onPointerMove(e) {
    if (S.mode !== 'play' || S.paused) return;
    if (e.pointerType === 'touch') { if (dragging) { S.autoAim = null; setAimFromPointer(e.clientX, e.clientY, true); } return; }
    S.autoAim = null;
    setAimFromPointer(e.clientX, e.clientY, false);
  }
  function onPointerUp() { dragging = false; firing = false; S.firing = false; }

  function onKeyDown(e) {
    const k = e.key.toLowerCase();
    if (S.mode === 'title') {
      if (k === 'enter' || k === ' ') { e.preventDefault(); startRun(); }
      else if (k === '1') selectWeaponTitle('p226'); else if (k === '2') selectWeaponTitle('m870'); else if (k === '3') selectWeaponTitle('mp5');
      return;
    }
    if (k === 'escape') { if (S.mode === 'play') setPaused(!S.paused); return; }
    if (k === 'm') { toggleMute(); return; }
    if (S.mode !== 'play' || S.paused) return;
    if (e.repeat) return;
    if (k === '1') switchWeapon('p226');
    else if (k === '2') switchWeapon('m870');
    else if (k === '3') switchWeapon('mp5');
    else if (k === 'r') startReload();
    else if (k === 'g') throwGrenade();
    else if (k === 'f' || k === 'e') useKnife();
  }

  function toggleMute() {
    S.muted = !S.muted; Sound.setMuted(S.muted);
    document.querySelectorAll('[data-act="mute"]').forEach(b => { b.classList.toggle('off', S.muted); b.textContent = S.muted ? '✕' : '♪'; });
  }

  /* ======================================================================
     Language / static UI
     ====================================================================== */
  function applyLang() {
    document.title = Tt('docTitle');
    $('t-kicker').textContent = Tt('kicker'); $('t-ko').textContent = Tt('koTitle'); $('t-tag').textContent = Tt('tag');
    $('t-start').textContent = Tt('start'); $('t-chip1').textContent = Tt('chip1'); $('t-chip2').textContent = Tt('chip2');
    $('t-chip3').textContent = Tt('chip3'); $('t-chip4').textContent = Tt('chip4'); $('t-chip5').textContent = Tt('chip5');
    $('t-kbd-aim').textContent = lang === 'ko' ? '조준·사격' : 'AIM · FIRE';
    $('t-st-head').textContent = Tt('stHead'); $('t-s1').textContent = Tt('s1'); $('t-s2').textContent = Tt('s2'); $('t-s3').textContent = Tt('s3'); $('t-s4').textContent = Tt('s4');
    $('t-best-lbl').textContent = Tt('best'); $('t-foot').textContent = Tt('foot');
    $('lbl-hp').textContent = Tt('hp'); $('lbl-score').textContent = Tt('score'); $('lbl-best').textContent = Tt('bestShort');
    $('lbl-hostiles').textContent = Tt('hostiles'); $('lbl-combo').textContent = Tt('combo'); $('lbl-boss-sub').textContent = Tt('bossSub');
    $('p-kicker').textContent = Tt('pausedKicker'); $('p-title').textContent = Tt('paused'); $('p-resume-t').textContent = Tt('resume'); $('p-restart-t').textContent = Tt('restart'); $('p-title-t').textContent = Tt('toTitle');
    $('r-l-kills').textContent = Tt('kills'); $('r-l-acc').textContent = Tt('acc'); $('r-l-heads').textContent = Tt('heads'); $('r-l-combo').textContent = Tt('maxCombo'); $('r-l-best').textContent = Tt('bestRec'); $('r-retry-t').textContent = Tt('retry'); $('r-title-t').textContent = Tt('toTitle');
    document.querySelectorAll('[data-act="lang"]').forEach(b => { b.textContent = lang === 'ko' ? 'EN' : 'KO'; });
    const wd = Tt('wDesc');
    if (wd) { $('wd-p226').textContent = wd.p226; $('wd-m870').textContent = wd.m870; $('wd-mp5').textContent = wd.mp5; }
    if ($('rh-title')) { $('rh-title').textContent = Tt('rotTitle'); $('rh-sub').textContent = Tt('rotSub'); }
    syncWeaponUI();
    updateQualityLabel();
    S.lang = lang;
    updateHudStatic();
  }

  /* ======================================================================
     HUD
     ====================================================================== */
  const hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function buildPips() {
    const box = $('ammo-pips'); box.innerHTML = '';
    const wp = curW();
    box.classList.toggle('small', wp.mag > 12);
    for (let i = 0; i < wp.mag; i++) box.appendChild(document.createElement('i'));
    hudCache.pips = -1;
  }
  function updateHudStatic() {
    S.zoneWaveCount = ZONE_WAVES[Math.max(0, S.zone)] || 1;
    setText('hud-sector', Tt('zoneOf')(Math.max(0, S.zone) + 1));
    setText('hud-sector-name', Tt('zoneNames')[Math.max(0, S.zone)]);
    if (S.wave && S.wave.def.boss) setText('hud-wave', Tt('bossWave'));
    else setText('hud-wave', Tt('waveOf')(S.zoneWave + 1, S.zoneWaveCount));
    setText('hud-best', String(S.best).padStart(6, '0'));
    setText('t-best', String(S.best).padStart(6, '0'));
  }
  function updateHud() {
    setText('hud-hp-num', String(Math.ceil(S.hp)));
    const fill = clamp(S.hp / 100, 0, 1);
    if (hudCache.hpFill !== fill) { hudCache.hpFill = fill; $('hud-hp-fill').style.transform = 'scaleX(' + fill.toFixed(3) + ')'; $('hp-bar').classList.toggle('low', S.hp <= 35); }
    setText('hud-score', String(S.score).padStart(6, '0'));
    setText('hud-best', String(Math.max(S.best, S.score)).padStart(6, '0'));
    let alive = 0, queued = 0;
    if (S.wave) { queued = Math.max(0, S.wave.q.length - S.wave.spawned); }
    for (let i = 0; i < S.enemies.length; i++) if (S.enemies[i].alive && S.enemies[i].field && !S.enemies[i].title) alive++;
    setText('hud-hostiles', String(alive + queued));
    // combo
    const cb = $('hud-combo');
    if (S.combo >= 2 && S.comboT > 0) {
      cb.classList.add('on');
      setText('hud-combo-x', 'x' + comboMult().toFixed(1)); setText('hud-combo-n', String(S.combo));
    } else cb.classList.remove('on');
    // ammo
    const wp = curW();
    setText('hud-ammo', String(S.ammo));
    setText('hud-mag', '/ ' + wp.mag);
    $('ammo-num').classList.toggle('low', S.ammo <= Math.max(1, Math.ceil(wp.mag * 0.25)));
    if (hudCache.pips !== S.ammo) { hudCache.pips = S.ammo; const pips = $('ammo-pips').children; for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('spent', i >= S.ammo); }
    // reload button
    const rb = $('btn-reload');
    if (S.reloadT > 0) { rb.classList.add('reloading'); rb.classList.remove('ready'); setText('lbl-reload', Tt('reloading')); rb.style.setProperty('--p', clamp(1 - S.reloadT / wp.reloadT, 0, 1).toFixed(3)); }
    else { rb.classList.remove('reloading'); rb.classList.toggle('ready', S.ammo === 0); setText('lbl-reload', Tt('reload')); }
    // grenade
    setText('hud-nade-count', String(S.grenades));
    $('btn-nade').classList.toggle('empty', S.grenades <= 0);
    $('btn-nade').classList.toggle('cooling', S.grenadeCd > 0);
    $('btn-nade').style.setProperty('--p', S.grenadeCd > 0 ? (1 - S.grenadeCd / NADE_CD).toFixed(3) : '0');
    // knife
    $('btn-knife').classList.toggle('cooling', S.knifeCd > 0);
    $('btn-knife').style.setProperty('--p', S.knifeCd > 0 ? (1 - S.knifeCd / KNIFE_CD).toFixed(3) : '0');
    $('btn-knife').classList.toggle('slashing', S.knifeT > 0);
    // crosshair
    const cr = fx.cross;
    if (cr) {
      const px = (S.aimX * AIM_NDC * 0.5 + 0.5) * (fx.iw || window.innerWidth);
      const py = (-S.aimY * AIM_NDC * 0.5 + 0.5) * (fx.ih || window.innerHeight);
      cr.style.left = px.toFixed(1) + 'px'; cr.style.top = py.toFixed(1) + 'px';
      const part = S.hover ? S.hover.part : null;
      cr.classList.toggle('on-head', part === 'head' || part === 'core');
      cr.classList.toggle('on-body', part === 'torso');
      cr.classList.toggle('on-arm', part === 'arm');
      cr.classList.toggle('on-leg', part === 'leg');
      cr.classList.toggle('hit', S.flashHit > 0);
      cr.classList.toggle('reloading', S.reloadT > 0);
      if (part === 'core') setText('cross-lock', lang === 'ko' ? '약점 코어' : 'WEAK CORE');
      else setText('cross-lock', 'HEADSHOT');
    }
    // boss bar
    const boss = S.enemies.find(e => e.isBoss && e.alive && e.field);
    if (boss) {
      $('bossbar').classList.remove('hide');
      $('boss-fill').style.transform = 'scaleX(' + clamp(boss.hp / boss.maxHp, 0, 1).toFixed(3) + ')';
      $('boss-fill').classList.toggle('hurt', boss.hot > 0);
    } else if (!S.bossSpawned) $('bossbar').classList.add('hide');
    // vignette
    $('vig').style.opacity = String(clamp(S.hitFlash * 0.9 + (S.hp <= 30 ? 0.22 + 0.1 * Math.sin(S.time * 5) : 0), 0, 1));
    // speed lines
    if (fx.speed) {
      const rush = clamp((S.camSpeed - 0.9) / 5.0, 0, 1) + Math.max(0, S.dashK || 0);
      fx.speed.style.opacity = String(clamp(rush * 0.85, 0, 0.95));
    }
  }

  /* ======================================================================
     Camera
     ====================================================================== */
  const camPos = new V3(), camDir = new V3();
  function updateCamera(dt) {
    const fr = W.frameAt(S.s);
    // aim smoothing
    const ak = 1 - Math.exp(-dt * 18);
    S.aimX += (S.aimTx - S.aimX) * ak; S.aimY += (S.aimTy - S.aimY) * ak;

    // movement speed & bob
    const ds = S.s - S.prevS; S.prevS = S.s;
    const spd = dt > 0 ? Math.abs(ds) / dt : 0;
    S.camSpeed = spd;
    const moving = spd > 0.05;
    S.bob += dt * (moving ? clamp(spd, 0.1, 6.5) * 5.0 : 1.1);
    const bobAmp = moving ? clamp(0.022 + spd * 0.011, 0, 0.075) : 0.006;

    camPos.copy(fr.pos);
    camPos.y = EYE;
    // lean into aim (HotD style camera shift) + strafe bob
    camPos.addScaledVector(fr.right, S.aimX * 0.16 + Math.sin(S.bob) * bobAmp * 0.7);
    camPos.y += Math.sin(S.bob * 2) * bobAmp + S.aimY * 0.07;
    camPos.addScaledVector(fr.fwd, Math.sin(S.bob * 2 + 1) * bobAmp * 0.5);

    // shake
    if (S.shake > 0.001) {
      camPos.x += rnd(-1, 1) * S.shake * 0.09; camPos.y += rnd(-1, 1) * S.shake * 0.07; camPos.z += rnd(-1, 1) * S.shake * 0.05;
    }
    // look direction: rail tangent + aim yaw/pitch + title pan
    const yaw = S.aimX * 0.30 + (S.mode === 'title' ? Math.sin(S.titleT * 0.23) * 0.16 : 0);
    const pitch = S.aimY * 0.20 + (S.mode === 'title' ? Math.sin(S.titleT * 0.17) * 0.03 : 0);
    camDir.copy(fr.fwd).multiplyScalar(Math.cos(yaw)).addScaledVector(fr.right, Math.sin(yaw));
    camDir.y = Math.sin(pitch);
    camDir.normalize();
    camera.position.copy(camPos);
    camera.lookAt(tmpV.copy(camPos).add(camDir));

    // roll: corner bank + aim tilt
    const curv = W.curvAt(S.s);
    let rollT = clamp(-curv * Math.min(spd, 14) * 0.085, -0.14, 0.14) - S.aimX * 0.05;
    if (S.phase === 'advance' && S.adv) rollT += clamp(-curv * 2.0 * Math.sin(Math.PI * clamp(S.adv.t / S.adv.dur, 0, 1)), -0.12, 0.12);
    S.roll += (rollT - S.roll) * (1 - Math.exp(-dt * 6.5));
    if (S.shake > 0.001) camera.rotateZ(S.roll + rnd(-1, 1) * S.shake * 0.03); else camera.rotateZ(S.roll);

    // FOV: wider vertical FOV on portrait phones so the corridor still fits horizontally
    // v3.1: speed FOV punch (+6..9°) while rushing the rail / corner
    const baseF = camera.aspect < 0.75 ? 86 : (camera.aspect < 1.2 ? 76 : 60);
    const advK = (S.phase === 'advance' && S.adv) ? Math.sin(Math.PI * clamp(S.adv.t / S.adv.dur, 0, 1)) : 0;
    const rush = clamp((spd - 0.35) * 1.7, 0, 1);
    const fovAdd = S.mode === 'play' ? Math.max(advK * 9, rush * 7) : 0;
    const fovT = baseF + fovAdd;
    if (Math.abs(camera.fov - fovT) > 0.05) { camera.fov += (fovT - camera.fov) * (1 - Math.exp(-dt * 8)); camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  /* ======================================================================
     Weapons visuals & per-frame updates
     ====================================================================== */
  function updateWeapons(dt) {
    // recoil / slide / muzzle flash decay (clamped so the flash is always visible for >= 2 frames even at low fps)
    const dv = Math.min(dt, 0.034);
    const wp = curW();
    S.recoil *= Math.exp(-dv * 11); if (S.recoil < 0.002) S.recoil = 0;
    S.slideKick *= Math.exp(-dv * wp.kickDecay); if (S.slideKick < 0.002) S.slideKick = 0;
    if (S.switchT > 0) S.switchT = Math.max(0, S.switchT - dt);
    if (S.flashT > 0) S.flashT -= dv;
    S.muzzleLight *= Math.exp(-dv * 15); if (S.muzzleLight < 0.01) S.muzzleLight = 0;
    muzzleLight.intensity = S.muzzleLight * 1.7;
    if (S.grenadeCd > 0) S.grenadeCd = Math.max(0, S.grenadeCd - dt);
    if (S.knifeCd > 0) S.knifeCd = Math.max(0, S.knifeCd - dt);
    if (S.autoReloadT > 0) { S.autoReloadT -= dt; if (S.autoReloadT <= 0 && S.ammo <= 0) startReload(); }
    if (S.reloadT > 0) {
      S.reloadT -= dt; if (S.reloadT <= 0) { S.reloadT = 0; finishReload(); }
    }
    if (S.throwT > 0) S.throwT -= dt;
    if (S.knifeT > 0) S.knifeT -= dt;
    if (S.knifeFxT > 0) S.knifeFxT -= dt;
    if (fx.tracerT > 0) { fx.tracerT -= dt; if (fx.tracerT <= 0) tracer.visible = false; }
    if (S.flashHit > 0) S.flashHit -= dt;
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }

    // ---- first-person weapon pose: look at aim in camera space (per-weapon pose table)
    const bobX = Math.sin(S.bob) * 0.008, bobY = Math.abs(Math.sin(S.bob * 2)) * 0.006;
    const rl = S.reloadT > 0 ? Math.sin(Math.PI * clamp(1 - S.reloadT / wp.reloadT, 0, 1)) : 0;
    const th = S.throwT > 0 ? Math.sin(Math.PI * clamp(1 - S.throwT / 0.42, 0, 1)) : 0;
    const kn = S.knifeT > 0 ? Math.sin(Math.PI * clamp(1 - S.knifeT / KNIFE_T, 0, 1)) : 0;
    const sw = S.switchT > 0 ? S.switchT / 0.26 : 0;
    const asp = camera.aspect;
    const pose = gun.pose || { x: 0.205, y: -0.255, z: -0.60, s: 0.84, sAsp: 0.10, minS: 0.88, maxS: 1.1, xMax: 0.37 };
    const gxBase = clamp(pose.x * asp, 0.085, pose.xMax || 0.37);
    const gs = clamp(pose.s + pose.sAsp * asp, pose.minS, pose.maxS);
    const gx = gxBase + bobX + S.aimX * 0.115 * clamp(asp / 1.78, 0.4, 1.1);
    const gy = pose.y + bobY + S.aimY * 0.055 - rl * 0.17 - th * 0.32 - kn * 0.3 - S.recoil * (wp.snd === 'shotgun' ? 0.035 : 0.012) - sw * 0.26;
    const gz = pose.z + S.recoil * (wp.snd === 'shotgun' ? 0.11 : 0.075);
    gun.group.scale.setScalar(gs);
    gun.group.position.set(gx, gy, gz);
    const tf = Math.tan(camera.fov * Math.PI / 360);
    tmpV.set(S.aimX * AIM_NDC * tf * asp * 2.6 * 0.62, S.aimY * AIM_NDC * tf * 2.6 * 0.72 - 0.02, -2.6);
    tmpM.lookAt(gun.group.position, tmpV, UP);
    tmpQ.setFromRotationMatrix(tmpM);
    gun.group.quaternion.slerp(tmpQ, 1 - Math.exp(-dt * 16));
    gun.group.rotateZ(-S.aimX * 0.1 + rl * 0.5);
    gun.group.rotateX(S.recoil * 0.22 - rl * 0.35 - sw * 0.5);
    gun.group.rotateY(rl * 0.55 + th * 0.5);
    const showGun = S.mode === 'play' && th < 0.85 && kn < 0.8;
    WEAPON_IDS.forEach(function (id) { const gg = guns[id]; if (gg) gg.group.visible = showGun && gg === gun; });
    gun.slideG.position.z = gun.kickBase + S.slideKick * gun.kickDist;
    gun.flashG.visible = S.flashT > 0 && S.mode === 'play';
    if (gun.flashG.visible) {
      const fk = clamp(S.flashT / 0.06, 0, 1);
      gun.flashG.rotation.z = Math.random() * 6.283;
      gun.flashG.scale.setScalar((0.7 + Math.random() * 0.5 + fk * 0.25) * wp.flashMul);
      gun.flashMat.opacity = 0.95 * fk; gun.flashMat2.opacity = 0.95 * fk;
      if (gun.flashStar) gun.flashStar.material.opacity = 0.9 * fk;
    }

    // ---- knife swing
    if (S.knifeT > 0) {
      const k = easeOutCubic(clamp(1 - S.knifeT / KNIFE_T, 0, 1));
      knife.group.visible = true;
      knife.group.scale.setScalar(0.86);
      knife.group.position.set(lerp(0.32, -0.3, k), lerp(0.2, -0.18, k) + 0.05 * Math.sin(k * Math.PI), -0.78 - 0.1 * Math.sin(k * Math.PI));
      knife.group.rotation.set(-0.35 + 0.35 * Math.sin(k * Math.PI), 0.5 - 1.3 * k, 0.75 - 1.9 * k);
    } else knife.group.visible = false;
    const afx = S.knifeFxT > 0 ? easeOutCubic(clamp(1 - S.knifeFxT / 0.3, 0, 1)) : 1;
    knife.arc.visible = S.knifeFxT > 0;
    if (knife.arc.visible) {
      knife.arc.position.set(lerp(0.24, -0.22, afx), lerp(0.12, -0.12, afx), -1.0);
      knife.arc.rotation.set(0.05, lerp(0.35, -0.35, afx), lerp(0.9, -1.05, afx));
      knife.arc.scale.setScalar(0.74 + 0.2 * afx);
      knife.arcMat.opacity = Math.sin(Math.PI * afx) * 0.72;
    }

    // ---- grenade FP throw
    if (S.throwT > 0) {
      const k = easeOutCubic(clamp(1 - S.throwT / 0.42, 0, 1));
      nadeFP.group.visible = k < 0.8;
      nadeFP.group.position.set(lerp(0.3, 0.05, k), lerp(-0.36, 0.12, Math.sin(k * Math.PI)) - 0.1, -0.55 - 0.3 * k);
      nadeFP.group.rotation.set(lerp(-0.4, -1.2, k), lerp(0.3, -0.2, k), lerp(-0.3, 0.4, k));
    } else nadeFP.group.visible = false;

    // ---- laser sight & world probe (hover)
    if (S.mode === 'play' && !S.paused) {
      const pr = probeWorld();
      S.probe = pr;
      const hp = S.hover = pr.enemy && pr.enemy.alive ? { part: null, enemy: pr.enemy } : null;
      const r = raycastAim();
      S.hover = r ? { part: r.part, enemyId: r.enemy.id } : null;
      S.hoverPoint = r ? r.point : pr.point;
      gun.muzzle.getWorldPosition(tmpV);
      const lp = laser.geometry.attributes.position.array;
      const end = S.hoverPoint;
      lp[0] = tmpV.x; lp[1] = tmpV.y; lp[2] = tmpV.z; lp[3] = end.x; lp[4] = end.y; lp[5] = end.z;
      laser.geometry.attributes.position.needsUpdate = true;
      laser.material.opacity = 0.2 + 0.14 * Math.sin(S.time * 30);
      laserDot.position.copy(end);
      laserDot.visible = true; laser.visible = true;
    } else { laser.visible = false; laserDot.visible = false; S.hover = null; }
  }

  /* ======================================================================
     Enemy updates
     ====================================================================== */
  const _eDir = new V3();
  function updateEnemies(dt) {
    const list = S.enemies;
    for (let i = list.length - 1; i >= 0; i--) {
      const e = list[i], m = e.model, def = e.def;
      // remove finished corpses
      if (!e.alive) {
        e.deathT += dt;
        const t = Math.min(1, e.deathT / 0.55);
        const k = easeOutCubic(t);
        m.body.rotation.x = -e.deathDir * 1.46 * k;
        m.body.position.y = -0.05 * k;
        m.body.position.z = -0.22 * k;
        m.eyeGlow.material.opacity *= Math.exp(-dt * 6);
        if (m.coreGlow) m.coreGlow.material.opacity *= Math.exp(-dt * 6);
        e.root.position.addScaledVector(e.push, dt);
        e.push.multiplyScalar(Math.exp(-dt * 4));
        if (e.deathT > 1.5) removeEnemy(e);
        continue;
      }
      if (e.title) {
        _eDir.copy(camera.position).sub(e.root.position); _eDir.y = 0;
        e.yaw = Math.atan2(_eDir.x, _eDir.z); e.root.rotation.y = e.yaw;
        e.walkPhase += dt * 2.2; e.curSpeed = 1.0;
        animateEnemy(e, dt, 0);
        continue;
      }

      // dec timers
      if (e.hot > 0) e.hot -= dt;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 9);
      if (e.headSnap > 0) e.headSnap = Math.max(0, e.headSnap - dt * 5);
      if (e.armSnap > 0) e.armSnap = Math.max(0, e.armSnap - dt * 6);
      if (e.slowT > 0) e.slowT -= dt;

      // distances to camera (planar)
      _eDir.copy(camera.position).sub(e.root.position); _eDir.y = 0;
      e.dist = _eDir.length();
      // face camera
      const wantYaw = Math.atan2(_eDir.x, _eDir.z);
      e.yaw = angLerp(e.yaw, wantYaw, Math.min(1, dt * 7));
      e.root.rotation.y = e.yaw;

      // push velocity
      if (e.push.lengthSq() > 0.0004) { e.root.position.addScaledVector(e.push, dt); e.push.multiplyScalar(Math.exp(-dt * 5.5)); }
      else e.push.set(0, 0, 0);

      const slowMul = e.slowT > 0 ? 0.45 : 1;
      e.curSpeed = 0;

      if (e.state === 'approach') {
        _eDir.copy(e.target).sub(e.root.position); _eDir.y = 0;
        const d = _eDir.length();
        if (d > 0.06) {
          const sp = def.speed * slowMul;
          _eDir.multiplyScalar(1 / d);
          const step = Math.min(d, sp * dt);
          e.root.position.addScaledVector(_eDir, step);
          e.curSpeed = sp; e.moving = true; e.walkPhase += dt * sp * 3.1 / Math.sqrt(m.group.scale.y);
        } else { e.moving = false; e.state = 'idle'; }
        e.atkCd -= dt;
      } else if (e.state === 'idle') {
        e.atkCd -= dt;
        // drift back to target if knocked
        _eDir.copy(e.target).sub(e.root.position); _eDir.y = 0;
        const d = _eDir.length();
        if (d > 0.5) e.state = 'approach';
        else if (e.atkCd <= 0 && S.phase === 'combat' && S.tokens < S.maxTokens) {
          if (!startTelegraph(e)) e.atkCd = 0.25;
        }
        // tiny idle sway
        e.walkPhase += dt * 0.8;
      } else if (e.state === 'telegraph') {
        e.teleT += dt;
        e.glow = clamp(e.teleT / e.teleDur, 0, 1);
        e.curSpeed = 0;
        if (e.teleT >= e.teleDur) { e.state = 'attack'; e.stT = 0; e.atkDone = false; e.glow = 1; }
      } else if (e.state === 'attack') {
        e.stT += dt;
        e.glow = Math.max(0, 1 - e.stT * 3);
        if (!e.atkDone && e.stT >= 0.15) {
          e.atkDone = true;
          // hit if still in range
          if (e.dist <= def.stop + 1.1) { tmpV2.copy(e.root.position).setY(1.9 * e.root.scale.y); hurtPlayer(def.dmg, tmpV2.clone()); }
          // claw slash FX at the enemy's hands
          tmpV.copy(e.root.position).addScaledVector(_eDir, 0.55).setY(1.25 * e.root.scale.y);
          burst(tmpV, 7, { color: [1.0, 0.32, 0.22], speed: 2.2, life: 0.28, grav: 2, spread: 0.25 });
        }
        if (e.stT >= 0.42) {
          releaseToken(e); removeMarker(e);
          e.state = 'approach'; e.atkCd = rnd(def.cd[0], def.cd[1]); e.teleT = 0;
        }
      } else if (e.state === 'stagger') {
        e.stT += dt; e.glow = 0;
        if (e.stT >= 0.6) { e.state = 'approach'; e.atkCd = Math.max(e.atkCd, 0.4); }
      }

      animateEnemy(e, dt, e.curSpeed);
    }
  }

  function animateEnemy(e, dt, spd) {
    // v3.0: photoreal sprite actors animate themselves (lean / lunge / stagger / flash / glow)
    const m = e.model;
    if (!m) return;
    if (m.animate) m.animate(e, dt, S.time);
  }

  /* ======================================================================
     QA debug hooks
     ====================================================================== */
  function debugJump(zone, local) {
    let idx = 0; for (let z = 0; z < zone; z++) idx += ZONE_WAVES[z]; idx += (local || 0);
    clearEnemies();
    for (let i = fx.booms.length - 1; i >= 0; i--) { fx.booms[i].active = false; fx.booms[i].group.visible = false; }
    nadeArcs.forEach(n => { n.active = false; n.group.visible = false; });
    S.mode = 'play'; S.paused = false; S.done = false; S.won = false;
    $('title').classList.add('hide'); $('result').classList.add('hide'); $('pause').classList.add('hide');
    $('hud').classList.remove('hide'); $('cross').classList.remove('hide'); $('bossbar').classList.add('hide');
    if (S.zone !== zone) S.zone = -1;
    S.s = WAVE_DEFS[idx].s0s; S.prevS = S.s; S.autoAim = null;
    S.dashK = 0; S.flashT = 0; S.knifeT = 0; S.throwT = 0; S.reloadT = 0; S.knifeCd = 0; S.grenadeCd = 0;
    S.timeScale = 1; S.slowmoT = 0; S.hitstop = 0; S.shake = 0; S.hitFlash = 0; S.hp = 100; S.ammo = curW().mag; S.wAmmo[S.weapon] = S.ammo;
    S.switchT = 0; S.firing = false; S.reloadT = 0;
    S.recoil = 0; S.slideKick = 0; S.muzzleLight = 0; S.time = 0.01; S.nextShot = 0;
    buildPips(); syncWeaponUI();
    Sound.bgmStart();
    beginWave(idx, { instant: true, forceZoneBanner: false });
    S.s = WAVE_DEFS[idx].s0s; S.prevS = S.s;
    if (S.zone !== zone) applyZone(zone);
    S.zone = zone; updateHudStatic();
  }

  const api = {
    S: S,
    get W() { return W; },
    get camera() { return camera; },
    get renderer() { return renderer; },
    get scene() { return scene; },
    get gun() { return gun; },
    get knifeObj() { return knife; },
    get nadeFPObj() { return nadeFP; },
    get WAIT() { return WAVE_DEFS; },
    start: function () { startRun(); },
    toTitle: toTitle,
    pause: function (v) { setPaused(v); },
    freeze: function (v) { S.freeze = !!v; },
    armFreezeArc: function (v) { S.fzArc = v; },
    armFreezeBoom: function (t) { S.fzBoom = t; },
    armFreezeGlow: function (v) { S.fzGlow = v; },
    setAim: function (x, y, instant) { S.autoAim = null; S.aimTx = clamp(x, -1, 1); S.aimTy = clamp(y, -1, 1); if (instant) { S.aimX = S.aimTx; S.aimY = S.aimTy; } },
    fire: fire,
    reload: startReload,
    switchWeapon: switchWeapon,
    enemyCfg: function () { const o = {}; Object.keys(ENEMY).forEach(function (k) { o[k] = { speed: ENEMY[k].speed, hp: ENEMY[k].hp, stop: ENEMY[k].stop, tele: ENEMY[k].tele, dmg: ENEMY[k].dmg }; }); return o; },
    weaponCfg: function () { const o = {}; WEAPON_IDS.forEach(function (k) { const w = WPN[k]; o[k] = { mag: w.mag, fireGap: w.fireGap, auto: w.auto, dmg: w.dmg, pellets: w.pellets, reloadT: w.reloadT, snd: w.snd }; }); return o; },
    weaponInfo: function () {
      const wp = curW();
      return {
        id: S.weapon, name: wp.name, label: wp.label, mag: wp.mag, ammo: S.ammo, auto: wp.auto, pellets: wp.pellets, dmg: wp.dmg, fireGap: wp.fireGap,
        reloading: S.reloadT > 0, reloadT: +S.reloadT.toFixed(2), switchT: +S.switchT.toFixed(2), firing: S.firing,
        gunKind: gun && gun.kind, gunVisible: !!(gun && gun.group.visible), slideZ: gun ? +gun.slideG.position.z.toFixed(4) : 0, kickBase: gun ? gun.kickBase : 0,
        wAmmo: Object.assign({}, S.wAmmo), built: Object.keys(guns), hudName: $('weapon-name') ? $('weapon-name').textContent : '',
        hudMag: $('hud-mag') ? $('hud-mag').textContent : '', pips: $('ammo-pips') ? $('ammo-pips').children.length : 0
      };
    },
    knife: useKnife,
    grenade: throwGrenade,
    explodeAt: function (x, y, z) { doExplode(new V3(x, y, z)); },
    setGrenades: function (n) { S.grenades = n; },
    setHp: function (n) { S.hp = n; },
    setTime: function (n) { S.time = n; S.nextShot = 0; },
    jump: debugJump,
    killAll: function () { S.enemies.filter(e => e.alive && e.field && !e.title).forEach(function (e) { e.hp = 0; killEnemy(e, 'torso', tmpV.copy(e.root.position).setY(1.4)); }); },
    clearWave: function () { if (S.wave) S.wave.spawned = S.wave.q.length; api.killAll(); },
    spawnDummy: function (type, dist, lane) {
      const fr = W.frameAt(S.s + (dist || 2.5));
      const p = new V3().copy(fr.pos).addScaledVector(fr.right, lane || 0);
      const e = spawnEnemy(type || 'normal', { s: S.s + (dist || 2.5), lane: lane || 0, target: p });
      e.state = 'idle'; e.atkCd = 999; e.target.copy(p);
      return e.id;
    },
    killId: function (id) { const e = S.enemies.find(x => x.id === id && x.alive); if (!e) return false; e.hp = 0; killEnemy(e, 'torso', tmpV.copy(e.root.position).setY(1.4)); return true; },
    forceTelegraphId: function (id) { const e = S.enemies.find(x => x.id === id && x.alive); if (!e) return false; e.atkCd = 0; e.state = 'idle'; return startTelegraph(e, true); },
    sandbox: function () { fieldEnemies().forEach(function (e) { releaseToken(e); removeMarker(e); e.state = 'idle'; e.stT = 0; e.atkCd = 999; e.glow = 0; e.atkDone = true; e.teleT = 0; e.push.set(0, 0, 0); }); S.tokens = 0; },
    kill: function (i) { const e = fieldEnemies()[i]; if (e) { e.hp = 0; killEnemy(e, 'torso'); } },
    forceTelegraph: function (i) { const e = fieldEnemies()[i]; if (!e) return false; e.atkCd = 0; e.state = 'idle'; return startTelegraph(e, true); },
    placeAt: function (i, dist, lane) {
      const e = fieldEnemies()[i]; if (!e) return false;
      const fr = W.frameAt(S.s + dist);
      const p = new V3().copy(fr.pos).addScaledVector(fr.right, lane == null ? e.lane : lane);
      e.root.position.copy(p); e.target.copy(p); e.lane = lane == null ? e.lane : lane;
      e.state = 'idle'; e.atkCd = 999; e.push.set(0, 0, 0);
      return true;
    },
    /** auto-track an enemy part: converges aim every frame until cleared */
    aimAtPart: function (i, part) {
      const e = fieldEnemies()[i]; if (!e) return null;
      const mesh = e.model.hit.find(m => m.userData.hit === part);
      if (!mesh) return null;
      S.autoAim = { id: e.id, part: part };
      S.aimTx = S.aimX; S.aimTy = S.aimY;
      return { id: e.id, type: e.type };
    },
    aimAtId: function (id, part) {
      const e = S.enemies.find(x => x.id === id && x.alive); if (!e) return null;
      const mesh = e.model.hit.find(m => m.userData.hit === part); if (!mesh) return null;
      S.autoAim = { id: id, part: part }; return { id: id, type: e.type };
    },
    clearAutoAim: function () { S.autoAim = null; },
    snapAimToPart: function (id, part) {
      const e = S.enemies.find(x => x.id === id && x.alive); if (!e) return false;
      const mesh = e.model.hit.find(m => m.userData.hit === part); if (!mesh) return false;
      mesh.getWorldPosition(tmpV); tmpV2.copy(tmpV).project(camera);
      if (tmpV2.z >= 1) return false;
      S.autoAim = null;
      S.aimX = clamp(tmpV2.x / AIM_NDC, -1, 1); S.aimY = clamp(tmpV2.y / AIM_NDC, -1, 1);
      S.aimTx = S.aimX; S.aimTy = S.aimY;
      return true;
    },
    partWorld: function (i, part) {
      const e = fieldEnemies()[i]; if (!e) return null;
      const mesh = e.model.hit.find(m => m.userData.hit === part); if (!mesh) return null;
      mesh.getWorldPosition(tmpV); return { x: tmpV.x, y: tmpV.y, z: tmpV.z };
    },
    bossWorld: function () { const e = S.enemies.find(x => x.isBoss); if (!e) return null; e.root.getWorldPosition(tmpV); return { x: tmpV.x, y: tmpV.y, z: tmpV.z }; },
    stateInfo: function () {
      if (!renderer) return { mode: S.mode, paused: S.paused, phase: S.phase, loading: true, enemies: [], boss: null, hp: S.hp, score: S.score, ammo: S.ammo, reloading: false, won: S.won };
      const fe = fieldEnemies();
      return {
        mode: S.mode, paused: S.paused, phase: S.phase, won: S.won, time: +S.time.toFixed(2),
        hp: Math.round(S.hp), score: S.score, best: S.best, combo: S.combo, maxCombo: S.maxCombo,
        kills: S.kills, headshots: S.headshots, shots: S.shots, hits: S.hits,
        ammo: S.ammo, mag: curW().mag, weapon: S.weapon, reloading: S.reloadT > 0, reloadT: +S.reloadT.toFixed(2), switchT: +S.switchT.toFixed(2), wAmmo: Object.assign({}, S.wAmmo),
        grenades: S.grenades, grenadeCd: +S.grenadeCd.toFixed(2), knifeCd: +S.knifeCd.toFixed(2),
        zone: S.zone, waveIdx: S.waveIdx, zoneWave: S.zoneWave, zoneWaveCount: S.zoneWaveCount,
        s: +S.s.toFixed(2), tokens: S.tokens, banner: S.bannerT > 0,
        enemies: fe.map(function (e) {
          e.root.getWorldPosition(tmpV);
          return { id: e.id, type: e.type, alive: e.alive, hp: +e.hp.toFixed(2), maxHp: e.maxHp, state: e.state, x: +tmpV.x.toFixed(2), z: +tmpV.z.toFixed(2), dist: +e.dist.toFixed(2), lane: e.lane, teleging: e.state === 'telegraph', glow: +e.glow.toFixed(2), flash: +e.flash.toFixed(2), slow: e.slowT > 0 };
        }),
        boss: (function () { const b = S.enemies.find(x => x.isBoss); return b ? { alive: b.alive, hp: +b.hp.toFixed(2), maxHp: b.maxHp, state: b.state, dist: +b.dist.toFixed(2), glow: +b.glow.toFixed(2) } : null; })(),
        hover: S.hover ? { part: S.hover.part, id: S.hover.enemyId } : null,
        lastShot: S.lastShot, lastKnife: S.lastKnife || null, lastNade: S.lastNade || null,
        fps: +S.fps.toFixed(1), pixelScale: +S.pixelScale.toFixed(2), calls: renderer ? renderer.info.render.calls : 0, tris: renderer ? renderer.info.render.triangles : 0, software: !!S.software, gpu: S.gpuName || '',
        quality: S.quality, composer: !!composer, hdri: S.hdriReady, contextLost: S.contextLost,
        lang: lang, muted: S.muted, best0: BEST,
        crossClass: $('cross').className, crossText: $('cross-lock').textContent,
        bossbarHidden: $('bossbar').classList.contains('hide'),
        resultShown: !$('result').classList.contains('hide'), pauseShown: !$('pause').classList.contains('hide')
      };
    },
    camInfo: function () {
      const fr = W.frameAt(S.s);
      const hdeg = Math.atan2(fr.fwd.x, -fr.fwd.z) * 180 / Math.PI;
      camera.getWorldDirection(tmpV);
      return {
        s: +S.s.toFixed(2), x: +camera.position.x.toFixed(2), y: +camera.position.y.toFixed(2), z: +camera.position.z.toFixed(2),
        headingDeg: +hdeg.toFixed(1), dirX: +tmpV.x.toFixed(3), dirY: +tmpV.y.toFixed(3), dirZ: +tmpV.z.toFixed(3),
        fov: +camera.fov.toFixed(2), roll: +S.roll.toFixed(3), speed: +S.camSpeed.toFixed(2), curv: +W.curvAt(S.s).toFixed(3),
        aimX: +S.aimX.toFixed(3), aimY: +S.aimY.toFixed(3), railLen: +W.L.toFixed(1), phase: S.phase
      };
    },
    gunInfo: function () {
      gun.group.updateMatrixWorld(true);
      const q = gun.group.quaternion;
      const d = new V3(0, 0, -1).applyQuaternion(q);
      gun.muzzle.getWorldPosition(tmpV);
      tmpV2.copy(tmpV).project(camera);
      return {
        yawDeg: +(Math.atan2(d.x, -d.z) * 180 / Math.PI).toFixed(2), pitchDeg: +(Math.asin(clamp(d.y, -1, 1)) * 180 / Math.PI).toFixed(2),
        dirX: +d.x.toFixed(3), dirY: +d.y.toFixed(3), dirZ: +d.z.toFixed(3),
        recoil: +S.recoil.toFixed(3), slideZ: +gun.slideG.position.z.toFixed(4), flashOn: gun.flashG.visible,
        muzzleLight: +muzzleLight.intensity.toFixed(2), muzzleNDCx: +tmpV2.x.toFixed(3), muzzleNDCy: +tmpV2.y.toFixed(3),
        gunPos: [+gun.group.position.x.toFixed(3), +gun.group.position.y.toFixed(3), +gun.group.position.z.toFixed(3)],
        laserVisible: laser.visible, knifeVisible: knife.group.visible, arcVisible: knife.arc.visible, arcOpacity: +knife.arcMat.opacity.toFixed(2),
        nadeFPVisible: nadeFP.group.visible, tracerVisible: tracer.visible
      };
    },
    nadeInfo: function () { return nadeArcs.filter(n => n.active).map(n => ({ x: +n.pos.x.toFixed(2), y: +n.pos.y.toFixed(2), z: +n.pos.z.toFixed(2), vy: +n.vel.y.toFixed(2), fuse: +n.fuse.toFixed(2), bounces: n.bounces })); },
    boomsActive: function () { return fx.booms.filter(b => b.active).length; },
    particlesAlive: function () { return fx.parts.filter(p => p.life > 0).length; },
    partScreen: function (i, part) {
      const p = api.partWorld(i, part); if (!p) return null;
      return project(new V3(p.x, p.y, p.z));
    },
    /** project world point to screen px */
    project: function (x, y, z) { return project(new V3(x, y, z)); },
    lockQuality: function (scale) { S.pixelScale = scale || 1; S.qualityLocked = true; applyPixelScale(); },
    unlockQuality: function () { S.qualityLocked = false; },
    forceWin: function () { win(); },
    hurt: function (n) { hurtPlayer(n); },
    lang: function (l) { lang = l === 'en' ? 'en' : 'ko'; applyLang(); },
    audioStats: function () { return Sound.stats(); },
    textures: function () { return Object.keys(T.TEX.canvases); },
    setQuality: function (q) { setQuality(q); return S.quality; },
    qualityInfo: function () {
      const A = T.A || {};
      return {
        quality: S.quality, isMobile: S.isMobile, isAndroid: S.isAndroid, software: !!S.software,
        dpr: renderer ? renderer.getPixelRatio() : 0,
        dprMax: QUALITY[S.quality].dprMax, pixelScale: +S.pixelScale.toFixed(2),
        shadows: renderer ? renderer.shadowMap.enabled : false,
        shadowType: renderer ? renderer.shadowMap.type : 0, shadowMapSize: spotLight ? spotLight.shadow.mapSize.x : 0,
        composer: !!composer, passes: composer ? composer.passes.length : 0,
        bloom: bloomPass ? { strength: bloomPass.strength, radius: bloomPass.radius, threshold: bloomPass.threshold, res: [bloomPass.resolution.x, bloomPass.resolution.y], strengthEnum: 1 } : null,
        bloomRes: bloomPass && bloomPass.actualRes ? bloomPass.actualRes.slice() : null,
        toneMapping: renderer ? renderer.toneMapping : 0, exposure: renderer ? renderer.toneMappingExposure : 0,
        outputEncoding: renderer ? renderer.outputEncoding : 0, envMap: !!(scene && scene.environment), hdri: S.hdriReady,
        hdrRenderTarget: !!(composer && composer.renderTarget1 && composer.renderTarget1.texture.type === THREE.HalfFloatType),
        assets: S.assetStats || null, failed: (A.stats && A.stats.failed) ? A.stats.failed : [],
        loaded: { pbrSets: A.pbrs ? Object.keys(A.pbrs).length : 0, models: A.gltf ? Object.keys(A.gltf).length : 0, sprites: A.sprites ? Object.keys(A.sprites).length : 0 },
        gunLoaded: !!(gun && gun.loaded), gunParts: !!(gun && gun.baseG && gun.baseG.children.length >= 3),
        enemySpriteOk: !!(T.A && T.A.sprites && T.A.sprites.enemy_normal), spriteMatStandard: !!(T.TEX && true),
        canvasLost: S.contextLost
      };
    },
    sceneCounts: function () {
      let meshes = 0, sprites = 0, lights = 0, pointLights = 0, tris = 0;
      scene.traverse(function (o) {
        if (o.isMesh) { meshes++; const g = o.geometry; if (g && g.index) tris += g.index.count / 3; else if (g && g.attributes.position) tris += g.attributes.position.count / 3; }
        if (o.isSprite) sprites++;
        if (o.isLight) { lights++; if (o.isPointLight) pointLights++; }
      });
      return { meshes: meshes, sprites: sprites, lights: lights, pointLights: pointLights, tris: Math.round(tris) };
    }
  };
  window.__BLACKOUT = api;

  /* ======================================================================
     Quality control (PC HIGH / Android MOBILE)
     ====================================================================== */
  function updateQualityLabel() {
    const label = S.quality === 'mobile' ? Tt('qMobile') : Tt('qHigh');
    document.querySelectorAll('[data-act="quality"]').forEach(function (b) {
      b.textContent = label;
      b.setAttribute('title', Tt('qLabel') + ': ' + label);
      b.classList.toggle('q-mobile', S.quality === 'mobile');
    });
    try { document.body.dataset.quality = S.quality; } catch (e) { }
  }
  function setQuality(q) {
    q = q === 'mobile' ? 'mobile' : 'high';
    const prev = S.quality;
    S.quality = q;
    if (q !== prev) { try { localStorage.setItem('bo3pbr_quality', q); } catch (e) { } }
    if (!renderer) { updateQualityLabel(); return; }
    const Q = QUALITY[q];
    renderer.shadowMap.enabled = !!Q.shadows && !S.software;
    renderer.shadowMap.type = Q.shadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (spotLight) {
      spotLight.castShadow = renderer.shadowMap.enabled;
      spotLight.shadow.mapSize.set(Q.shadow, Q.shadow);
      if (spotLight.shadow.map) { spotLight.shadow.map.dispose(); spotLight.shadow.map = null; }
    }
    if (bloomPass) { bloomPass.strength = Q.bloomStrength; bloomPass.radius = Q.bloomRadius; bloomPass.threshold = Q.bloomThreshold; }
    if (fillLight) fillLight.visible = q === 'high';
    if (emgLight) emgLight.visible = q === 'high';
    scene.traverse(function (o) {
      if (!o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      ms.forEach(function (m) { m.needsUpdate = true; });
    });
    applyPixelScale();
    updateQualityLabel();
  }

  function applyPixelScale() {
    if (!renderer) return;
    const Q = QUALITY[S.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, Q.dprMax) * S.pixelScale;
    renderer.setPixelRatio(dpr);
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (composer) { composer.setPixelRatio(dpr); composer.setSize(window.innerWidth, window.innerHeight); }
  }

  /* ======================================================================
     Main loop
     ====================================================================== */
  let lastT = 0, fpsAcc = 0, fpsN = 0, adaptAcc = 0, adaptN = 0, adaptUp = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastT) lastT = now;
    let dtRaw = (now - lastT) / 1000; lastT = now;
    if (dtRaw <= 0) dtRaw = 0.001;
    // fps on real frame interval
    fpsAcc += dtRaw; fpsN++;
    if (fpsAcc >= 0.5) { S.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
    let dtReal = dtRaw > 0.1 ? 0.1 : dtRaw;
    // adaptive resolution
    if (!S.qualityLocked && S.mode === 'play') {
      adaptAcc += dtReal; adaptN++;
      if (adaptAcc >= 1.0) {
        const avg = adaptAcc / adaptN; adaptAcc = 0; adaptN = 0;
        if (avg > 0.042 && S.pixelScale > 0.7) { S.pixelScale = Math.max(0.7, S.pixelScale * 0.88); adaptUp = 0; applyPixelScale(); }
        else if (avg < 0.024) { adaptUp++; if (adaptUp >= 3 && S.pixelScale < 1) { S.pixelScale = Math.min(1, S.pixelScale * 1.08); adaptUp = 0; applyPixelScale(); } }
        else adaptUp = 0;
      }
    }
    tick(dtReal);
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  function tick(dtReal) {
    const mode = S.mode;
    if (mode === 'loading') return;

    if (mode === 'title') {
      S.titleT += dtReal;
      S.time += dtReal;
      updateTitle(dtReal);
      W.focusS = S.s; W.zone = 0;
      if (spotLight) { const frs = W.frameAt(S.s); spotLight.position.set(frs.pos.x + frs.fwd.x * 2.6, 3.05, frs.pos.z + frs.fwd.z * 2.6); spotLight.target.position.set(frs.pos.x + frs.fwd.x * 2.0, 0, frs.pos.z + frs.fwd.z * 2.0); spotLight.target.updateMatrixWorld(); }
      W.update(S.time, dtReal);
      updateEnemies(dtReal);
      updateParticles(dtReal);
      updateShells(dtReal);
      updateBooms(dtReal);
      updatePops(dtReal);
      updateCamera(dtReal);
      updateWeapons(0);
      // hide weapon on title
      WEAPON_IDS.forEach(function (id) { if (guns[id]) guns[id].group.visible = false; });
      knife.arc.visible = false;
      updateHud();
      return;
    }

    if (S.paused || S.freeze) {
      updateCamera(0);
      return;
    }

    // hitstop / slowmo timers run on REAL time
    if (S.hitstop > 0) S.hitstop -= dtReal;
    if (S.slowmoT > 0) { S.slowmoT -= dtReal; if (S.slowmoT <= 0) S.timeScale = 1; }
    // global time scale (slowmo / hitstop)
    let dt = dtReal * S.timeScale;
    if (S.hitstop > 0) dt *= 0.12;
    if (mode === 'result') {
      S.time += dtReal * 0.4;
      W.focusS = S.s; W.zone = S.zone;
      W.update(S.time, dtReal);
      updateEnemies(dtReal * 0.5);
      updateParticles(dtReal * 0.5); updateShells(dtReal * 0.5); updateBooms(dtReal * 0.5); updatePops(dtReal);
      updateCamera(dtReal * 0.35);
      updateWeapons(dtReal * 0.2);
      updateHud();
      return;
    }

    S.time += dt;
    if (S.hitFlash > 0) S.hitFlash = Math.max(0, S.hitFlash - dtReal * 2.6);
    if (S.shake > 0) S.shake = Math.max(0, S.shake - dtReal * 2.2);

    // autoAim tracking (QA / test hook)
    if (S.autoAim) {
      const e = S.enemies.find(x => x.id === S.autoAim.id && x.alive);
      if (!e) S.autoAim = null;
      else {
        const mesh = e.model.hit.find(m => m.userData.hit === S.autoAim.part);
        if (!mesh) S.autoAim = null;
        else {
          mesh.getWorldPosition(tmpV); tmpV2.copy(tmpV).project(camera);
          if (tmpV2.z < 1) {
            S.aimTx = clamp(tmpV2.x / AIM_NDC, -1, 1); S.aimTy = clamp(tmpV2.y / AIM_NDC, -1, 1);
            S.aimX = S.aimTx; S.aimY = S.aimTy;
          }
        }
      }
    }

    updateWave(dt);
    updateCamera(dt);
    // auto-fire weapons (MP5): keep firing while the pointer/touch is held
    if (S.firing && curW().auto) fire();
    updateWeapons(dt);
    updateEnemies(dt);
    updateGrenades(dt);
    updateBooms(dt);
    updateParticles(dt);
    updateShells(dt);
    updatePops(dt);
    updateMarkers();
    updateBanner(dtReal);

    // emergency light follows camera ahead
    const fr = W.frameAt(S.s);
    tmpV.copy(fr.pos).addScaledVector(fr.fwd, 3.2).addScaledVector(fr.right, 1.4); tmpV.y = 2.5;
    emgLight.position.copy(tmpV);
    const zl = ZONE_LIGHT[S.zone] || ZONE_LIGHT[0];
    const blink = 0.55 + 0.45 * Math.pow(Math.max(0, Math.sin(S.time * 3.1 + 0.6)), 2) * (Math.sin(S.time * 17.3) > -0.85 ? 1 : 0.25);
    emgLight.intensity = (S.zone === 3 ? 1.1 : 0.5) * blink;
    dirL.intensity = S.zone === 3 ? 0.42 : 0.22;
    hemi.intensity = S.zone === 3 ? 0.56 : (ZONE_LIGHT[S.zone] || ZONE_LIGHT[0]).hemi;
    tmpV.copy(fr.pos).addScaledVector(fr.fwd, 1.4); tmpV.y = 1.6; fillLight.position.copy(tmpV);
    if (spotLight) {
      spotLight.position.set(fr.pos.x + fr.fwd.x * 2.6, 3.05, fr.pos.z + fr.fwd.z * 2.6);
      spotLight.target.position.set(fr.pos.x + fr.fwd.x * 2.0, 0, fr.pos.z + fr.fwd.z * 2.0);
      spotLight.target.updateMatrixWorld();
    }

    W.focusS = S.s; W.zone = S.zone;
    W.update(S.time, dt);
    updateHud();
    // QA freeze hooks: stop the very frame a visual peak is reached
    if (S.fzArc > 0 && S.knifeFxT > 0 && knife.arcMat.opacity >= S.fzArc) { S.fzArc = 0; S.freeze = true; }
    if (S.fzBoom >= 0) { for (let i = 0; i < fx.booms.length; i++) { const b = fx.booms[i]; if (b.active && b.t >= S.fzBoom) { S.fzBoom = -1; S.freeze = true; break; } } }
    if (S.fzGlow > 0 && S.enemies.some(e => e.alive && e.glow >= S.fzGlow)) { S.fzGlow = 0; S.freeze = true; }
  }

  function updateTitle(dt) {
    // slow cinematic drift on the rail in the corridor
    const base = W.sAt(0, 4.2);
    S.s = base + Math.sin(S.titleT * 0.16) * 1.8;
    S.prevS = S.s;
    S.aimX = Math.sin(S.titleT * 0.23) * 0.28; S.aimY = 0.02 + Math.sin(S.titleT * 0.31) * 0.06;
    // preview enemies stay put and shamble in place
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i]; if (!e.title) continue;
      if (e.restPos) e.root.position.copy(e.restPos);
      e.state = 'idle'; e.glow = 0; e.flash = 0;
      e.curSpeed = 1.2;
    }
    const fr = W.frameAt(S.s);
    tmpV.copy(fr.pos).addScaledVector(fr.fwd, 3.2).addScaledVector(fr.right, 1.4); tmpV.y = 2.5;
    emgLight.position.copy(tmpV);
    tmpV.copy(fr.pos).addScaledVector(fr.fwd, 1.4); tmpV.y = 1.6; fillLight.position.copy(tmpV);
    emgLight.intensity = 0.9 * (0.6 + 0.4 * Math.sin(S.time * 2.2) * Math.sin(S.time * 2.2));
  }

  /* ======================================================================
     DOM wiring
     ====================================================================== */
  function wireDom() {
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('visibilitychange', function () { if (document.hidden && S.mode === 'play' && !S.paused) setPaused(true); });

    document.addEventListener('click', function (e) {
      const b = e.target.closest('[data-act]'); if (!b) return;
      Sound.unlock();
      const act = b.getAttribute('data-act');
      if (act === 'lang') { lang = lang === 'ko' ? 'en' : 'ko'; applyLang(); }
      else if (act === 'mute') toggleMute();
      else if (act === 'pause') setPaused(!S.paused);
      else if (act === 'grenade') throwGrenade();
      else if (act === 'knife') useKnife();
      else if (act === 'reload') startReload();
      else if (act === 'quality') setQuality(S.quality === 'high' ? 'mobile' : 'high');
      else if (act === 'weapon') switchWeapon(b.getAttribute('data-w'));
      else if (act === 'pick') selectWeaponTitle(b.getAttribute('data-w'));
    });
    // portrait rotate-hint close (dismiss only — orientation is never locked)
    const rc = $('rotate-close');
    if (rc) rc.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      S.rotateDismissed = true;
      try { localStorage.setItem('bo3d_rot_hint', '1'); } catch (err) { }
      updateRotateHint();
    });

    // ---- Android / WebView safety nets
    // first touch resumes WebAudio (Chrome autoplay policy)
    window.addEventListener('touchstart', function () { Sound.unlock(); }, { passive: true });
    window.addEventListener('pointerdown', function () { Sound.unlock(); }, { passive: true });
    // WebGL context loss (Android WebView can drop the GPU context on background/low memory)
    canvas.addEventListener('webglcontextlost', function (ev) {
      ev.preventDefault(); S.contextLost = true;
      try { if (S.mode === 'play' && !S.paused) setPaused(true); } catch (e) { }
      showBanner('GPU CONTEXT LOST', '그래픽 컨텍스트 손실', '복구를 시도합니다…', 'danger', 4);
    }, false);
    canvas.addEventListener('webglcontextrestored', function () {
      S.contextLost = false;
      try { initComposer(); applyPixelScale(); } catch (e) { }
      try { setTimeout(function () { window.location.reload(); }, 700); } catch (e) { }
    }, false);
    document.addEventListener('webglcontextcreationerror', function () { window.__BLACKOUT_GL_ERROR = 'context creation error'; }, false);
    $('btn-start').addEventListener('click', function () { Sound.unlock(); startRun(); });
    $('p-resume').addEventListener('click', function () { setPaused(false); });
    $('p-restart').addEventListener('click', function () { setPaused(false); S.mode = 'title'; startRun(); });
    $('p-title-btn').addEventListener('click', function () { setPaused(false); toTitle(); });
    $('r-retry').addEventListener('click', function () { $('result').classList.add('hide'); S.mode = 'title'; startRun(); });
    $('r-title-btn').addEventListener('click', function () { $('result').classList.add('hide'); toTitle(); });
  }

  /* ======================================================================
     Boot
     ====================================================================== */
  function boot() {
    T.TEX.build();
    const det = detectDevice();
    S.isMobile = det.mobile; S.isAndroid = det.android;
    let savedQ = null; try { savedQ = localStorage.getItem('bo3pbr_quality'); } catch (e) { }
    S.quality = (savedQ === 'high' || savedQ === 'mobile') ? savedQ : (det.mobile ? 'mobile' : 'high');
    try { S.rotateDismissed = localStorage.getItem('bo3d_rot_hint') === '1'; } catch (e) { }
    try { $('t-kicker').textContent = Tt('loading'); } catch (e) { }
    return T.loadAll({ mobile: S.quality === 'mobile' }).then(function (stats) {
      S.assetsReady = true; S.assetStats = stats;
      if (stats && stats.failed && stats.failed.length) console.warn('[BLACKOUT] asset load misses:', stats.failed.join(', '));
      initThree();
      resolveWaveDefs();
      buildPips();
      wireDom();
      Sound.init();
      S.mode = 'title'; S.phase = 'title';
      applyLang();
      updateQualityLabel();
      S.s = W.sAt(0, 5.5); S.prevS = S.s;
      applyZone(0);
      spawnTitlePreview();
      buildPips(); syncWeaponUI();
      updateHud();
      applyPixelScale();
      updateRotateHint();
      requestAnimationFrame(frame);
    }).catch(function (err) {
      console.error('BOOT ERROR', err); window.__BLACKOUT_BOOT_ERROR = String(err && err.stack || err);
      throw err;
    });
  }

  function start() {
    // wait briefly for the local TTF fonts so in-world signage renders with them
    let done = false;
    const go = function () {
      if (done) return; done = true;
      try {
        boot().then(function () { window.__BLACKOUT_READY = true; }).catch(function (err) {
          console.error('BOOT ERROR', err); window.__BLACKOUT_BOOT_ERROR = String(err && err.stack || err);
        });
      } catch (err) { console.error('BOOT ERROR', err); window.__BLACKOUT_BOOT_ERROR = String(err && err.stack || err); }
    };
    if (document.fonts && document.fonts.ready) {
      Promise.race([document.fonts.ready, new Promise(function (res) { setTimeout(res, 1300); })]).then(function () { setTimeout(go, 20); });
      setTimeout(go, 2200);
    } else go();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
