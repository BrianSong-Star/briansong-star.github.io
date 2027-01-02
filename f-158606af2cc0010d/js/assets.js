/* IRON FIST — asset manifest + preloader (0 external requests, everything local) */
(function () {
  'use strict';
  const IMAGES = {
    'stage-alley': 'assets/stages/stage-alley.jpg?v=1.4',
    'stage-rooftop': 'assets/stages/stage-rooftop.jpg?v=1.4',
    'portrait-jin': 'assets/portraits/jin.jpg?v=1.4',
    'portrait-kai': 'assets/portraits/kai.jpg?v=1.4',
    'portrait-linwei': 'assets/portraits/linwei.jpg?v=1.4'
  };
  const AUDIO = {
    'bgm-fight': 'assets/audio/bgm-fight.mp3',
    'sfx-whoosh': 'assets/audio/sfx-whoosh.mp3',
    'sfx-light': 'assets/audio/sfx-light.mp3',
    'sfx-heavy': 'assets/audio/sfx-heavy.mp3',
    'sfx-guard': 'assets/audio/sfx-guard.mp3',
    'sfx-special': 'assets/audio/sfx-special.mp3',
    'sfx-super': 'assets/audio/sfx-super.mp3',
    'sfx-ko': 'assets/audio/sfx-ko.mp3',
    'sfx-dash': 'assets/audio/sfx-dash.mp3',
    'vo-round1': 'assets/audio/vo-round1.mp3',
    'vo-round2': 'assets/audio/vo-round2.mp3',
    'vo-final': 'assets/audio/vo-final.mp3',
    'vo-fight': 'assets/audio/vo-fight.mp3',
    'vo-ko': 'assets/audio/vo-ko.mp3',
    'vo-youwin': 'assets/audio/vo-youwin.mp3',
    'vo-youlose': 'assets/audio/vo-youlose.mp3'
  };
  const FIGHTERS = ['jin', 'kai', 'linwei'];
  const POSES = ['idle', 'walk', 'light', 'heavy', 'guard', 'hit', 'special', 'ko'];

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('image load failed: ' + src));
      im.src = src;
    });
  }

  async function loadImages(onProgress) {
    const tasks = [];
    const img = {};
    for (const k of Object.keys(IMAGES)) tasks.push({ key: k, src: IMAGES[k] });
    const manifests = {};
    for (const f of FIGHTERS) {
      const res = await fetch('assets/sprites/' + f + '.json?v=1.4');
      if (!res.ok) throw new Error('sprite manifest failed: ' + f);
      manifests[f] = await res.json();
      for (const p of POSES) tasks.push({ key: 'sp:' + f + ':' + p, src: manifests[f].poses[p].file });
    }
    let done = 0;
    const total = tasks.length;
    await Promise.all(tasks.map(t => loadImage(t.src).then(im => {
      img[t.key] = im; done++; if (onProgress) onProgress(done, total);
    })));
    return { img, sprites: manifests, imageCount: total + 0 };
  }

  async function loadAudio(audio, onProgress) {
    const names = Object.keys(AUDIO);
    let done = 0;
    await Promise.all(names.map(async name => {
      try {
        const res = await fetch(AUDIO[name]);
        if (!res.ok) throw new Error('audio ' + res.status);
        const buf = await res.arrayBuffer();
        await audio.decode(name, buf);
      } catch (e) {
        if (window.console && console.warn) console.warn('[IRON FIST] audio failed', name, e && e.message);
      }
      done++; if (onProgress) onProgress(done, names.length);
    }));
    return names.length;
  }

  window.IF = window.IF || {};
  window.IF.Assets = { IMAGES, AUDIO, FIGHTERS, POSES, loadImages, loadAudio };
})();
