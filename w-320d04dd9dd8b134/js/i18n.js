/* WORLD MARTIAL ARTS : LEGACY — i18n.js
 * Externalised locale files (locales/ko.json, locales/en.json). Architecture ready for Article 18's
 * 15 languages: LANGUAGES lists every target with `rtl` flag; adding a language = dropping a JSON file.
 */
(function () {
  'use strict';
  const LANGUAGES = [
    { code: 'ko', name: '한국어', rtl: false }, { code: 'en', name: 'English', rtl: false },
    { code: 'ja', name: '日本語', rtl: false }, { code: 'zh-Hans', name: '简体中文', rtl: false }, { code: 'zh-Hant', name: '繁體中文', rtl: false },
    { code: 'es', name: 'Español', rtl: false }, { code: 'pt', name: 'Português', rtl: false }, { code: 'fr', name: 'Français', rtl: false },
    { code: 'de', name: 'Deutsch', rtl: false }, { code: 'ru', name: 'Русский', rtl: false }, { code: 'th', name: 'ไทย', rtl: false },
    { code: 'vi', name: 'Tiếng Việt', rtl: false }, { code: 'id', name: 'Bahasa Indonesia', rtl: false },
    { code: 'ar', name: 'العربية', rtl: true }, { code: 'hi', name: 'हिन्दी', rtl: false }
  ];
  const I18N = {
    LANGUAGES,
    lang: 'ko',
    dict: { ko: {}, en: {} },
    ready: false,
    _listeners: [],
    async load() {
      for (const code of ['ko', 'en']) {
        const res = await fetch('locales/' + code + '.json');
        if (!res.ok) throw new Error('locale load failed: ' + code);
        I18N.dict[code] = await res.json();
      }
      let saved = null;
      try { saved = localStorage.getItem('wm_v01_lang'); } catch (e) {}
      I18N.lang = (saved === 'en') ? 'en' : 'ko';
      I18N.ready = true;
      I18N.apply();
    },
    meta(code) { return LANGUAGES.find(l => l.code === (code || this.lang)) || LANGUAGES[0]; },
    t(key, vars) {
      const d = this.dict[this.lang] || {};
      let v = key.split('.').reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, d);
      if (v == null) v = key.split('.').reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, this.dict.ko || {});
      if (v == null) return key;
      if (typeof v === 'string' && vars) v = v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
      return v;
    },
    /** pick localized value from a {ko,en} object in the database */
    pick(obj) {
      if (obj == null) return '';
      if (typeof obj === 'string') return obj;
      return obj[this.lang] != null ? obj[this.lang] : (obj.ko != null ? obj.ko : (obj.en || ''));
    },
    setLang(code) {
      if (!I18N.dict[code]) return;
      I18N.lang = code;
      try { localStorage.setItem('wm_v01_lang', code); } catch (e) {}
      I18N.apply();
      window.dispatchEvent(new CustomEvent('wm:lang', { detail: code }));
    },
    toggle() { I18N.setLang(I18N.lang === 'ko' ? 'en' : 'ko'); },
    apply(root) {
      const rtl = I18N.meta().rtl;
      document.documentElement.setAttribute('lang', I18N.lang);
      document.documentElement.setAttribute('dir', rtl ? 'rtl' : 'ltr');
      (root || document).querySelectorAll('[data-i18n]').forEach(el => {
        el.textContent = I18N.t(el.dataset.i18n);
      });
      (root || document).querySelectorAll('[data-i18n-ph]').forEach(el => {
        el.setAttribute('placeholder', I18N.t(el.dataset.i18nPh));
      });
      (root || document).querySelectorAll('[data-i18n-aria]').forEach(el => {
        el.setAttribute('aria-label', I18N.t(el.dataset.i18nAria));
      });
    }
  };
  window.WM = window.WM || {};
  window.WM.I18N = I18N;
})();
