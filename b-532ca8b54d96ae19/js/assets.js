/* =========================================================================
   BLACKOUT PBR v3.0 — real asset pipeline
   · Poly Haven CC0 1K PBR maps (albedo / normal / roughness / AO)  [assets/textures]
   · Poly Haven CC0 1K HDRI environment (RGBELoader + PMREMGenerator) [assets/hdri]
   · Poly Haven CC0 glTF props & service pistol (GLTFLoader)          [assets/models]
   · AI-generated cut-out zombie sprites (4 types)                    [assets/img]
   Exposes window.BO3D.A (loader) and window.BO3D.loadAll()
   ========================================================================= */
(function () {
  'use strict';
  const T = (window.BO3D = window.BO3D || {});
  const BASE = 'assets/';

  const PBR_SETS = {
    wall:    { dir: 'textures/concrete_wall',     base: 'concrete_slab_wall_02', ao: true },
    wallAlt: { dir: 'textures/concrete_wall_alt', base: 'concrete_wall_008', ao: false },
    floor:   { dir: 'textures/concrete_floor',    base: 'hangar_concrete_floor', ao: true,
               diff: 'hangar_concrete_floor_diff_wet_1k.jpg', rough: 'hangar_concrete_floor_rough_puddle_1k.jpg' },
    ceiling: { dir: 'textures/concrete_ceiling',  base: 'concrete_wall_006', ao: false },
    door:    { dir: 'textures/metal_door',        base: 'rusty_metal_04', ao: true },
    rust:    { dir: 'textures/metal_rust',        base: 'metal_plate_02', ao: true }
  };

  // models actually placed in the world (Poly Haven CC0 glTF, 1K textures)
  const MODELS = [
    'service_pistol', 'mounted_fluorescent_lights', 'industrial_caged_sconce',
    'old_bed_frame', 'wheelchair_01', 'old_military_crate', 'Barrel_01',
    'cardboard_box_01', 'metal_tool_chest', 'utility_box_01',
    'korean_fire_extinguisher_01', 'fire_alarm', 'vintage_crutches_01',
    'security_camera_01', 'WetFloorSign_01', 'concrete_road_barrier'
  ];
  const SPRITES = {
    enemy_normal: 'img/enemy_normal.png',
    enemy_normal_b: 'img/enemy_normal_b.png',
    enemy_runner: 'img/enemy_runner.png',
    enemy_runner_b: 'img/enemy_runner_b.png',
    enemy_brute: 'img/enemy_brute.png',
    enemy_brute_b: 'img/enemy_brute_b.png',
    enemy_boss: 'img/enemy_boss.png',
    enemy_boss_b: 'img/enemy_boss_b.png'
  };
  const HDRI = 'hdri/debris_basement_corridor_1k.hdr';

  const A = {
    textures: {}, pbrs: {}, models: {}, gltf: {}, sprites: {}, hdri: null,
    maxTex: 1024, aniso: 4,
    stats: { pbrFiles: 0, models: 0, modelMeshes: 0, sprites: 0, hdri: 0, pbrSets: 0, downscaled: 0, failed: [] },
    loaded: false, loadMs: 0
  };

  function loadTex(loader, url, srgb) {
    return new Promise(function (res) {
      loader.load(url, function (t) {
        if (srgb) t.encoding = THREE.sRGBEncoding;
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
        res(t);
      }, undefined, function () { A.stats.failed.push(url); res(null); });
    });
  }

  // downscale a texture's source image in place (mobile memory guard: <=512px)
  function shrink(tex, maxPx) {
    try {
      const img = tex.image;
      if (!img) return;
      const w = img.width || (img.videoWidth || 0), h = img.height || 0;
      if (!w || !h || (w <= maxPx && h <= maxPx)) return;
      const s = maxPx / Math.max(w, h);
      const cw = Math.max(1, Math.round(w * s)), ch = Math.max(1, Math.round(h * s));
      const c = document.createElement('canvas'); c.width = cw; c.height = ch;
      c.getContext('2d').drawImage(img, 0, 0, cw, ch);
      tex.image = c; tex.needsUpdate = true;
      A.stats.downscaled++;
    } catch (e) { }
  }

  // replace texture image with canvas downscale and return a new texture (for TextureLoader textures)
  function shrinkToCanvas(tex, maxPx) {
    try {
      const img = tex.image; if (!img || !img.width) return tex;
      if (Math.max(img.width, img.height) <= maxPx) return tex;
      const s = maxPx / Math.max(img.width, img.height);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * s)); c.height = Math.max(1, Math.round(img.height * s));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const t = new THREE.CanvasTexture(c);
      t.encoding = tex.encoding; t.wrapS = tex.wrapS; t.wrapT = tex.wrapT;
      t.flipY = tex.flipY; t.anisotropy = tex.anisotropy;
      A.stats.downscaled++;
      return t;
    } catch (e) { return tex; }
  }

  function prepGltf(root, maxPx) {
    const seen = {};
    root.traverse(function (o) {
      if (!o.isMesh) return;
      o.frustumCulled = true;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i]; if (!m) continue;
        if (!seen[m.uuid]) {
          seen[m.uuid] = 1;
          m.envMapIntensity = m.name && /glass/i.test(m.name) ? 1.3 : 1.0;
          const keys = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
          for (let k = 0; k < keys.length; k++) {
            const t = m[keys[k]];
            if (t) { if (maxPx < 1024) shrink(t, maxPx); t.anisotropy = A.aniso || 2; }
          }
          if (m.isMeshStandardMaterial && m.roughnessMap && m.metalnessMap === null) m.metalness = 0.0;
        }
      }
    });
  }

  A.loadAll = function (opts) {
    opts = opts || {};
    const t0 = performance.now();
    const mobile = !!opts.mobile;
    A.maxTex = mobile ? 512 : 1024;
    const texLoader = new THREE.TextureLoader();
    const jobs = [];

    // ---------- 1. PBR material sets
    Object.keys(PBR_SETS).forEach(function (kind) {
      const s = PBR_SETS[kind];
      const dir = BASE + s.dir + '/';
      const diffUrl = dir + (s.diff || (s.base + '_diff_1k.jpg'));
      const norUrl = dir + s.base + '_nor_1k.jpg';
      const roughUrl = dir + (s.rough || (s.base + '_rough_1k.jpg'));
      const aoUrl = s.ao ? dir + s.base + '_ao_1k.jpg' : null;
      jobs.push(Promise.all([
        loadTex(texLoader, diffUrl, true), loadTex(texLoader, norUrl, false),
        loadTex(texLoader, roughUrl, false), aoUrl ? loadTex(texLoader, aoUrl, false) : Promise.resolve(null)
      ]).then(function (r) {
        const set = {};
        let cnt = 0;
        ['map', 'normalMap', 'roughnessMap', 'aoMap'].forEach(function (key, i) {
          let t = r[i]; if (!t) return;
          if (mobile) t = shrinkToCanvas(t, 512);
          if (A.aniso) t.anisotropy = A.aniso;
          set[key] = t; cnt++;
        });
        A.pbrs[kind] = set;
        A.stats.pbrSets++; A.stats.pbrFiles += cnt;
      }));
    });

    // ---------- 2. HDRI
    jobs.push(new Promise(function (res) {
      const rl = new THREE.RGBELoader();
      rl.load(BASE + HDRI, function (tex) {
        A.hdri = tex; A.stats.hdri = 1; res();
      }, undefined, function (e) { A.stats.failed.push(HDRI); res(); });
    }));

    // ---------- 3. glTF models
    const gltfLoader = new THREE.GLTFLoader();
    MODELS.forEach(function (name) {
      jobs.push(new Promise(function (res) {
        gltfLoader.load(BASE + 'models/' + name + '/' + name + '.gltf', function (g) {
          try {
            prepGltf(g.scene, A.maxTex);
            let meshes = 0, tris = 0;
            g.scene.traverse(function (o) { if (o.isMesh) { meshes++; const idx = o.geometry.index; const pos = o.geometry.attributes.position; tris += idx ? idx.count / 3 : (pos ? pos.count / 3 : 0); } });
            A.gltf[name] = g.scene; A.models[name] = g.scene;
            A.stats.models++; A.stats.modelMeshes += meshes;
          } catch (e) { A.stats.failed.push(name); }
          res();
        }, undefined, function () { A.stats.failed.push('models/' + name); res(); });
      }));
    });

    // ---------- 4. sprite textures
    Object.keys(SPRITES).forEach(function (key) {
      jobs.push(loadTex(texLoader, BASE + SPRITES[key], true).then(function (t) {
        if (!t) return;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        if (mobile) t = shrinkToCanvas(t, 768);
        if (A.aniso) t.anisotropy = A.aniso;
        t.needsUpdate = true;
        A.sprites[key] = t; A.stats.sprites++;
      }));
    });

    return Promise.all(jobs).then(function () {
      A.loaded = true; A.loadMs = Math.round(performance.now() - t0);
      return A.stats;
    });
  };

  /* material factory: shares one GPU texture per map (UV repeat baked into geometry UVs) */
  const matCache = {};
  A.mat = function (kind, o) {
    o = o || {};
    const key = kind + '|' + JSON.stringify(o);
    if (matCache[key]) return matCache[key];
    const set = A.pbrs[kind];
    if (!set) throw new Error('PBR set missing: ' + kind);
    const m = new THREE.MeshStandardMaterial({
      color: o.tint != null ? o.tint : 0xffffff,
      roughness: o.roughness != null ? o.roughness : 1.0,
      metalness: o.metalness != null ? o.metalness : 0.0,
      envMapIntensity: o.env != null ? o.env : 0.45,
      side: o.side != null ? o.side : THREE.FrontSide
    });
    if (set.map) m.map = set.map;
    if (set.normalMap) { m.normalMap = set.normalMap; const ns = o.normalScale != null ? o.normalScale : 1.0; m.normalScale.set(ns, ns); }
    if (set.roughnessMap) m.roughnessMap = set.roughnessMap;
    if (set.aoMap) { m.aoMap = set.aoMap; m.aoMapIntensity = o.ao != null ? o.ao : 0.9; }
    if (o.emissive != null) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity != null ? o.emissiveIntensity : 1; }
    matCache[key] = m;
    return m;
  };

  /* UV repeat baking helper */
  A.uv = function (geo, ru, rv, off) {
    const uv = geo.attributes.uv; if (!uv) return geo;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * ru + (off ? off[0] : 0), uv.getY(i) * rv + (off ? off[1] : 0));
    }
    uv.needsUpdate = true;
    return geo;
  };
  // ensure uv2 exists (aoMap)
  A.uv2 = function (geo) {
    if (!geo.attributes.uv2 && geo.attributes.uv) geo.setAttribute('uv2', geo.attributes.uv.clone());
    return geo;
  };

  /* clone a loaded glTF model with optional transform */
  A.inst = function (name, o) {
    o = o || {};
    const proto = A.gltf[name];
    if (!proto) return null;
    const g = proto.clone(true);
    if (o.scale != null) g.scale.setScalar(o.scale);
    if (o.rotY) g.rotation.y = o.rotY;
    if (o.cast !== false) g.traverse(function (m) { if (m.isMesh) { m.castShadow = o.cast !== false; m.receiveShadow = true; } });
    return g;
  };

  /* clone a single named node out of a Poly Haven "showcase sheet" glTF
     (their asset files lay several variants out side by side; we pick one) */
  A.instPart = function (name, nodeName, o) {
    o = o || {};
    const proto = A.gltf[name];
    if (!proto) return null;
    let found = null;
    proto.traverse(function (n) { if (!found && n.name === nodeName) found = n; });
    if (!found) return null;
    const c = found.clone(true);
    c.position.set(0, 0, 0);
    const g = new THREE.Group(); g.add(c);
    if (o.scale != null) g.scale.setScalar(o.scale);
    if (o.rotY) g.rotation.y = o.rotY;
    if (o.rotX) g.rotation.x = o.rotX;
    if (o.rotZ) g.rotation.z = o.rotZ;
    return g;
  };

  T.A = A;
  T.loadAll = function (opts) { return A.loadAll(opts); };
})();
