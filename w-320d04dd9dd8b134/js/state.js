/* WORLD MARTIAL ARTS : LEGACY — state.js
 * Persistent player state in localStorage: wallet, martial-arts mastery (8 levels), fatigue/day cycle,
 * relationships (live-mutated copy of RELATIONSHIP_DATABASE), story progress + flags, custom fighters, records.
 */
(function () {
  'use strict';
  const KEY = 'wm_v01_save';

  const LEVELS = [
    { lv: 1, xp: 0, ko: '입문자', en: 'Beginner' },
    { lv: 2, xp: 100, ko: '초급자', en: 'Novice' },
    { lv: 3, xp: 300, ko: '중급자', en: 'Intermediate' },
    { lv: 4, xp: 650, ko: '상급자', en: 'Advanced' },
    { lv: 5, xp: 1100, ko: '전문가', en: 'Expert' },
    { lv: 6, xp: 1700, ko: '사범', en: 'Instructor' },
    { lv: 7, xp: 2500, ko: '달인', en: 'Master' },
    { lv: 8, xp: 3500, ko: '그랜드마스터', en: 'Grandmaster' }
  ];
  const ARTS = [
    { id: 'taekwondo', ko: '태권도', en: 'Taekwondo', char: 'doyun' },
    { id: 'kyokushin', ko: '극진공수도', en: 'Kyokushin', char: 'ren' },
    { id: 'muaythai', ko: '무에타이', en: 'Muay Thai', char: 'arun' },
    { id: 'bjj', ko: '브라질리언 주짓수', en: 'Brazilian Jiu-Jitsu', char: 'rafael' },
    { id: 'sambo', ko: '컴뱃삼보', en: 'Combat Sambo', char: 'mikhail' }
  ];

  function defaultSave() {
    return {
      version: 1,
      wallet: 350000,
      day: 1,
      fatigue: 10,
      mastery: { taekwondo: 140, kyokushin: 90, muaythai: 30, bjj: 30, sambo: 30 },
      relations: null,       // cloned from RELATIONSHIP_DATABASE on first load
      story: {},             // charId -> { chapterIdx, nodeId, flags: [], ending: null, done: false, wins, losses }
      customFighters: [],
      records: { wins: 0, losses: 0, matches: 0, arcadeClears: 0, bestArcade: 0 },
      training: { reactionBest: null, mittBest: null, staminaBest: null, drillsDone: 0 },
      region: 'kr',
      visitedVenues: {},
      created: Date.now()
    };
  }

  const Store = {
    KEY, LEVELS, ARTS,
    data: defaultSave(),
    relMeta: null,

    load(relDb) {
      this.relMeta = relDb;
      let saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
      const base = defaultSave();
      if (saved && saved.version === 1) {
        this.data = Object.assign(base, saved);
        this.data.records = Object.assign(base.records, saved.records || {});
        this.data.training = Object.assign(base.training, saved.training || {});
        this.data.mastery = Object.assign(base.mastery, saved.mastery || {});
      } else {
        this.data = base;
      }
      // relationships: clone initial from DB and merge saved deltas
      const initial = {};
      for (const from of Object.keys(relDb.initialStatuses)) {
        initial[from] = {};
        for (const to of Object.keys(relDb.initialStatuses[from])) {
          const r = relDb.initialStatuses[from][to];
          initial[from][to] = { affection: r.affection, respect: r.respect, rivalry: r.rivalry, trust: r.trust, status: r.status };
        }
      }
      if (saved && saved.relations) {
        for (const from of Object.keys(initial)) for (const to of Object.keys(initial[from])) {
          const sr = saved.relations[from] && saved.relations[from][to];
          if (sr) Object.assign(initial[from][to], sr);
        }
      }
      this.data.relations = initial;
      this.save();
    },

    save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },
    resetAll() { this.data = defaultSave(); this.data.relations = null; try { localStorage.removeItem(KEY); } catch (e) {} this.load(this.relMeta); },

    /* ---------------- wallet ---------------- */
    money() { return this.data.wallet; },
    addMoney(n) { this.data.wallet = Math.max(0, Math.round(this.data.wallet + n)); this.save(); return this.data.wallet; },
    spend(n) { if (this.data.wallet < n) return false; this.data.wallet -= Math.round(n); this.save(); return true; },

    /* ---------------- fatigue / day ---------------- */
    addFatigue(n) { this.data.fatigue = Math.max(0, Math.min(100, this.data.fatigue + n)); this.save(); return this.data.fatigue; },
    recover(n) { this.data.fatigue = Math.max(0, this.data.fatigue - n); this.save(); return this.data.fatigue; },
    nextDay() { this.data.day += 1; this.save(); return this.data.day; },

    /* ---------------- mastery (Article 11: 8 levels) ---------------- */
    xpOf(artId) { return this.data.mastery[artId] || 0; },
    levelInfo(xp) {
      let cur = LEVELS[0], next = null;
      for (let i = 0; i < LEVELS.length; i++) {
        if (xp >= LEVELS[i].xp) { cur = LEVELS[i]; next = LEVELS[i + 1] || null; }
      }
      const base = cur.xp;
      const span = next ? next.xp - base : 1;
      const pct = next ? Math.min(100, Math.round((xp - base) / span * 100)) : 100;
      return { level: cur.lv, nameKo: cur.ko, nameEn: cur.en, xp: xp, nextXp: next ? next.xp : null, pct: pct };
    },
    masteryInfo(artId) { return this.levelInfo(this.xpOf(artId)); },
    addMastery(artId, xp) {
      const before = this.levelInfo(this.xpOf(artId));
      this.data.mastery[artId] = Math.max(0, (this.data.mastery[artId] || 0) + xp);
      const after = this.levelInfo(this.data.mastery[artId]);
      this.save();
      return { artId: artId, before: before, after: after, leveledUp: after.level > before.level };
    },
    artName(artId) { const a = ARTS.find(x => x.id === artId); return a || { id: artId, ko: artId, en: artId }; },

    /* ---------------- relationships (Article 8) ---------------- */
    rel(from, to) { return (this.data.relations[from] && this.data.relations[from][to]) || null; },
    deriveStatus(rel) {
      if (rel.trust >= 70 && rel.affection >= 60) return 'bestfriend';
      if (rel.rivalry >= 55) return 'rival';
      if (rel.trust >= 45 && rel.affection >= 35) return 'friend';
      if (rel.affection >= 20 || rel.respect >= 25) return 'acquaintance';
      return 'unknown';
    },
    addRel(from, to, metric, delta) {
      const r = this.rel(from, to); if (!r) return null;
      const m = this.relMeta.metrics.find(x => x.id === metric); if (!m) return null;
      const before = r[metric];
      r[metric] = Math.max(m.min, Math.min(m.max, r[metric] + delta));
      r.status = this.deriveStatus(r);
      this.save();
      return { from, to, metric, delta, before, after: r[metric], status: r.status };
    },
    statusInfo(id) {
      const t = (this.relMeta.statusTags || []).find(s => s.id === id);
      return t || { id: id, ko: id, en: id };
    },

    /* ---------------- story progress ---------------- */
    story(charId) {
      if (!this.data.story[charId]) {
        this.data.story[charId] = { chapterIdx: 0, nodeId: null, flags: [], ending: null, done: false, wins: 0, losses: 0 };
      }
      return this.data.story[charId];
    },
    storySave(charId) { this.data.story[charId] = this.story(charId); this.save(); },
    resetStory(charId) {
      this.data.story[charId] = { chapterIdx: 0, nodeId: null, flags: [], ending: null, done: false, wins: 0, losses: 0 };
      this.save();
    },

    /* ---------------- records ---------------- */
    recordMatch(win) {
      this.data.records.matches++;
      if (win) this.data.records.wins++; else this.data.records.losses++;
      this.save();
    },

    /* ---------------- custom fighters (Article 9) ---------------- */
    saveCustom(f) {
      const id = f.id || ('custom_' + Date.now().toString(36));
      const rec = Object.assign({}, f, { id: id, created: Date.now() });
      const idx = this.data.customFighters.findIndex(x => x.id === id);
      if (idx >= 0) this.data.customFighters[idx] = rec; else this.data.customFighters.push(rec);
      this.save();
      return rec;
    },
    removeCustom(id) {
      this.data.customFighters = this.data.customFighters.filter(x => x.id !== id);
      this.save();
    },

    /* ---------------- training bests ---------------- */
    setBest(drill, value) {
      const cur = this.data.training[drill];
      const better = cur == null || (drill === 'reactionBest' ? value < cur : value > cur);
      if (better) { this.data.training[drill] = value; this.save(); }
      return better;
    },

    /* ---------------- combatant builder ---------------- */
    buildCombatants(charDb) {
      const map = {};
      for (const c of charDb.characters) {
        map[c.id] = {
          key: c.id, id: c.id, visual: c.gameplay.sprite, portrait: c.gameplay.portrait,
          names: c.name, colors: c.gameplay.colors,
          stats: { hp: c.gameplay.hp, walkF: c.gameplay.walkF, walkB: c.gameplay.walkB, power: c.gameplay.power, speed: c.gameplay.speed, defense: c.gameplay.defense, reachMul: c.gameplay.reachMul },
          status: c.gameplay.status, primaryArt: c.primaryArt
        };
      }
      for (const f of this.data.customFighters) {
        const base = f.visual === 'ren' ? map.ren : map.doyun;
        map['custom:' + f.id] = {
          key: 'custom:' + f.id, id: 'custom:' + f.id, visual: base.visual, portrait: base.portrait, custom: true,
          names: { ko: f.name, en: f.name }, colors: f.colors || base.colors,
          stats: { hp: f.stats.hp, walkF: f.stats.walkF, walkB: f.stats.walkB, power: f.stats.power, speed: f.stats.speed, defense: f.stats.defense, reachMul: f.stats.reachMul },
          status: 'CUSTOM', primaryArt: f.primaryArt
        };
      }
      return map;
    },

    /** Article 9: body measurements + martial art choice → combat stat modifiers */
    computeCustomStats(form) {
      const h = Number(form.heightCm) || 175;
      const w = Number(form.weightKg) || 75;
      const reach = Number(form.reachCm) || (h - 1);
      const bmi = w / Math.pow(h / 100, 2);
      const heightMod = (h - 175) / 100;              // ±0.10 per 10cm
      const reachMod = (reach - 175) / 175;
      const power = 0.90 + Math.max(0, bmi - 21) * 0.022 + heightMod * 0.35;
      const speed = 1.14 - Math.max(0, bmi - 21) * 0.020 - heightMod * 0.25 + (form.build === 'slim' ? 0.05 : (form.build === 'heavy' ? -0.06 : 0));
      const hp = 860 + Math.round(bmi * 6 + Math.max(0, h - 165) * 3.2);
      const defense = 0.94 + Math.max(0, bmi - 21) * 0.012;
      const walkF = 3.9 * speed;
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const primary = form.primaryArt || 'taekwondo';
      const powerMul = { taekwondo: 0.97, kyokushin: 1.08, muaythai: 1.03, bjj: 0.92, sambo: 1.0, boxing: 0.99, wrestling: 0.95 }[primary] || 1;
      const speedMul = { taekwondo: 1.06, kyokushin: 0.93, muaythai: 1.0, bjj: 0.98, sambo: 0.95, boxing: 1.04, wrestling: 0.94 }[primary] || 1;
      return {
        hp: Math.round(clamp(hp, 820, 1220)),
        walkF: +(walkF * speedMul).toFixed(2), walkB: +(walkF * speedMul * 0.78).toFixed(2),
        power: +clamp(power * powerMul, 0.82, 1.22).toFixed(2),
        speed: +clamp(speed, 0.8, 1.2).toFixed(2),
        defense: +clamp(defense, 0.9, 1.14).toFixed(2),
        reachMul: +clamp(1 + reachMod * 0.6, 0.94, 1.12).toFixed(2),
        bmi: +bmi.toFixed(1)
      };
    }
  };

  window.WM = window.WM || {};
  window.WM.Store = Store;
})();
