(function () {
  'use strict';

  /* ------------------------------------------------------------------
     Helpers
     ------------------------------------------------------------------ */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return Number(n).toLocaleString('en-US'); }
  function debounce(fn, ms) {
    var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); };
  }
  /* Robust select value access — never assume .value is assignable. */
  function setSelectValue(select, value) {
    if (!select) return;
    try { select.value = String(value); return; } catch (e) {}
    try {
      var opts = select.options || [];
      for (var i = 0; i < opts.length; i++) { if (String(opts[i].value) === String(value)) { select.selectedIndex = i; return; } }
    } catch (e) {}
  }
  function getSelectValue(select, fallback) {
    if (!select) return fallback != null ? fallback : '';
    var fb = fallback != null ? fallback : '';
    try {
      var opts = select.options || [];
      var i = typeof select.selectedIndex === 'number' ? select.selectedIndex : -1;
      if (i >= 0 && opts[i] != null && opts[i].value != null && opts[i].value !== '') return String(opts[i].value);
    } catch (e) {}
    try { var v = select.value; if (v != null && v !== '') return String(v); } catch (e) {}
    return fb;
  }

  /* Safe storage: sandboxed previews may block localStorage. */
  var store = (function () {
    var mem = {}, ok = false;
    try { localStorage.setItem('__alm_t', '1'); localStorage.removeItem('__alm_t'); ok = true; } catch (e) { ok = false; }
    return {
      get: function (k, fallback) {
        if (ok) { try { var v = localStorage.getItem(k); if (v != null) return JSON.parse(v); } catch (e) {} }
        return (k in mem) ? mem[k] : fallback;
      },
      set: function (k, v) {
        mem[k] = v;
        if (ok) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
      }
    };
  })();

  /* Arabic-aware search normalisation */
  var RE_DIAC = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
  var RE_PUNCT = /[^a-z0-9\u0600-\u06FF\s]/g;
  function norm(s) {
    if (!s) return '';
    return String(s).toLowerCase()
      .replace(RE_DIAC, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')   /* أ إ آ ٱ -> ا */
      .replace(/\u0649/g, '\u064A')                        /* ى -> ي */
      .replace(/\u0629/g, '\u0647')                        /* ة -> ه */
      .replace(/\u0624/g, '\u0648').replace(/\u0626/g, '\u064A')
      .replace(/[\u2019\u2018'`\u00B4]/g, '')
      .replace(/[-\u2013\u2014]/g, ' ')
      .replace(RE_PUNCT, ' ')
      /* Latin transliteration folding so "Fatiha" finds "Al-Faatiha",
         "Baqarah" finds "Al-Baqara", "Nur" finds "An-Noor", etc. */
      .replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/ii/g, 'i')
      .replace(/oo/g, 'u').replace(/uu/g, 'u')
      .replace(/ph/g, 'f').replace(/ck/g, 'k')
      .replace(/q/g, 'k').replace(/c/g, 'k').replace(/y/g, 'i')
      .replace(/\s+/g, ' ').trim();
  }
  function highlight(text, q) {
    text = String(text == null ? '' : text);
    if (!q) return esc(text);
    var i = text.toLowerCase().indexOf(q.toLowerCase());
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }
  function snippet(text, q, radius) {
    text = String(text == null ? '' : text);
    radius = radius || 90;
    var i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return text.length > radius * 2 ? text.slice(0, radius * 2).trim() + '…' : text;
    var start = Math.max(0, i - radius), end = Math.min(text.length, i + q.length + radius);
    return (start > 0 ? '… ' : '') + text.slice(start, end).trim() + (end < text.length ? ' …' : '');
  }

  /* Icons */
  var IC = {
    search: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><path d="m20 20-3.4-3.4"/></svg>',
    star: '<svg viewBox="0 0 40 40" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="9.5" y="9.5" width="21" height="21"/><rect x="9.5" y="9.5" width="21" height="21" transform="rotate(45 20 20)"/><circle cx="20" cy="20" r="5"/></svg>',
    star8: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="6" y="6" width="12" height="12"/><rect x="6" y="6" width="12" height="12" transform="rotate(45 12 12)"/></svg>',
    book: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.2C10 4.8 7.6 4.2 4.5 4.2v14.6c3.1 0 5.5.6 7.5 2 2-1.4 4.4-2 7.5-2V4.2c-3.1 0-5.5.6-7.5 2z"/><path d="M12 6.2v14.6"/></svg>',
    names: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.1 6 6.2 2.1-6.2 2.1-2.1 6-2.1-6-6.2-2.1 6.2-2.1z"/></svg>',
    heart: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.2S4.8 15.8 4.8 10.2A3.9 3.9 0 0 1 12 7.7a3.9 3.9 0 0 1 7.2 2.5c0 5.6-7.2 10-7.2 10z"/></svg>',
    moon: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 1 0 10.5 10.5z"/></svg>',
    sun: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    arrowR: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    arrowL: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
    check: '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5 10-11"/></svg>',
    lock: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M8.4 6.1v11.8a.65.65 0 0 0 1 .55l9.4-5.9a.65.65 0 0 0 0-1.1l-9.4-5.9a.65.65 0 0 0-1 .55z" fill="currentColor"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="6.6" y="5" width="3.9" height="14" rx="1.4" fill="currentColor"/><rect x="13.5" y="5" width="3.9" height="14" rx="1.4" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.8" fill="currentColor"/></svg>',
    share: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5V4"/><path d="M8 7.2 12 3l4 4.2"/><path d="M5 12.2v5.6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5.6"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 3.8h10a1 1 0 0 1 1 1V20.4l-6-4.4-6 4.4V4.8a1 1 0 0 1 1-1z"/></svg>',
    favStar: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.4l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.2 6.6 20.1l1-6.1-4.4-4.3 6.1-.9z"/></svg>',
    dots: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L18.2 9.8a1.6 1.6 0 0 0 0-2.3l-1.4-1.4a1.6 1.6 0 0 0-2.3 0L4 15.8z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6.5h15M9 6.5V4.7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1.8M6 6.5l1 13a1 1 0 0 0 1 .9h8a1 1 0 0 0 1-.9l1-13"/></svg>',
    cal: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3.5v4M16 3.5v4"/></svg>',
    eyeOff: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/><path d="M4 4l16 16"/></svg>'
  };

  /* ------------------------------------------------------------------
     State
     ------------------------------------------------------------------ */
  var state = {
    names: [],          /* [{n, ar, tr, en, d}] */
    quran: null,        /* {surahs:[…]} decoded lazily */
    duas: [],
    duaSource: 'local',
    settings: Object.assign({ arSize: 2, showTl: true, showEn: true, qaari: 'Alafasy', speed: 1 }, store.get('alm_settings', {})),
    last: store.get('alm_last', null),
    bookmarks: store.get('alm_bookmarks', []),
    favs: store.get('alm_favs', { surahs: [], names: [], duas: [] }),
    ui: { namesQ: '', surahQ: '', surahFilter: 'all', duasQ: '', duasCat: 'ALL', adminQ: '', adminCat: 'ALL', adminTab: 'duas' },
    ayahIndex: null
  };
  var view = null, modalRoot = null, currentPath = null, modalOpen = false, modalPushed = false, skipPop = false, lastFocus = null;

  /* ------------------------------------------------------------------
     Theme
     ------------------------------------------------------------------ */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'dark' ? '#0C1412' : '#F8F5EE');
    var btn = $('#themeBtn');
    if (btn) { btn.innerHTML = t === 'dark' ? IC.sun : IC.moon; btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'); }
  }
  function initTheme() {
    var saved = store.get('alm_theme', null);
    if (!saved) {
      try { saved = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light'; }
      catch (e) { saved = 'light'; }
    }
    applyTheme(saved);
    var btn = $('#themeBtn');
    if (btn) btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      store.set('alm_theme', next); applyTheme(next);
    });
  }

  /* ------------------------------------------------------------------
     Data loading
     ------------------------------------------------------------------ */
  function loadNames() {
    try {
      var raw = window.ALM_NAMES;
      state.names = raw.map(function (x, i) { return { n: i + 1, ar: x.ar, tr: x.tr, en: x.en, d: x.d }; });
    } catch (e) { state.names = []; }
  }

  function b64ToBytes(b64) {
    var bin = atob(b64), len = bin.length, out = new Uint8Array(len);
    for (var i = 0; i < len; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  var quranPromise = null;
  function loadQuran() {
    if (state.quran) return Promise.resolve(state.quran);
    if (quranPromise) return quranPromise;
    quranPromise = (function () {
      var b64 = String(window.ALM_QURAN_B64 || '').replace(/\s+/g, '');
      var bytes = b64ToBytes(b64);
      if (typeof DecompressionStream !== 'function' || typeof Response !== 'function') {
        return Promise.reject(new Error('This browser is too old to open the Qur’an text. Please update your browser.'));
      }
      var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(stream).text().then(function (txt) {
        var data = JSON.parse(txt);
        state.quran = data;
        return data;
      });
    })();
    return quranPromise;
  }

  /* ------------------------------------------------------------------
     Duas — stored locally on this device, with an OPTIONAL Supabase
     backend (set in js/config.js) so duas sync across your devices.
     ------------------------------------------------------------------ */
  function makeId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function localDuas() { return store.get('alm_duas', []); }
  function setLocalDuas(list) { store.set('alm_duas', list); state.duas = list; }
  function cacheDuas(list) { store.set('alm_duas', list || []); state.duas = list || []; }
  function loadBookmarks() { state.bookmarks = store.get('alm_bookmarks', []); }
  function saveBookmarks() { store.set('alm_bookmarks', state.bookmarks); }
  function loadFavs() { state.favs = store.get('alm_favs', { surahs: [], names: [], duas: [] }); }
  function saveFavs() { store.set('alm_favs', state.favs); }
  function isFav(kind, id) { var k = kind === 'surah' ? 'surahs' : kind === 'name' ? 'names' : 'duas'; return (state.favs[k] || []).indexOf(id) !== -1; }
  function toggleFav(kind, id) {
    var k = kind === 'surah' ? 'surahs' : kind === 'name' ? 'names' : 'duas';
    var arr = (state.favs[k] || []).slice();
    var i = arr.indexOf(id);
    if (i < 0) arr.push(id); else arr.splice(i, 1);
    state.favs[k] = arr; saveFavs();
    updateMenuBadges();
    return i < 0;
  }
  function addBookmark(type, obj) {
    var bm = { id: makeId(), type: type, created_at: new Date().toISOString(), label: '' };
    if (type === 'surah') { bm.s = obj.s; bm.a = obj.a; }
    else if (type === 'juz') { bm.j = obj.j; }
    bm.label = obj.label || '';
    state.bookmarks.unshift(bm); saveBookmarks();
    updateMenuBadges();
    return bm;
  }
  function removeBookmark(id) { state.bookmarks = state.bookmarks.filter(function (b) { return b.id !== id; }); saveBookmarks(); updateMenuBadges(); }
  function renameBookmark(id, label) { var b = null; state.bookmarks.forEach(function (x) { if (x.id === id) b = x; }); if (b) { b.label = String(label || '').trim() || b.label; saveBookmarks(); } return b; }
  function backendConfig() {
    var cfg = window.ALM_CONFIG;
    if (!cfg) return null;
    var url = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '');
    var key = String(cfg.supabaseAnonKey || '').trim();
    if (!url || !key) return null;
    if (!/^https:\/\/.+\.supabase\.co$/i.test(url)) return null;
    return { url: url, key: key };
  }
  function backendConfigured() { return !!backendConfig(); }
  function backendHeaders(cfg, extra) {
    var h = { 'apikey': cfg.key, 'Authorization': 'Bearer ' + cfg.key, 'Content-Type': 'application/json' };
    for (var k in (extra || {})) h[k] = extra[k];
    return h;
  }
  function apiRequest(cfg, path, opts) {
    opts = opts || {};
    return fetch(cfg.url + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers: backendHeaders(cfg, opts.headers || {}),
      body: opts.body !== undefined ? opts.body : undefined
    }).then(function (res) {
      if (!res.ok) {
        return res.text().then(function (t) {
          var msg = '';
          try { var j = JSON.parse(t); msg = j.message || j.error || j.error_description || t; } catch (e) { msg = t; }
          throw new Error(String(msg || '').trim() || ('Dua request failed (' + res.status + ')'));
        });
      }
      if (res.status === 204) return null;
      var ct = res.headers.get('content-type') || '';
      if (ct.indexOf('json') === -1) return null;
      return res.json();
    });
  }
  function backendListDuas(cfg) {
    return apiRequest(cfg, 'duas?select=*&order=created_at.desc').then(function (rows) { return Array.isArray(rows) ? rows : []; });
  }
  function backendInsertDua(cfg, row) {
    return apiRequest(cfg, 'duas', { method: 'POST', body: JSON.stringify(row), headers: { 'Prefer': 'return=representation' } }).then(function (rows) {
      return Array.isArray(rows) ? rows[0] : rows;
    });
  }
  function backendUpdateDua(cfg, id, patch) {
    return apiRequest(cfg, 'duas?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: JSON.stringify(patch), headers: { 'Prefer': 'return=representation' } }).then(function (rows) {
      return Array.isArray(rows) ? rows[0] : rows;
    });
  }
  function backendDeleteDua(cfg, id) {
    return apiRequest(cfg, 'duas?id=eq.' + encodeURIComponent(id), { method: 'DELETE' });
  }
  function refreshFromBackend(cfg) {
    return backendListDuas(cfg).then(function (list) {
      cacheDuas(list);
      state.duaSource = 'supabase';
      return list;
    });
  }

  function loadDuas() {
    var cfg = backendConfig();
    if (!cfg) {
      state.duaSource = 'local';
      state.duas = localDuas();
      return Promise.resolve(state.duas);
    }
    state.duaSource = 'supabase';
    return backendListDuas(cfg).then(function (list) {
      cacheDuas(list);
      return state.duas;
    }).catch(function () {
      /* backend unreachable (offline, misconfigured) — fall back to local cache */
      state.duaSource = 'supabase-offline';
      state.duas = localDuas();
      return state.duas;
    });
  }
  function currentDuaSourceLabel() {
    if (state.duaSource === 'supabase') return 'Supabase (shared — syncs across your devices)';
    if (state.duaSource === 'supabase-offline') return 'Supabase — offline, showing cached duas';
    return 'this device only';
  }

  function youtubeId(url) {
    var m = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(String(url || ''));
    return m ? m[1] : null;
  }
  function validateDua(p) {
    var out = {
      title: String(p.title || '').trim(),
      category: String(p.category || '').trim() || null,
      arabic_text: String(p.arabic_text || '').trim(),
      transliteration: String(p.transliteration || '').trim(),
      english_translation: String(p.english_translation || '').trim(),
      reference: String(p.reference || '').trim(),
      youtube: String(p.youtube || '').trim() || null
    };
    if (!out.title) throw new Error('Please add a title for the dua.');
    if (!out.arabic_text) throw new Error('Please add the Arabic text.');
    if (!out.transliteration) throw new Error('Please add the transliteration.');
    if (!out.english_translation) throw new Error('Please add the English translation.');
    if (!out.reference) throw new Error('Please add a reference or source.');
    if (out.youtube && !youtubeId(out.youtube)) throw new Error('That YouTube link does not look right. Paste a youtube.com or youtu.be link.');
    return out;
  }
  function saveDua(payload, id) {
    var row = validateDua(payload);
    var now = new Date().toISOString();
    var cfg = backendConfig();
    if (!cfg) {
      /* local-only path (no backend configured) */
      var list = localDuas();
      if (id) {
        var idx = -1;
        for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
        if (idx === -1) return Promise.reject(new Error('That dua no longer exists.'));
        list[idx] = Object.assign({}, list[idx], row, { updated_at: now });
      } else {
        list.unshift(Object.assign({ id: makeId(), created_at: now, updated_at: now }, row));
      }
      setLocalDuas(list);
      return Promise.resolve(list);
    }
    /* Supabase-backed path */
    if (id) {
      return backendUpdateDua(cfg, id, Object.assign({ updated_at: now }, row))
        .then(function () { return refreshFromBackend(cfg); })
        .catch(function (err) { throw new Error((err && err.message) || 'Could not update the dua.'); });
    } else {
      return backendInsertDua(cfg, Object.assign({ created_at: now, updated_at: now }, row))
        .then(function () { return refreshFromBackend(cfg); })
        .catch(function (err) { throw new Error((err && err.message) || 'Could not save the dua.'); });
    }
  }
  function removeDua(id) {
    var cfg = backendConfig();
    if (!cfg) {
      setLocalDuas(localDuas().filter(function (d) { return d.id !== id; }));
      return Promise.resolve();
    }
    return backendDeleteDua(cfg, id)
      .then(function () { return refreshFromBackend(cfg); })
      .catch(function (err) { throw new Error((err && err.message) || 'Could not delete the dua.'); });
  }

  /* ------------------------------------------------------------------
     Toasts & modals
     ------------------------------------------------------------------ */
  function toast(msg, bad) {
    var box = $('#toasts'); if (!box) return;
    var el = document.createElement('div');
    el.className = 'toast' + (bad ? ' bad' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(function () { el.classList.add('out'); }, 2600);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3000);
  }

  function openModal(html) {
    lastFocus = document.activeElement;
    modalRoot.innerHTML = html;
    document.body.classList.add('modal-open');
    modalOpen = true;
    modalPushed = false;
    try { history.pushState({ almModal: 1 }, ''); modalPushed = true; } catch (e) {}
    var m = modalRoot.querySelector('.modal');
    var f = m && (m.querySelector('[data-autofocus]') || m.querySelector('button, input, select, textarea, a[href]'));
    if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
    return m;
  }
  function closeModal(fromPop) {
    if (!modalOpen) return;
    modalOpen = false;
    modalRoot.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (lastFocus && document.contains(lastFocus)) { try { lastFocus.focus({ preventScroll: true }); } catch (e) {} }
    if (!fromPop && modalPushed) { skipPop = true; try { history.back(); } catch (e) { skipPop = false; } }
    modalPushed = false;
  }
  function modalShell(inner, cls, label) {
    return '<div class="modal-backdrop" data-backdrop><div class="modal ' + (cls || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '" tabindex="-1">' +
      '<button type="button" class="modal-x" data-close aria-label="Close">' + IC.x + '</button>' + inner + '</div></div>';
  }
  function bindModalBasics() {
    modalRoot.addEventListener('click', function (e) {
      if (e.target.closest('[data-close]')) { closeModal(false); return; }
      if (e.target.hasAttribute('data-backdrop')) closeModal(false);
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modalOpen) { e.preventDefault(); closeModal(false); return; }
    if (e.key === 'Tab' && modalOpen) {
      var m = modalRoot.querySelector('.modal'); if (!m) return;
      var f = $$('button, [href], input, select, textarea', m).filter(function (el) { return !el.disabled && el.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
    if (e.key === '/' && !modalOpen && !/^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '')) {
      var hs = $('#homeSearch');
      if (hs) { e.preventDefault(); hs.focus(); }
    }
  });

  /* ------------------------------------------------------------------
     Navigation — single-page app with hash routing
     ------------------------------------------------------------------ */
  var DEFAULT_ROUTE = '#/';
  function currentHash() { return location.hash || DEFAULT_ROUTE; }
  function routeQuery(hash) {
    var h = String(hash || '').replace(/^#/, '');
    var i = h.indexOf('?');
    return new URLSearchParams(i < 0 ? '' : h.slice(i + 1));
  }
  function appParams() { return routeQuery(currentHash()); }
  function currentPageName() {
    var h = currentHash().replace(/^#/, '');
    var i = h.indexOf('?');
    var path = (i < 0 ? h : h.slice(0, i)).replace(/^\//, '');
    var seg = path.split('/')[0];
    if (!seg || seg === 'home' || seg === '') return 'home';
    return seg;
  }
  function toHashRoute(href) {
    if (!href) return DEFAULT_ROUTE;
    href = String(href).trim();
    if (href.charAt(0) === '#') return href;                 // already a hash route
    if (/^(https?:|mailto:|tel:|javascript:|data:)/i.test(href)) return href; // external / special
    var q = href.indexOf('?');
    var path = (q < 0 ? href : href.slice(0, q)).replace(/^\//, '').replace(/\.html$/i, '');
    var query = q < 0 ? '' : href.slice(q);                  // '?...' or ''
    var file = path.split('/')[0].toLowerCase();
    var map = { 'index': '/', 'home': '/', '': '/', 'names': '/names', 'quran': '/quran', 'juz': '/juz', 'surah': '/surah', 'duas': '/duas', 'admin': '/admin', 'bookmarks': '/bookmarks', 'favorites': '/favorites', 'favourites': '/favorites' };
    var route = map.hasOwnProperty(file) ? map[file] : '/';
    return (route === '/') ? '#/' + (query || '') : '#' + route + (query || '');
  }
  function go(hrefOrRoute) {
    var route = toHashRoute(hrefOrRoute);
    if (/^(https?:)/i.test(route)) { window.location.href = hrefOrRoute; return; } // external: full redirect
    if (route === currentHash()) { renderPage(); return; }
    location.hash = route;
  }
  function setActiveTab(tab) {
    $$('.tab').forEach(function (a) { a.classList.toggle('is-active', a.getAttribute('data-tab') === tab); });
  }
  function renderPage() {
    try { stopNamesAudio(); } catch (e) {}
    var params = appParams();
    var page = currentPageName();
    var routePage = (page === 'surah' || page === 'juz') ? 'quran' : page;
    setActiveTab(routePage);
    try {
      if (page === 'home') renderHome();
      else if (page === 'names') {
        renderNames();
        var nn = parseInt(params.get('n'), 10);
        if (nn >= 1 && nn <= 99) setTimeout(function () { openNameModal(nn); }, 30);
      }
      else if (page === 'quran') renderQuranIndex();
      else if (page === 'juz') {
        var jn = parseInt(params.get('j'), 10);
        if (!(jn >= 1 && jn <= 30)) { go('/quran'); return; }
        renderJuz(jn);
      }
      else if (page === 'surah') {
        var sn = parseInt(params.get('s'), 10), sa = parseInt(params.get('a'), 10);
        if (!(sn >= 1 && sn <= 114)) { go('/quran'); return; }
        renderSurah(sn, sa > 0 ? sa : null);
      }
      else if (page === 'duas') renderDuas();
      else if (page === 'admin') renderAdmin();
      else if (page === 'bookmarks') renderBookmarks();
      else if (page === 'favorites' || page === 'favourites') renderFavourites();
      else renderHome();
    } catch (err) {
      view.innerHTML = '<div class="container page"><div class="empty"><h2 class="empty-title">Something went wrong</h2><p class="empty-sub">' + esc(err && err.message) + '</p><a class="btn btn-primary" href="index.html">Back to home</a></div></div>';
    }
    markReveals();
    initScrollEffects();
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  window.addEventListener('hashchange', function () { renderPage(); });
  window.addEventListener('popstate', function () {
    if (skipPop) { skipPop = false; return; }
    if (modalOpen) closeModal(true);
  });
  document.addEventListener('click', function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var df = t.closest('[data-fav-dua]');
    if (df) { e.preventDefault(); toggleFav('dua', df.getAttribute('data-fav-dua')); df.classList.toggle('is-on', isFav('dua', df.getAttribute('data-fav-dua'))); df.setAttribute('aria-pressed', String(isFav('dua', df.getAttribute('data-fav-dua')))); return; }
    var nf = t.closest('[data-fav-name]');
    if (nf) { e.preventDefault(); toggleFav('name', parseInt(nf.getAttribute('data-fav-name'), 10)); refreshNameCardFav(nf); return; }
    var nc = t.closest('.name-card[data-name]');
    if (nc) { openNameModal(parseInt(nc.getAttribute('data-name'), 10)); return; }
    var on = t.closest('[data-open-name]');
    if (on) {
      e.preventDefault();
      var n = parseInt(on.getAttribute('data-open-name'), 10);
      if (modalOpen) closeModal(false);
      go('names.html?n=' + n);
      return;
    }
    var od = t.closest('[data-open-dua]');
    if (od) {
      e.preventDefault();
      if (modalOpen) closeModal(false);
      go('duas.html');
      return;
    }
    var g = t.closest('[data-go]');
    if (g) {
      e.preventDefault();
      if (modalOpen) closeModal(false);
      go(g.getAttribute('data-go'));
      return;
    }
    var a = t.closest('a');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href) return;
    if (/^(https?:|mailto:|tel:|javascript:|data:|#)/i.test(href.trim())) return;
    if (a.target && a.target.toLowerCase() !== '_self' && a.target.toLowerCase() !== '') return;
    e.preventDefault();
    if (modalOpen) closeModal(false);
    go(href);
  });

  /* ------------------------------------------------------------------
     Search (names · surahs · ayat · duas)
     ------------------------------------------------------------------ */
  function fieldScore(q, pairs) {
    /* variants: exact fold, plus/without a trailing "h" (Baqara / Baqarah) */
    var variants = [q];
    if (/^[a-z0-9 ]+$/.test(q)) {
      if (q.charAt(q.length - 1) === 'h') variants.push(q.slice(0, -1));
      else variants.push(q + 'h');
    }
    var best = -1;
    for (var i = 0; i < pairs.length; i++) {
      var text = norm(pairs[i][0]); if (!text) continue;
      for (var v = 0; v < variants.length; v++) {
        var qv = variants[v];
        var at = text.indexOf(qv); if (at === -1) continue;
        var sc = pairs[i][1] - v; /* prefer the exact fold */
        if (at === 0) sc += 20; else if (text.charAt(at - 1) === ' ') sc += 10;
        if (text === qv) sc += 30;
        if (sc > best) best = sc;
      }
    }
    return best;
  }
  function searchNames(query, limit) {
    var q = norm(query);
    if (!q) return state.names.slice(0, limit || state.names.length);
    var scored = [];
    for (var i = 0; i < state.names.length; i++) {
      var it = state.names[i], sc = fieldScore(q, [[it.tr, 10], [it.en, 8], [it.d, 4], [it.ar, 10]]);
      if (/^\d+$/.test(q) && it.n === parseInt(q, 10)) sc = 100;
      if (sc >= 0) scored.push({ it: it, sc: sc });
    }
    scored.sort(function (a, b) { return b.sc - a.sc || a.it.n - b.it.n; });
    return scored.slice(0, limit || scored.length).map(function (x) { return x.it; });
  }
  function surahMatchesQuery(su, q) {
    return fieldScore(q, [[su.en, 10], [su.t, 8], [su.ar, 10]]) >= 0 || (/^\d+$/.test(q) && su.n === parseInt(q, 10));
  }
  function ensureAyahIndex() {
    if (state.ayahIndex) return state.ayahIndex;
    var idx = [];
    if (state.quran) {
      state.quran.surahs.forEach(function (su) {
        for (var i = 0; i < su.e.length; i++) {
          idx.push({ s: su.n, a: i + 1, e: norm(su.e[i]), t: norm(su.tr[i]), ar: norm(su.a[i]) });
        }
      });
    }
    state.ayahIndex = idx;
    return idx;
  }
  function searchAyat(query, limit) {
    var q = norm(query);
    if (!q || q.length < 3 || !state.quran) return [];
    var idx = ensureAyahIndex(), hits = [];
    for (var i = 0; i < idx.length; i++) {
      var r = idx[i], sc = -1;
      if (r.e.indexOf(q) !== -1) sc = 3;
      else if (r.t.indexOf(q) !== -1) sc = 2;
      else if (/(^| )/.test(q) && q.length > 2 && r.ar.indexOf(q) !== -1) sc = 1;
      if (sc > 0) {
        if ((' ' + r.e + ' ').indexOf(' ' + q) !== -1 || (' ' + r.t + ' ').indexOf(' ' + q) !== -1) sc += 5;
        hits.push({ s: r.s, a: r.a, sc: sc });
      }
    }
    hits.sort(function (a, b) { return b.sc - a.sc || a.s - b.s || a.a - b.a; });
    return hits.slice(0, limit || 6);
  }
  function searchDuas(query, limit) {
    var q = norm(query);
    if (!q) return state.duas.slice(0, limit || state.duas.length);
    var out = [];
    state.duas.forEach(function (d) {
      if (fieldScore(q, [[d.title, 10], [d.transliteration, 8], [d.english_translation, 6], [d.reference, 5], [d.category, 4], [d.arabic_text, 6]]) >= 0) out.push(d);
    });
    return out.slice(0, limit || out.length);
  }
  function parseRef(query) {
    var m = /^(\d{1,3})\s*[:\s\/.,-]\s*(\d{1,3})$/.exec(query.trim());
    if (!m || !state.quran) return null;
    var s = parseInt(m[1], 10), a = parseInt(m[2], 10);
    if (!(s >= 1 && s <= 114)) return null;
    var su = state.quran.surahs[s - 1];
    if (!(a >= 1 && a <= su.c)) return null;
    return { s: s, a: a, name: su.en, meaning: su.t };
  }
  function runSearch(query) {
    var q = query.trim();
    if (q.length < 2) return null;
    return {
      q: q,
      ref: parseRef(q),
      names: searchNames(q, 5),
      surahs: state.quran ? state.quran.surahs.filter(function (su) { return surahMatchesQuery(su, norm(q)); }).slice(0, 5) : [],
      ayat: searchAyat(q, 5),
      duas: searchDuas(q, 4)
    };
  }

  /* ------------------------------------------------------------------
     HOME
     ------------------------------------------------------------------ */
  function renderHome() {
    var last = state.last;
    var continueHtml = '';
    if (last && last.s && state.quran) {
      var su = state.quran.surahs[last.s - 1];
      if (su) {
        continueHtml =
          '<a class="continue reveal" href="surah.html?s=' + su.n + '&a=' + (last.a || 1) + '">' +
            '<span class="continue-ic">' + IC.book + '</span>' +
            '<span class="continue-txt">' +
              '<span class="eyebrow">Continue reading</span>' +
              '<span class="continue-title">Surah ' + su.n + ' · ' + esc(su.en) + ' — Ayah ' + (last.a || 1) + '</span>' +
            '</span>' +
            '<span class="continue-go">' + IC.arrowR + '</span>' +
          '</a>';
      }
    }
    var duaCount = state.duas.length;
    view.innerHTML =
      '<section class="hero">' +
        '<div class="hero-bg" aria-hidden="true"><div class="hero-img"></div><div class="hero-wash"></div></div>' +
        '<div class="hero-geo hero-geo-1" aria-hidden="true">' + IC.star8 + '</div>' +
        '<div class="hero-geo hero-geo-2" aria-hidden="true">' + IC.star8 + '</div>' +
        '<div class="hero-geo hero-geo-3" aria-hidden="true">' + IC.star8 + '</div>' +
        '<div class="container hero-in">' +
          '<div class="hero-star reveal" aria-hidden="true">' + IC.star8 + '</div>' +
          '<p class="eyebrow reveal">Assalamu ‘alaykum</p>' +
          '<h1 class="hero-title gold-text reveal">Al-Maktabah</h1>' +
          '<p class="hero-ar reveal" lang="ar" dir="rtl">المكتبة</p>' +
          '<p class="hero-sub reveal">A quiet library for your day — the Noble Qur’an with translation, the 99 Names of Allah, and duas.</p>' +
          '<div class="ornament-rule reveal" aria-hidden="true"><span class="or-line"></span><span class="or-star">' + IC.star8 + '</span><span class="or-line"></span></div>' +
          '<div class="searchbox reveal">' +
            '<span class="searchbox-ic">' + IC.search + '</span>' +
            '<input id="homeSearch" type="search" placeholder="Search surahs, ayat, names or duas…" autocomplete="off" aria-label="Search the library" />' +
            '<span class="kbd">/</span>' +
          '</div>' +
          '<div class="stat-strip reveal" role="list" aria-label="Library at a glance">' +
            '<span class="stat" role="listitem"><strong>114</strong><span>Surahs</span></span>' +
            '<span class="stat-sep" aria-hidden="true"></span>' +
            '<span class="stat" role="listitem"><strong>6,236</strong><span>Ayat</span></span>' +
            '<span class="stat-sep" aria-hidden="true"></span>' +
            '<span class="stat" role="listitem"><strong>99</strong><span>Names</span></span>' +
            '<span class="stat-sep" aria-hidden="true"></span>' +
            '<span class="stat" role="listitem"><strong>30</strong><span>Juz’</span></span>' +
          '</div>' +
          '<div id="homeResults" class="gresults hidden"></div>' +
        '</div>' +
      '</section>' +
      '<div class="container home-body">' +
        continueHtml +
        '<div class="coll-grid">' +
          '<a class="coll card reveal" href="names.html">' +
            '<span class="coll-ic">' + IC.names + '</span>' +
            '<h2 class="coll-title">99 Names of Allah</h2>' +
            '<p class="coll-desc">The most beautiful names, with their meanings.</p>' +
            '<span class="coll-meta">Explore ' + IC.arrowR + '</span>' +
          '</a>' +
          '<a class="coll card reveal" href="quran.html">' +
            '<span class="coll-ic">' + IC.book + '</span>' +
            '<h2 class="coll-title">The Noble Qur’an</h2>' +
            '<p class="coll-desc">All 114 surahs and 6,236 ayat — Arabic, transliteration and translation.</p>' +
            '<span class="coll-meta">Read ' + IC.arrowR + '</span>' +
          '</a>' +
          '<a class="coll card reveal" href="duas.html">' +
            '<span class="coll-ic">' + IC.heart + '</span>' +
            '<h2 class="coll-title">Duas &amp; Dhikr</h2>' +
            '<p class="coll-desc">' + (duaCount ? duaCount + ' saved supplication' + (duaCount === 1 ? '' : 's') + ' with meanings.' : 'Supplications with meanings — add your own anytime.') + '</p>' +
            '<span class="coll-meta">Browse ' + IC.arrowR + '</span>' +
          '</a>' +
        '</div>' +
      '</div>';

    var input = $('#homeSearch'), resBox = $('#homeResults');
    var doSearch = debounce(function () {
      var q = input.value;
      if (q.trim().length < 2) { resBox.classList.add('hidden'); resBox.innerHTML = ''; return; }
      var r = runSearch(q);
      resBox.innerHTML = renderSearchResults(r);
      resBox.classList.remove('hidden');
    }, 160);
    input.addEventListener('input', doSearch);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var first = resBox.querySelector('a[href]');
        if (first) { closeModal(false); go(first.getAttribute('href')); }
      }
    });
  }

  function renderSearchResults(r) {
    if (!r) return '';
    var html = '', total = r.names.length + r.surahs.length + r.ayat.length + r.duas.length + (r.ref ? 1 : 0);
    if (!total) {
      return '<div class="sr-group"><div class="sr-more">No matches for “' + esc(r.q) + '”. Try a surah name (e.g. “Kahf”), a reference (e.g. “2:255”), or a word like “mercy”.</div></div>';
    }
    if (r.ref) {
      html += '<div class="sr-group"><div class="sr-head"><span>Go to ayah</span><span>1</span></div>' +
        '<a class="sr-item" href="surah.html?s=' + r.ref.s + '&a=' + r.ref.a + '">' +
          '<span class="sr-no">' + r.ref.s + ':' + r.ref.a + '</span>' +
          '<span class="sr-main"><strong>' + esc(r.ref.name) + ' — Ayah ' + r.ref.a + '</strong><span>' + esc(r.ref.meaning) + '</span></span>' +
          '<span class="sr-go">' + IC.arrowR + '</span></a></div>';
    }
    if (r.surahs.length) {
      html += '<div class="sr-group"><div class="sr-head"><span>Surahs</span><span>' + r.surahs.length + '</span></div>';
      r.surahs.forEach(function (su) {
        html += '<a class="sr-item" href="surah.html?s=' + su.n + '">' +
          '<span class="sr-no">' + su.n + '</span>' +
          '<span class="sr-ar" lang="ar" dir="rtl">' + esc(su.ar) + '</span>' +
          '<span class="sr-main"><strong>' + highlight(su.en, r.q) + '</strong><span>' + highlight(su.t, r.q) + ' · ' + su.c + ' ayat · ' + (su.r === 'M' ? 'Meccan' : 'Medinan') + '</span></span>' +
          '<span class="sr-go">' + IC.arrowR + '</span></a>';
      });
      html += '</div>';
    }
    if (r.ayat.length) {
      html += '<div class="sr-group"><div class="sr-head"><span>Ayat</span><span>' + r.ayat.length + '</span></div>';
      r.ayat.forEach(function (hit) {
        var su = state.quran.surahs[hit.s - 1];
        var raw = su.e[hit.a - 1];
        html += '<a class="sr-item" href="surah.html?s=' + hit.s + '&a=' + hit.a + '">' +
          '<span class="sr-no">' + hit.s + ':' + hit.a + '</span>' +
          '<span class="sr-main"><strong>' + esc(su.en) + '</strong><span>' + highlight(snippet(raw, r.q, 80), r.q) + '</span></span>' +
          '<span class="sr-go">' + IC.arrowR + '</span></a>';
      });
      html += '</div>';
    }
    if (r.names.length) {
      html += '<div class="sr-group"><div class="sr-head"><span>Names of Allah</span><span>' + r.names.length + '</span></div>';
      r.names.forEach(function (nm) {
        html += '<a class="sr-item" href="names.html" data-open-name="' + nm.n + '">' +
          '<span class="sr-no">' + nm.n + '</span>' +
          '<span class="sr-ar" lang="ar" dir="rtl">' + esc(nm.ar) + '</span>' +
          '<span class="sr-main"><strong>' + highlight(nm.tr, r.q) + '</strong><span>' + highlight(nm.en, r.q) + '</span></span>' +
          '<span class="sr-go">' + IC.arrowR + '</span></a>';
      });
      html += '</div>';
    }
    if (r.duas.length) {
      html += '<div class="sr-group"><div class="sr-head"><span>Duas</span><span>' + r.duas.length + '</span></div>';
      r.duas.forEach(function (d) {
        html += '<a class="sr-item" href="duas.html" data-open-dua="' + esc(d.id) + '">' +
          '<span class="sr-no">' + IC.heart.replace('width="22" height="22"', 'width="14" height="14"') + '</span>' +
          '<span class="sr-main"><strong>' + highlight(d.title, r.q) + '</strong><span>' + highlight(snippet(d.english_translation, r.q, 70), r.q) + '</span></span>' +
          '<span class="sr-go">' + IC.arrowR + '</span></a>';
      });
      html += '</div>';
    }
    return html;
  }

  /* ------------------------------------------------------------------
     Asma ul Husna (99 names) — audio
     ------------------------------------------------------------------ */
  var NAMES_AUDIO_SRC = 'assets/names/asma-ul-husna.mp3';
  var namesAudio = null;
  var namesPlaying = false;

  function paintNamesPlayUI() {
    var tgl = $('#namesBarPlay'), stopBtn = $('#namesBarStop'), lbl = $('#namesPlayerLabel');
    if (tgl) {
      tgl.innerHTML = namesPlaying ? IC.pause : IC.play;
      tgl.setAttribute('aria-label', namesPlaying ? 'Pause Asma ul Husna' : 'Play Asma ul Husna — all 99 names');
      tgl.setAttribute('aria-pressed', String(namesPlaying));
    }
    if (stopBtn) stopBtn.disabled = !namesPlaying;
    if (lbl) lbl.textContent = namesPlaying ? 'Now playing — all 99 names' : 'Asma ul Husna — all 99 names';
  }

  function stopNamesAudio() {
    if (namesAudio) { try { namesAudio.pause(); } catch (e) {} try { namesAudio.currentTime = 0; } catch (e) {} }
    var oldAudio = namesAudio; namesAudio = null;
    oldAudio && (oldAudio.onended = null);
    namesPlaying = false;
    paintNamesPlayUI();
  }

  function playNamesAudio() {
    if (namesAudio && namesPlaying && !namesAudio.paused) {
      /* tap again = pause */
      namesAudio.pause();
      namesPlaying = false;
      paintNamesPlayUI();
      return;
    }
    stopNamesAudio();
    var a = new Audio(NAMES_AUDIO_SRC);
    namesAudio = a; namesPlaying = true;
    a.onended = function () {
      namesPlaying = false;
      if (namesAudio === a) namesAudio = null;
      paintNamesPlayUI();
    };
    var audioErrNotified = false;
    function notifyAudioError() {
      if (audioErrNotified) return;
      audioErrNotified = true;
      if (namesAudio === a) { namesAudio = null; namesPlaying = false; paintNamesPlayUI(); }
      toast('Audio is not available yet — add the Asma ul Husna recording to the site.', true);
    }
    a.onerror = notifyAudioError;
    a.play().catch(notifyAudioError);
    paintNamesPlayUI();
  }

  /* ------------------------------------------------------------------
     99 NAMES
     ------------------------------------------------------------------ */
  function renderNames() {
    view.innerHTML =
      '<div class="container page">' +
        '<div class="page-head">' +
          '<p class="eyebrow" id="namesEyebrow">The 99 names of Allah</p>' +
          '<h1 class="page-title">Asma ul Husna</h1>' +
          '<p class="page-ar" lang="ar" dir="rtl">أَسْمَاءُ اللَّهِ الْحُسْنَى</p>' +
          '<p class="page-sub">The most beautiful names — with their meanings and a short reflection. Tap any name to read it larger, or press play to hear the full reading of all 99 names.</p>' +
        '</div>' +
        '<div class="names-player" role="group" aria-label="Asma ul Husna — play the full reading of all 99 names">' +
          '<button type="button" class="names-player-btn" id="namesBarPlay" aria-label="Play Asma ul Husna — all 99 names" aria-pressed="false"></button>' +
          '<button type="button" class="names-player-stop" id="namesBarStop" aria-label="Stop the reading" disabled>' + IC.stop + '</button>' +
          '<span class="names-player-label" id="namesPlayerLabel" aria-live="polite">Asma ul Husna — all 99 names</span>' +
        '</div>' +
        '<div class="toolbar">' +
          '<label class="field"><span class="field-ic">' + IC.search + '</span>' +
            '<input id="nameSearch" type="search" placeholder="Search by name or meaning…" autocomplete="off" value="' + esc(state.ui.namesQ) + '" /></label>' +
          '<div class="toolbar-right"><span class="count" id="namesCount"></span></div>' +
        '</div>' +
        '<div class="names-grid" id="namesGrid" dir="rtl"></div>' +
        '<p class="name-note">Listed in the order narrated in Jami‘ at-Tirmidhi. Meanings are simplified for easy reading.</p>' +
      '</div>';
    fillNamesGrid();
    var grid = $('#namesGrid');
    grid.addEventListener('keydown', function (e) {
      if (e.target.classList && e.target.classList.contains('name-card') && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault(); openNameModal(parseInt(e.target.getAttribute('data-name'), 10));
      }
    });
    var input = $('#nameSearch');
    input.addEventListener('input', debounce(function () { state.ui.namesQ = input.value; fillNamesGrid(); }, 120));
    var tPlay = $('#namesBarPlay'), tStop = $('#namesBarStop');
    if (tPlay) tPlay.addEventListener('click', function () { playNamesAudio(); });
    if (tStop) tStop.addEventListener('click', function () { stopNamesAudio(); });
    tPlay && (tPlay.innerHTML = IC.play);
    paintNamesPlayUI();
  }
  function refreshNameCardFav(btn) {
    var card = btn && btn.closest ? btn.closest('.name-card[data-name]') : null;
    if (!card) return;
    var n = parseInt(card.getAttribute('data-name'), 10);
    var star = card.querySelector('[data-fav-name]');
    if (!star) return;
    var on = isFav('name', n);
    star.classList.toggle('is-on', on);
    star.setAttribute('aria-pressed', String(on));
  }

  function fillNamesGrid() {
    var list = searchNames(state.ui.namesQ);
    var grid = $('#namesGrid'), count = $('#namesCount'), eyebrow = $('#namesEyebrow');
    if (!grid) return;
    count.textContent = state.ui.namesQ ? list.length + ' of 99 names' : '99 names';
    if (eyebrow) eyebrow.textContent = list.length === 99 ? 'The 99 names of Allah' : list.length + ' of 99 names';
    if (!list.length) {
      grid.innerHTML = '<div class="sr-group" style="grid-column:1/-1"><div class="sr-more">No name matches “' + esc(state.ui.namesQ) + '”. Try “merciful”, “king” or a number.</div></div>';
      return;
    }
    grid.innerHTML = list.map(function (nm) {
      var on = isFav('name', nm.n);
      return '<div class="name-card reveal" data-name="' + nm.n + '" role="button" tabindex="0" aria-label="' + nm.n + '. ' + esc(nm.tr) + ' — ' + esc(nm.en) + '">' +
        '<button type="button" class="name-fav' + (on ? ' is-on' : '') + '" data-fav-name="' + nm.n + '" aria-label="Favourite ' + esc(nm.tr) + '" aria-pressed="' + on + '">' + IC.favStar + '</button>' +
        '<span class="name-num">' + nm.n + '</span>' +
        '<span class="name-ar" lang="ar" dir="rtl">' + esc(nm.ar) + '</span>' +
        '<span class="name-tr">' + esc(nm.tr) + '</span>' +
        '<span class="name-en">' + esc(nm.en) + '</span>' +
      '</div>';
    }).join('');
    paintNamesPlayUI();
  }
  function openNameModal(n, isNested) {
    var nm = state.names[n - 1]; if (!nm) return;
    var inner =
      '<div class="name-modal">' +
        '<span class="nm-index">Name ' + nm.n + ' of 99</span>' +
        '<div class="nm-ar" lang="ar" dir="rtl">' + esc(nm.ar) + '</div>' +
        '<div class="nm-tr">' + esc(nm.tr) + '</div>' +
        '<div class="nm-en">' + esc(nm.en) + '</div>' +
        '<p class="nm-desc">' + esc(nm.d) + '</p>' +
        '<div class="nm-nav">' +
          '<button type="button" class="btn btn-outline" data-name-step="-1"' + (nm.n <= 1 ? ' disabled' : '') + '>' + IC.arrowL + ' Previous</button>' +
          '<button type="button" class="btn btn-outline" data-name-step="1"' + (nm.n >= 99 ? ' disabled' : '') + '>Next ' + IC.arrowR + '</button>' +
        '</div>' +
      '</div>';
    var html = modalShell(inner, 'modal-name', nm.tr);
    if (isNested && modalOpen) {
      modalRoot.innerHTML = html; /* swap content, keep the same history entry */
    } else {
      openModal(html);
    }
    var m = modalRoot.querySelector('.modal');
    m.addEventListener('click', function (e) {
      var b = e.target.closest('[data-name-step]'); if (!b) return;
      var next = n + parseInt(b.getAttribute('data-name-step'), 10);
      if (next >= 1 && next <= 99) openNameModal(next, true);
    });
  }

  /* ------------------------------------------------------------------
     QUR'AN INDEX
     ------------------------------------------------------------------ */
  function renderQuranIndex() {
    if (!state.quran) {
      view.innerHTML = '<div class="container page"><div class="boot"><div class="spinner"></div></div></div>';
      loadQuran().then(function () { renderQuranIndex(); }).catch(function (err) {
        view.innerHTML = '<div class="container page"><div class="empty"><h2 class="empty-title">Could not open the Qur’an</h2><p class="empty-sub">' + esc(err.message) + '</p></div></div>';
      });
      return;
    }
    var params = appParams();
    if (params.get('view') === 'juz' || params.get('view') === 'surah') state.ui.quranView = params.get('view');
    var mode = state.ui.quranView === 'juz' ? 'juz' : 'surah';
    state.ui.quranView = mode;
    view.innerHTML =
      '<div class="container page">' +
        '<div class="page-head">' +
          '<p class="eyebrow">114 surahs · 30 juz’ · 6,236 ayat</p>' +
          '<h1 class="page-title">The Noble Qur’an</h1>' +
          '<p class="page-ar" lang="ar" dir="rtl">الْقُرْآنُ الْكَرِيمُ</p>' +
          '<p class="page-sub">Read by surah or by juz’, with recitation for every ayah.</p>' +
        '</div>' +
        '<div class="qview-bar"><div class="seg" role="group" aria-label="Choose how to browse the Qur’an">' +
          '<button type="button" data-qv="surah"' + (mode === 'surah' ? ' class="is-on"' : '') + '>Surah view</button>' +
          '<button type="button" data-qv="juz"' + (mode === 'juz' ? ' class="is-on"' : '') + '>Juz’ view</button>' +
        '</div></div>' +
        '<div id="qBody"></div>' +
      '</div>';
    $$('[data-qv]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.ui.quranView = b.getAttribute('data-qv');
        $$('[data-qv]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        try { history.replaceState(null, '', '#/quran?view=' + state.ui.quranView); } catch (err) {}
        drawQuranBody();
      });
    });
    drawQuranBody();
  }
  function drawQuranBody() {
    var body = $('#qBody'); if (!body) return;
    if (state.ui.quranView === 'juz') { body.innerHTML = juzGridHtml(); return; }
    body.innerHTML =
      '<div class="toolbar">' +
        '<label class="field"><span class="field-ic">' + IC.search + '</span>' +
          '<input id="surahSearch" type="search" placeholder="Search surah by name or number…" autocomplete="off" value="' + esc(state.ui.surahQ) + '" /></label>' +
        '<div class="toolbar-right">' +
          '<div class="seg" role="group" aria-label="Filter by revelation place">' +
            '<button type="button" data-sf="all">All</button>' +
            '<button type="button" data-sf="M">Meccan</button>' +
            '<button type="button" data-sf="D">Medinan</button>' +
          '</div>' +
          '<span class="count" id="surahCount"></span>' +
        '</div>' +
      '</div>' +
      '<div class="surah-grid" id="surahGrid" dir="rtl"></div>';
    bindSurahFilterButtons();
    var grid = $('#surahGrid');
    if (grid && !grid.dataset.favBound) {
      grid.dataset.favBound = '1';
      grid.addEventListener('click', function (e) {
        var star = e.target.closest ? e.target.closest('[data-surah-fav]') : null;
        if (!star) return;
        e.preventDefault(); e.stopPropagation();
        var sn = parseInt(star.getAttribute('data-surah-fav'), 10);
        var added = toggleFav('surah', sn);
        star.classList.toggle('is-on', added);
        star.setAttribute('aria-pressed', String(added));
        toast(added ? 'Surah ' + sn + ' added to favourites.' : 'Surah ' + sn + ' removed from favourites.');
      });
    }
    fillSurahGrid();
    var input = $('#surahSearch');
    input.addEventListener('input', debounce(function () { state.ui.surahQ = input.value; fillSurahGrid(); }, 120));
  }
  function bindSurahFilterButtons() {
    $$('[data-sf]').forEach(function (b) {
      b.classList.toggle('is-on', b.getAttribute('data-sf') === state.ui.surahFilter);
      b.addEventListener('click', function () {
        state.ui.surahFilter = b.getAttribute('data-sf');
        $$('[data-sf]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        fillSurahGrid();
      });
    });
  }
  function fillSurahGrid() {
    var grid = $('#surahGrid'), count = $('#surahCount');
    if (!grid || !state.quran) return;
    var q = norm(state.ui.surahQ), f = state.ui.surahFilter;
    var list = state.quran.surahs.filter(function (su) {
      if (f !== 'all' && su.r !== f) return false;
      if (!q) return true;
      return surahMatchesQuery(su, q);
    });
    count.textContent = list.length === 114 ? '114 surahs' : list.length + ' of 114';
    if (!list.length) {
      grid.innerHTML = '<div class="sr-group" style="grid-column:1/-1"><div class="sr-more">No surah matches “' + esc(state.ui.surahQ) + '”.</div></div>';
      return;
    }
    grid.innerHTML = list.map(function (su) {
      var on = isFav('surah', su.n);
      return '<div class="surah-card reveal" data-surah-n="' + su.n + '">' +
        '<a class="surah-link" href="surah.html?s=' + su.n + '">' +
          '<span class="surah-no">' + su.n + '</span>' +
          '<span class="surah-txt">' +
            '<span class="surah-name">' + highlight(su.en, state.ui.surahQ) + '</span>' +
            '<span class="surah-mean">' + highlight(su.t, state.ui.surahQ) + '</span>' +
            '<span class="surah-meta"><span class="pill pill-' + (su.r === 'M' ? 'meccan' : 'medinan') + '">' + (su.r === 'M' ? 'Meccan' : 'Medinan') + '</span><span>' + su.c + ' ayat</span></span>' +
          '</span>' +
          '<span class="surah-ar" lang="ar" dir="rtl">' + esc(su.ar) + '</span>' +
        '</a>' +
        '<button type="button" class="surah-fav' + (on ? ' is-on' : '') + '" data-surah-fav="' + su.n + '" aria-pressed="' + on + '" aria-label="Favourite ' + esc(su.en) + '" title="Favourite this surah">' + IC.favStar + '</button>' +
      '</div>';
    }).join('');
  }

  /* ------------------------------------------------------------------
     SURAH READER
     ------------------------------------------------------------------ */
  var AR_SIZES = [1.55, 1.8, 2.05, 2.35, 2.7];
  /* Qaaris (reciters) on everyayah.com — folder names are verified by other apps' sources. */
  var QAARIS = [
    { key: 'Alafasy', name: 'Mishary Rashid Alafasy', folder: 'Alafasy_128kbps' },
    { key: 'Husary', name: 'Mahmoud Khalil Al-Husary', folder: 'Husary_128kbps' },
    { key: 'HusaryMuallim', name: 'Abdul Rahman Al-Husary (Muallim)', folder: 'Husary_Muallim_128kbps' },
    { key: 'MinshawyMurattal', name: 'Minshawy (Murattal)', folder: 'Minshawy_Murattal_128kbps' },
    { key: 'AbdulBasitMurattal', name: 'Abdul Basit (Murattal)', folder: 'Abdul_Basit_Murattal_192kbps' },
    { key: 'AbdulBasitMujawwad', name: 'Abdul Basit (Mujawwad)', folder: 'Abdul_Basit_Mujawwad_128kbps' },
    { key: 'AbdurrahmaanAsSudais', name: 'Abdurrahmaan As-Sudais', folder: 'Abdurrahmaan_As-Sudais_192kbps' },
    { key: 'AbuBakrAshShaatree', name: 'Abu Bakr Ash-Shaatree', folder: 'Abu_Bakr_Ash-Shaatree_128kbps' },
    { key: 'NasserAlqatami', name: 'Nasser Alqatami', folder: 'Nasser_Alqatami_128kbps' },
    { key: 'YasserAdDussary', name: 'Yasser Ad-Dussary', folder: 'Yasser_Ad-Dussary_128kbps' },
    { key: 'HaniRifai', name: 'Hani Rifai', folder: 'Hani_Rifai_192kbps' },
    { key: 'Ghamadi', name: 'Saad Al-Ghamadi', folder: 'Ghamadi_40kbps' },
    { key: 'Hudhaify', name: 'Hudhaify', folder: 'Hudhaify_128kbps' },
    { key: 'MaherAlMuaiqly', name: 'Maher Al-Muaiqly', folder: 'Maher_AlMuaiqly_64kbps' },
    { key: 'MinshawyMujawwad', name: 'Minshawy (Mujawwad)', folder: 'Minshawy_Mujawwad_192kbps' },
    { key: 'MuhammadAyyoub', name: 'Muhammad Ayyoub', folder: 'Muhammad_Ayyoub_128kbps' },
    { key: 'SaoodAshShuraym', name: 'Saood Ash-Shuraym', folder: 'Saood_ash-Shuraym_128kbps' }
  ];
  var PLAY_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  function qaariFolder() {
    var k = state.settings && state.settings.qaari;
    for (var i = 0; i < QAARIS.length; i++) if (QAARIS[i].key === k) return QAARIS[i].folder;
    return QAARIS[0].folder;
  }
  function audioBase() { return 'https://everyayah.com/data/' + qaariFolder() + '/'; }
  function qaariName() {
    var k = state.settings && state.settings.qaari;
    for (var i = 0; i < QAARIS.length; i++) if (QAARIS[i].key === k) return QAARIS[i].name;
    return QAARIS[0].name;
  }
  function getSpeed() {
    var v = parseFloat(state.settings && state.settings.speed);
    if (!(v > 0)) return 1;
    if (v < 0.25) return 0.25;
    if (v > 2) return 2;
    return v;
  }
  function applySpeed(a) { try { if (a) a.playbackRate = getSpeed(); } catch (e) {} }
  var ayahAudio = null, ayahBtn = null;
  function setPlayLabel(btn, playing) {
    if (!btn) return;
    btn.classList.toggle('is-playing', playing);
    btn.textContent = playing ? 'Pause' : 'Listen';
  }
  function stopAyahAudio() {
    if (ayahAudio) { ayahAudio.pause(); setPlayLabel(ayahBtn, false); ayahAudio = null; ayahBtn = null; }
  }
  function toggleAyahAudio(btn) {
    if (ayahAudio && ayahBtn === btn) {
      if (ayahAudio.paused) ayahAudio.play(); else ayahAudio.pause();
      return;
    }
    stopAyahAudio(); stopPlaylist();
    var sn = parseInt(btn.getAttribute('data-sn'), 10), an = parseInt(btn.getAttribute('data-a'), 10);
    var url = (sn >= 1 && an >= 1) ? audioUrl(sn, an) : btn.getAttribute('data-audio');
    var a = new Audio(url);
    applySpeed(a);
    ayahAudio = a; ayahBtn = btn;
    a.addEventListener('play', function () { setPlayLabel(btn, true); });
    a.addEventListener('pause', function () { setPlayLabel(btn, false); });
    a.addEventListener('ended', function () { setPlayLabel(btn, false); });
    a.play().catch(function () { setPlayLabel(btn, false); toast('Could not play this ayah audio.', true); });
  }
  function playAyahStandalone(url) {
    stopAyahAudio(); stopPlaylist();
    var a = new Audio(url); applySpeed(a);
    ayahAudio = a; ayahBtn = null;
    a.addEventListener('ended', function () { if (ayahAudio === a) { ayahAudio = null; ayahBtn = null; } });
    a.play().catch(function () { if (ayahAudio === a) { ayahAudio = null; } toast('Could not play this ayah audio.', true); });
  }
  /* ------------------------------------------------------------------
     Recitation playlist (plays ayah audio one after another)
     ------------------------------------------------------------------ */
  function audioUrl(sn, an) { return audioBase() + String(sn).padStart(3, '0') + String(an).padStart(3, '0') + '.mp3'; }
  var playlist = null;
  function stopPlaylist() {
    var p = playlist; if (!p) return;
    playlist = null;
    if (p.audio) { p.audio.onended = null; p.audio.onerror = null; try { p.audio.pause(); } catch (e) {} }
    if (p.ui && p.ui.onStop) p.ui.onStop();
  }
  function playlistAt(p, i) {
    if (playlist !== p) return;
    if (i >= p.items.length) { stopPlaylist(); return; }
    p.idx = i; p.paused = false;
    if (p.ui.onIndex) p.ui.onIndex(i);
    var it = p.items[i];
    var url = (it && it.sn != null && it.an != null) ? audioUrl(it.sn, it.an) : (it && it.url);
    var a = new Audio(url); p.audio = a; applySpeed(a);
    a.onended = function () { playlistAt(p, i + 1); };
    a.onerror = function () { if (playlist === p) { toast('Could not load the recitation. Check your connection.', true); stopPlaylist(); } };
    a.play().catch(function () { if (playlist === p) { toast('Could not play the recitation.', true); stopPlaylist(); } });
  }
  function togglePlaylist(key, items, ui) {
    var p = playlist;
    if (p && p.key === key) {
      if (p.paused) { p.paused = false; if (p.audio) p.audio.play().catch(function () {}); if (ui.onResume) ui.onResume(); }
      else { p.paused = true; if (p.audio) p.audio.pause(); if (ui.onPause) ui.onPause(); }
      return;
    }
    stopAyahAudio(); stopPlaylist();
    playlist = { key: key, items: items, idx: 0, audio: null, paused: false, ui: ui };
    playlistAt(playlist, 0);
  }
  function bindPlaylistControls(o) {
    var playBtns = o.playBtns || [o.playBtn];
    var stopBtns = o.stopBtns || [o.stopBtn];
    var mark = function (i) {
      $$('.is-now', o.root).forEach(function (e) { e.classList.remove('is-now'); });
      if (i < 0) return;
      var el = o.el(i);
      if (el) { el.classList.add('is-now'); try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} }
    };
    var setPlay = function (playing) {
      playBtns.forEach(function (b) {
        if (!b) return;
        if (o.iconMode) {
          b.innerHTML = playing ? IC.pause : IC.play;
          b.setAttribute('aria-label', playing ? 'Pause recitation' : (o.startLabel || 'Play'));
          b.setAttribute('aria-pressed', String(playing));
        } else {
          b.textContent = playing ? 'Pause' : o.startLabel;
        }
      });
    };
    var setStopDisabled = function (d) {
      stopBtns.forEach(function (b) { if (b) b.disabled = d; });
    };
    var ui = {
      onIndex: function (i) { setPlay(true); o.nowEl.textContent = o.label(i); setStopDisabled(false); mark(i); },
      onPause: function () { setPlay(false); setStopDisabled(false); },
      onResume: function () { setPlay(true); },
      onStop: function () { setPlay(false); setStopDisabled(true); o.nowEl.textContent = ''; mark(-1); }
    };
    if (o.iconMode && playBtns[0]) { setPlay(false); }
    playBtns.forEach(function (b) { if (b) b.addEventListener('click', function () { togglePlaylist(o.key, o.items, ui); }); });
    stopBtns.forEach(function (b) { if (b) b.addEventListener('click', function () { stopPlaylist(); }); });
  }

  /* ------------------------------------------------------------------
     Qaari + playback-speed selects (shared by surah and juz readers)
     ------------------------------------------------------------------ */
  function qaariSpeedHtml() {
    var qOpts = QAARIS.map(function (q) {
      return '<option value="' + q.key + '"' + (q.key === state.settings.qaari ? ' selected' : '') + '>' + esc(q.name) + '</option>';
    }).join('');
    var sOpts = PLAY_SPEEDS.map(function (v) {
      return '<option value="' + v + '"' + (Math.abs(v - getSpeed()) < 0.001 ? ' selected' : '') + '>' + v + '×</option>';
    }).join('');
    return '<div class="tool-group">' +
      '<label class="jump" for="qaariSel"><span>Qaari</span>' +
        '<select id="qaariSel" class="select" aria-label="Recitation voice">' + qOpts + '</select>' +
      '</label>' +
      '<label class="jump" for="speedSel"><span>Speed</span>' +
        '<select id="speedSel" class="select" aria-label="Playback speed">' + sOpts + '</select>' +
      '</label>' +
    '</div>';
  }
  function bindQaariSpeedControls() {
    var sel = $('#qaariSel');
    if (sel) sel.addEventListener('change', function () {
      state.settings.qaari = getSelectValue(sel, QAARIS[0].key);
      store.set('alm_settings', state.settings);
      toast('Voice: ' + qaariName());
    });
    var sp = $('#speedSel');
    if (sp) sp.addEventListener('change', function () {
      var v = parseFloat(getSelectValue(sp, '1'));
      state.settings.speed = v > 0 ? v : 1;
      store.set('alm_settings', state.settings);
      if (ayahAudio) applySpeed(ayahAudio);
      if (playlist && playlist.audio) applySpeed(playlist.audio);
    });
  }

  /* ------------------------------------------------------------------
     Long-press on a verse in full mode — bookmark/listen/dua popover
     ------------------------------------------------------------------ */
  var lpPopover = null, lpCleanup = null;
  function closeLongPressPopover() {
    if (lpPopover) { lpPopover.remove(); lpPopover = null; }
    if (lpCleanup) { lpCleanup(); lpCleanup = null; }
  }
  function openVersePopover(verseEl, opts) {
    closeLongPressPopover();
    var pop = document.createElement('div');
    pop.className = 'lp-popover';
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-label', opts.title);
    var title = document.createElement('p');
    title.className = 'lp-title';
    title.textContent = opts.title || 'Verse';
    pop.appendChild(title);
    function addBtn(icon, label, onClick) {
      if (!onClick) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lp-btn';
      b.innerHTML = icon + '<span>' + esc(label) + '</span>';
      b.addEventListener('click', function () {
        closeLongPressPopover();
        if (onClick) onClick();
      });
      pop.appendChild(b);
    }
    addBtn(IC.play, opts.listenLabel || 'Listen', opts.onListen);
    addBtn(IC.bookmark, opts.bookmarkLabel || 'Bookmark this ayah', opts.onBookmark);
    if (opts.onAddDua) addBtn(IC.heart, opts.addDuaLabel || 'Add as dua', opts.onAddDua);
    document.body.appendChild(pop);
    lpPopover = pop;
    var r = verseEl.getBoundingClientRect();
    pop.style.visibility = 'hidden';
    pop.style.position = 'fixed';
    pop.style.left = '0px';
    pop.style.top = '0px';
    var pw = pop.offsetWidth || 220, ph = pop.offsetHeight || 140;
    var vw = window.innerWidth || document.documentElement.clientWidth || 800;
    var vh = window.innerHeight || document.documentElement.clientHeight || 700;
    var left = Math.min(Math.max(10, r.left + r.width / 2 - pw / 2), Math.max(10, vw - pw - 10));
    var top = r.bottom + 10;
    if (top + ph > vh - 12) top = Math.max(10, r.top - ph - 10);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.visibility = '';
    function outside(e) { if (pop && !pop.contains(e.target)) closeLongPressPopover(); }
    function onKey(e) { if (e.key === 'Escape') closeLongPressPopover(); }
    function onScroll() { closeLongPressPopover(); }
    document.addEventListener('click', outside, true);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll, true);
    lpCleanup = function () {
      document.removeEventListener('click', outside, true);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll, true);
    };
  }
  function bindVerseLongPress(scope, optsFactory) {
    $$('.fs-ay', scope).forEach(function (el) {
      var timer = null, startX = 0, startY = 0, fired = false, active = false;
      function cancel() { active = false; if (timer) { clearTimeout(timer); timer = null; } }
      el.addEventListener('pointerdown', function (e) {
        fired = false;
        if (e.button != null && e.button !== 0) return;
        startX = e.clientX; startY = e.clientY;
        active = true;
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () {
          if (!active) return;
          var opts = optsFactory(el);
          fired = true;
          if (timer) { clearTimeout(timer); timer = null; }
          active = false;
          if (!opts || (!opts.onListen && !opts.onBookmark && !opts.onAddDua)) return;
          closeLongPressPopover();
          if (navigator.vibrate) { try { navigator.vibrate(25); } catch (e2) {} }
          openVersePopover(el, opts);
        }, 480);
      });
      el.addEventListener('pointermove', function (e) {
        if (!active) return;
        if (Math.abs((e.clientX || 0) - startX) > 12 || Math.abs((e.clientY || 0) - startY) > 12) cancel();
      });
      el.addEventListener('pointerup', cancel);
      el.addEventListener('pointercancel', cancel);
      el.addEventListener('pointerleave', cancel);
      el.addEventListener('contextmenu', function (e) { if (fired || active) e.preventDefault(); });
    });
  }


  /* -------- paged full reading: 15 verses per page -------- */
  var FS_VERSES_PER_PAGE = 15;
  function fsPartsHtml(parts) {
    var pages = [], cur = '', v = 0;
    parts.forEach(function (item) {
      var isVerse = !!item.v;
      if (v >= FS_VERSES_PER_PAGE && cur !== '') { pages.push(cur); cur = ''; v = 0; }
      cur += item.h;
      if (isVerse) v++;
    });
    if (cur !== '') pages.push(cur);
    if (!pages.length) pages = [''];
    return pages.map(function (html, i) {
      return '<div class="fs-page' + (i === 0 ? ' is-now' : '') + '" data-fs-page="' + i + '" role="group" aria-label="Page ' + (i + 1) + '">' + html + '</div>';
    }).join('');
  }
  function fsPagerHtml(id) {
    return '<div class="fs-pager" id="' + id + '" role="group" aria-label="Reading pages">' +
      '<button type="button" class="fs-pg-btn" data-fs-pg="-1" aria-label="Previous page">' + IC.arrowL + ' Prev</button>' +
      '<span class="fs-pg-label" aria-live="polite"></span>' +
      '<button type="button" class="fs-pg-btn" data-fs-pg="1" aria-label="Next page">Next ' + IC.arrowR + '</button></div>';
  }
  function initFsPages(textEl, pagerEl) {
    if (!textEl || !pagerEl) return null;
    var pages = textEl.querySelectorAll('.fs-page');
    var total = pages.length, cur = 0;
    function apply() {
      pages.forEach(function (p, i) { p.classList.toggle('is-now', i === cur); });
      var label = pagerEl.querySelector('.fs-pg-label');
      if (label) label.textContent = total > 1 ? ((cur + 1) + ' / ' + total) : '';
      var prevBtn = pagerEl.querySelector('[data-fs-pg="-1"]'), nextBtn = pagerEl.querySelector('[data-fs-pg="1"]');
      if (prevBtn) prevBtn.disabled = cur <= 0;
      if (nextBtn) nextBtn.disabled = cur >= total - 1;
      pagerEl.style.display = total > 1 ? '' : 'none';
    }
    function go(i) {
      var n = Math.max(0, Math.min(total - 1, i));
      cur = n; apply();
    }
    function goToEl(el) {
      var pg = el && el.closest ? el.closest('.fs-page') : null;
      if (!pg) return;
      var idx = -1;
      for (var i = 0; i < pages.length; i++) if (pages[i] === pg) { idx = i; break; }
      if (idx >= 0 && idx !== cur) go(idx);
    }
    pagerEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-fs-pg]') : null;
      if (!b) return;
      go(cur + parseInt(b.getAttribute('data-fs-pg'), 10));
    });
    apply();
    return { go: go, goToEl: goToEl, get: function () { return cur; } };
  }

  /* ------------------------------------------------------------------
     Juz’ (30 parts): where each juz starts, and its ayat per surah
     ------------------------------------------------------------------ */
  var JUZ_START = [[1,1],[2,142],[2,253],[3,92],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
  function juzSegments(j) {
    var st = JUZ_START[j - 1], en = j < 30 ? JUZ_START[j] : [115, 1];
    var out = [], lastS = Math.min(en[0], 114);
    for (var s = st[0]; s <= lastS; s++) {
      var su = state.quran.surahs[s - 1];
      var from = s === st[0] ? st[1] : 1;
      var to = s === en[0] ? en[1] - 1 : su.c;
      if (to >= from) out.push({ su: su, from: from, to: to });
    }
    return out;
  }
  function juzGridHtml() {
    var cards = '';
    for (var j = 1; j <= 30; j++) {
      var segs = juzSegments(j), f = segs[0], l = segs[segs.length - 1], cnt = 0;
      segs.forEach(function (sg) { cnt += sg.to - sg.from + 1; });
      cards += '<div class="surah-card reveal">' +
        '<a class="surah-link" href="juz.html?j=' + j + '">' +
          '<span class="surah-no">' + j + '</span>' +
          '<span class="surah-txt">' +
            '<span class="surah-name">Juz’ ' + j + '</span>' +
            '<span class="surah-mean">' + esc(f.su.en) + ' ' + f.su.n + ':' + f.from + ' — ' + esc(l.su.en) + ' ' + l.su.n + ':' + l.to + '</span>' +
            '<span class="surah-meta"><span>' + cnt + ' ayat</span></span>' +
          '</span>' +
        '</a>' +
      '</div>';
    }
    return '<div class="surah-grid" id="juzGrid">' + cards + '</div>';
  }
  function renderJuz(j) {
    if (!state.quran) {
      view.innerHTML = '<div class="container page"><div class="boot"><div class="spinner"></div></div></div>';
      loadQuran().then(function () { renderJuz(j); }).catch(function (err) {
        view.innerHTML = '<div class="container page"><div class="empty"><h2 class="empty-title">Could not open the Qur’an</h2><p class="empty-sub">' + esc(err.message) + '</p></div></div>';
      });
      return;
    }
    if (!(j >= 1 && j <= 30)) { go('/quran'); return; }
    var segs = juzSegments(j), f = segs[0], l = segs[segs.length - 1];
    var prevJ = j > 1 ? j - 1 : 0, nextJ = j < 30 ? j + 1 : 0;
    var sizeIdx = Math.max(0, Math.min(AR_SIZES.length - 1, state.settings.arSize));
    var showTl = state.settings.showTl, showEn = state.settings.showEn;
    var fullMode = appParams().get('view') !== 'verses';   /* full juz’ by default */
    var items = [], body = '', total = 0, fullVerseMeta = [], fullParts = [];
    segs.forEach(function (sg) {
      var su = sg.su;
      /* verse-by-verse body */
      body += '<section class="juz-surah">' +
        '<header class="juz-su-head"><span class="eyebrow">Surah ' + su.n + ' · ' + (su.r === 'M' ? 'Meccan' : 'Medinan') + '</span>' +
        '<h2 class="juz-su-title">' + esc(su.en) + ' <span class="juz-su-ar" lang="ar" dir="rtl">' + esc(su.ar) + '</span></h2></header>';
      if (sg.from === 1 && su.n !== 1 && su.n !== 9) body += '<div class="basmala" lang="ar" dir="rtl">' + BASMALA + '</div>';
      /* full-mode text — every element becomes a page part */
      fullParts.push({ v: false, h: '<div class="fs-surah-head"><span class="eyebrow">Surah ' + su.n + ' · ' + (su.r === 'M' ? 'Meccan' : 'Medinan') + '</span>' +
        '<span class="fs-surah-en">' + esc(su.en) + ' <span lang="ar" dir="rtl">' + esc(su.ar) + '</span></span></div>' });
      if (sg.from === 1 && su.n !== 1 && su.n !== 9) fullParts.push({ v: false, h: '<div class="fs-basmala" lang="ar" dir="rtl">' + BASMALA + '</div>' });
      for (var a = sg.from; a <= sg.to; a++) {
        var idx = a - 1, k = items.length;
        var url = audioUrl(su.n, a);
        items.push({ sn: su.n, an: a, url: url, name: su.n + ':' + a });
        body += '<article class="ayah card" id="jy-' + k + '">' +
          '<p class="ayah-ar" lang="ar" dir="rtl">' + esc(su.a[idx]) + '<span class="ayah-medal" title="Ayah ' + a + '">' + a + '</span></p>' +
          (su.tr[idx] ? '<p class="ayah-tl" lang="en">' + esc(su.tr[idx]) + '</p>' : '') +
          '<p class="ayah-en">' + esc(su.e[idx]) + '</p>' +
          '<button type="button" class="ayah-play" data-play="' + k + '" data-sn="' + su.n + '" data-a="' + a + '" aria-label="Listen to ayah ' + su.n + ':' + a + '">Listen</button>' +
        '</article>';
        fullParts.push({ v: true, h: '<span class="fs-ay jz-ay" data-fs="' + k + '">' + esc(su.a[idx]) + '<span class="fs-num">' + a + '</span></span> ' });
        fullVerseMeta.push({ n: su.n, a: a, ar: su.en, arc: su.ar });
        total++;
      }
      body += '</section>';
    });
    var fullBody = fsPartsHtml(fullParts);
    var jp = 0; /* juz page controller (assigned after render) */
    view.innerHTML =
      '<div class="container reader' + (showTl ? '' : ' hide-tl') + (showEn ? '' : ' hide-en') + (fullMode ? ' is-full' : '') + '" id="readerRoot" style="--ar-size:' + AR_SIZES[sizeIdx] + 'rem">' +
        '<div class="reader-top">' +
          '<a class="btn btn-ghost btn-sm" href="quran.html?view=juz">' + IC.arrowL + ' All juz’</a>' +
          '<div class="reader-side">' +
            '<button type="button" class="icon-btn" id="jzBkBtn" aria-label="Bookmark this juz’">' + IC.bookmark + '</button>' +
          '</div>' +
          '<div class="reader-pager">' +
            (prevJ ? '<a class="btn btn-outline btn-sm" href="juz.html?j=' + prevJ + '">' + IC.arrowL + ' Juz’ ' + prevJ + '</a>' : '') +
            '<span class="reader-pos">' + j + ' / 30</span>' +
            (nextJ ? '<a class="btn btn-outline btn-sm" href="juz.html?j=' + nextJ + '">Juz’ ' + nextJ + ' ' + IC.arrowR + '</a>' : '') +
          '</div>' +
        '</div>' +
        '<header class="card surah-head">' +
          '<p class="eyebrow">Juz’ ' + j + ' of 30 · ' + total + ' ayat</p>' +
          '<p class="surah-head-en"><strong>' + esc(f.su.en) + ' ' + f.su.n + ':' + f.from + '</strong> — <strong>' + esc(l.su.en) + ' ' + l.su.n + ':' + l.to + '</strong></p>' +
        '</header>' +
        '<div class="card reader-tools" role="toolbar" aria-label="Reading options">' +
          '<div class="tool-group player-grp" role="group" aria-label="Whole juz playback">' +
            '<button type="button" class="player-tgl" id="jzBarPlay" aria-label="Play whole juz’" aria-pressed="false"></button>' +
            '<button type="button" class="player-sto" id="jzBarStop" aria-label="Stop recitation" disabled>' + IC.stop + '</button>' +
            '<span class="player-now" id="jzNow" aria-live="polite"></span>' +
          '</div>' +
          '<div class="tool-group">' +
            '<div class="seg" role="group" aria-label="Reading layout">' +
              '<button type="button" data-rv="verses"' + (fullMode ? '' : ' class="is-on"') + '>Verse by verse</button>' +
              '<button type="button" data-rv="full"' + (fullMode ? ' class="is-on"' : '') + '>Full juz’</button>' +
            '</div>' +
          '</div>' +
          qaariSpeedHtml() +
        '</div>' +
        '<section class="card fullsurah" aria-label="Full juz — Juz’ ' + j + '">' +
          '<div class="fs-text" id="jzText" lang="ar" dir="rtl">' + fullBody + '</div>' +
          fsPagerHtml('jzPager') +
        '</section>' +
        '<div id="juzBody">' + body + '</div>' +
      '</div>';
    var root = $('#readerRoot');
    bindQaariSpeedControls();
    $$('[data-rv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var full = b.getAttribute('data-rv') === 'full';
        root.classList.toggle('is-full', full);
        $$('[data-rv]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        try { history.replaceState(null, '', '#/juz?j=' + j + (full ? '' : '&view=verses')); } catch (err) {}
        try { stopPlaylist(); } catch (e) {}
      });
    });
    /* paged full view (15 verses/page) */
    jp = initFsPages($('#jzText'), $('#jzPager'));

    /* long-press a verse in full mode — listen / bookmark / dua */
    var jzText = $('#jzText');
    if (jzText) bindVerseLongPress(jzText, function (el) {
      var k = parseInt(el.getAttribute('data-fs'), 10);
      var meta = fullVerseMeta[k];
      if (!meta) return null;
      return {
        title: 'Juz’ ' + j + ' · Surah ' + meta.n + ':' + meta.a,
        listenLabel: 'Listen to ayah ' + meta.a,
        bookmarkLabel: 'Bookmark ayah ' + meta.a,
        onListen: function () { playAyahStandalone(audioUrl(meta.n, meta.a)); },
        onBookmark: function () {
          addBookmark('surah', { s: meta.n, a: meta.a, label: 'Surah ' + meta.n + ' · ' + meta.ar + ' — Ayah ' + meta.a });
          toast('Bookmarked ayah ' + meta.a + ' of Surah ' + meta.n + '.');
        },
        onAddDua: function () { openAyahDuaForm(meta.n, meta.a); }
      };
    });
    var bkBtn = $('#jzBkBtn');
    if (bkBtn) bkBtn.addEventListener('click', function () {
      addBookmark('juz', { j: j, label: "Juz' " + j });
      toast("Juz' " + j + ' bookmarked.');
    });
    bindPlaylistControls({
      key: 'juz-' + j, items: items, playBtns: [$('#jzBarPlay')], stopBtns: [$('#jzBarStop')], nowEl: $('#jzNow'),
      startLabel: 'Play whole juz’', root: $('#readerRoot'), iconMode: true,
      el: function (i) {
        var verseEl = document.getElementById('jy-' + i);
        if (verseEl && !$('#readerRoot').classList.contains('is-full')) return verseEl;
        var se = document.querySelector('.fs-ay[data-fs="' + i + '"]');
        if (se && jp) jp.goToEl(se);
        return se;
      },
      label: function (i) { return 'Playing ' + items[i].name + ' · ' + (i + 1) + ' of ' + items.length; }
    });
    $('#readerRoot').addEventListener('click', function (e) {
      var pb = e.target.closest ? e.target.closest('.ayah-play') : null;
      if (pb) toggleAyahAudio(pb);
    });
    try { window.scrollTo(0, 0); } catch (err) {}
  }

  /* ------------------------------------------------------------------
     Scroll-reveal — cards/sections fade in as they enter the viewport
     ------------------------------------------------------------------ */
  var revealObserver = null;
  function markReveals(scope) {
    scope = scope || view;
    if (!scope) return;
    if (!revealObserver) {
      try {
        revealObserver = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add('is-in');
              revealObserver.unobserve(en.target);
            }
          });
        }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
      } catch (e) { return; }
    }
    var els = scope.querySelectorAll('.reveal:not(.is-in)');
    for (var i = 0; i < els.length; i++) {
      els[i].style.transitionDelay = (Math.min(i, 10) * 45) + 'ms';
      revealObserver.observe(els[i]);
    }
  }
  var scrollEffectsInit = false;
  var lastToolsScrollY = 0;
  function initScrollEffects() {
    var progressBar = document.querySelector('.scroll-progress');
    if (!progressBar) {
      progressBar = document.createElement('div');
      progressBar.className = 'scroll-progress';
      var hdr = document.querySelector('.hdr');
      if (hdr && hdr.parentNode) hdr.parentNode.insertBefore(progressBar, hdr.nextSibling);
      else document.body.appendChild(progressBar);
    }
    function sync() {
      var hdr = document.querySelector('.hdr');
      if (hdr) hdr.classList.toggle('is-scrolled', window.scrollY > 8);
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var pct = max > 0 ? Math.min(100, Math.max(0, (window.scrollY / max) * 100)) : 0;
      if (progressBar) progressBar.style.width = pct + '%';
      // minimise the Reading options bar while the user scrolls down through the reader
      var tools = document.querySelector('.reader-tools');
      var restoreBtn = ensureToolsRestore();
      if (tools) {
        var now = window.scrollY;
        var delta = now - lastToolsScrollY;
        var hasAudio = !!playlist || !!namesAudio;
        var wasMin = tools.classList.contains('is-min');
        if (delta > 6 && now > 100 && !hasAudio) tools.classList.add('is-min');
        else if (delta < -4) tools.classList.remove('is-min');
        var isMin = tools.classList.contains('is-min');
        if (isMin !== wasMin) tools.style.maxHeight = isMin ? '0px' : (tools.scrollHeight || 160) + 'px';
        if (!isMin) {
          var nat = tools.scrollHeight || 0;
          if (nat && Math.abs(parseInt(tools.style.maxHeight || '0', 10) - nat) > 2) tools.style.maxHeight = nat + 'px';
        }
        lastToolsScrollY = now;
        if (restoreBtn) restoreBtn.classList.toggle('is-show', isMin);
      } else if (restoreBtn) restoreBtn.classList.remove('is-show');
    }
    if (!scrollEffectsInit) {
      window.addEventListener('scroll', sync, { passive: true });
      window.addEventListener('resize', sync, { passive: true });
      scrollEffectsInit = true;
    }
    var tools2 = document.querySelector('.reader-tools');
    if (tools2 && !tools2.classList.contains('is-min')) {
      tools2.style.maxHeight = (tools2.scrollHeight || 160) + 'px';
    }
    if (tools2) tools2.classList.remove('is-min');
    sync();
  }

  /* Floating chip shown when the Reading options bar is minimised */
  function ensureToolsRestore() {
    var btn = document.getElementById('tools-restore');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'tools-restore';
    btn.className = 'tools-restore';
    btn.innerHTML = IC.names + '<span>Reading options</span>';
    btn.setAttribute('aria-label', 'Show the Reading options bar');
    btn.addEventListener('click', function () {
      var tools = document.querySelector('.reader-tools');
      if (tools) {
        tools.classList.remove('is-min');
        tools.style.maxHeight = (tools.scrollHeight || 160) + 'px';
      }
    });
    document.body.appendChild(btn);
    return btn;
  }

  var BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
  var io = null;

  function renderSurah(n, ayah) {
    if (!state.quran) {
      view.innerHTML = '<div class="container page"><div class="boot"><div class="spinner"></div></div></div>';
      loadQuran().then(function () { renderSurah(n, ayah); }).catch(function (err) {
        view.innerHTML = '<div class="container page"><div class="empty"><h2 class="empty-title">Could not open the Qur’an</h2><p class="empty-sub">' + esc(err.message) + '</p></div></div>';
      });
      return;
    }
    if (!(n >= 1 && n <= 114)) { go('/quran'); return; }
    var surahs = state.quran.surahs, su = surahs[n - 1];
    var showTl = state.settings.showTl, showEn = state.settings.showEn;
    var sizeIdx = Math.max(0, Math.min(AR_SIZES.length - 1, state.settings.arSize));
    var prev = n > 1 ? surahs[n - 2] : null, next = n < 114 ? surahs[n] : null;

    var ayahOptions = '';
    for (var i = 1; i <= su.c; i++) ayahOptions += '<option value="' + i + '">' + i + '</option>';

    var ayahsHtml = su.a.map(function (ar, idx) {
      var num = idx + 1;
      var sajda = su.s && su.s.indexOf(num) !== -1;
      return '<article class="ayah card" id="ayah-' + num + '" data-ayah="' + num + '">' +
        '<p class="ayah-ar" lang="ar" dir="rtl">' + esc(ar) + '<span class="ayah-medal" title="Ayah ' + num + '">' + num + '</span></p>' +
        (su.tr[idx] ? '<p class="ayah-tl" lang="en">' + esc(su.tr[idx]) + '</p>' : '') +
        '<p class="ayah-en">' + esc(su.e[idx]) + '</p>' +
        '<div class="ayah-acts">' +
          '<button type="button" class="ayah-play" data-play="' + num + '" data-sn="' + su.n + '" data-a="' + num + '" aria-label="Listen to ayah ' + num + '">Listen</button>' +
          '<button type="button" class="ayah-bookmark" data-bookmark="' + num + '" title="Bookmark this ayah" aria-label="Bookmark ayah ' + num + '">' + IC.bookmark + ' Bookmark</button>' +
          '<button type="button" class="ayah-dua" data-add-dua="' + num + '" title="Add this ayah as a dua" aria-label="Add ayah ' + num + ' as a dua">' + IC.heart + ' Add as dua</button>' +
        '</div>' +
        (sajda ? '<span class="ayah-sajda">۩ Place of prostration</span>' : '') +
      '</article>';
    }).join('');

    var fsItems = su.a.map(function (ar, idx) { return { sn: n, an: idx + 1, name: 'Ayah ' + (idx + 1) }; });
    var fsParts = su.a.map(function (ar, idx) {
      return { v: true, h: '<span class="fs-ay" data-fs="' + (idx + 1) + '">' + esc(ar) + '<span class="fs-num">' + (idx + 1) + '</span></span> ' };
    });
    var fullHtml = fsPartsHtml(fsParts);
    var fo = 0; /* fs page controller (assigned after render) */
    var fullMode = appParams().get('view') === 'full';
    view.innerHTML =
      '<div class="container reader' + (showTl ? '' : ' hide-tl') + (showEn ? '' : ' hide-en') + (fullMode ? ' is-full' : '') + '" id="readerRoot">' +
        '<div class="reader-top">' +
          '<a class="btn btn-ghost btn-sm" href="quran.html">' + IC.arrowL + ' All surahs</a>' +
          '<div class="reader-pager">' +
            (prev ? '<a class="btn btn-outline btn-sm" href="surah.html?s=' + prev.n + '" aria-label="Previous surah: ' + esc(prev.en) + '">' + IC.arrowL + ' ' + esc(prev.en) + '</a>' : '') +
            '<span class="reader-pos">' + n + ' / 114</span>' +
            (next ? '<a class="btn btn-outline btn-sm" href="surah.html?s=' + next.n + '" aria-label="Next surah: ' + esc(next.en) + '">' + esc(next.en) + ' ' + IC.arrowR + '</a>' : '') +
          '</div>' +
        '</div>' +
        '<header class="card surah-head">' +
          '<div class="surah-head-acts" role="toolbar" aria-label="Surah actions">' +
            '<button type="button" class="surah-band-act like-btn' + (isFav('surah', n) ? ' is-on' : '') + '" id="surahFavBtn" aria-pressed="' + isFav('surah', n) + '" aria-label="Like or favourite this surah">' + IC.favStar + '</button>' +
            '<button type="button" class="surah-band-act" id="surahBkBtn" aria-label="Bookmark current position">' + IC.bookmark + '</button>' +
          '</div>' +
          '<p class="eyebrow">Surah ' + su.n + ' · ' + (su.r === 'M' ? 'Meccan' : 'Medinan') + ' · ' + su.c + ' ayat</p>' +
          '<div class="surah-head-ar" lang="ar" dir="rtl">' + esc(su.ar) + '</div>' +
          '<p class="surah-head-en"><strong>' + esc(su.en) + '</strong> — ' + esc(su.t) + '</p>' +
        '</header>' +
        (n !== 1 && n !== 9 ? '<div class="basmala" lang="ar" dir="rtl">' + BASMALA + '</div>' : '') +
        '<div class="card reader-tools" role="toolbar" aria-label="Reading options">' +
          '<div class="tool-group player-grp" role="group" aria-label="Whole surah playback">' +
            '<button type="button" class="player-tgl" id="fsBarPlay" aria-label="Play whole surah" aria-pressed="false"></button>' +
            '<button type="button" class="player-sto" id="fsBarStop" aria-label="Stop recitation" disabled>' + IC.stop + '</button>' +
            '<span class="player-now" id="fsNow" aria-live="polite"></span>' +
          '</div>' +
          '<div class="tool-group">' +
            '<button type="button" class="font-btn" id="fontDown" aria-label="Smaller Arabic text">A−</button>' +
            '<span class="fs-dots" id="fsDots" aria-hidden="true">' + AR_SIZES.map(function (_, i2) { return '<i class="' + (i2 === sizeIdx ? 'on' : '') + '"></i>'; }).join('') + '</span>' +
            '<button type="button" class="font-btn" id="fontUp" aria-label="Larger Arabic text">A+</button>' +
          '</div>' +
          '<div class="tool-group">' +
            '<button type="button" class="toggle' + (showTl ? ' is-on' : '') + '" id="tgTl" aria-pressed="' + showTl + '"><span class="tg-check">' + IC.check + '</span><span>Transliteration</span></button>' +
            '<button type="button" class="toggle' + (showEn ? ' is-on' : '') + '" id="tgEn" aria-pressed="' + showEn + '"><span class="tg-check">' + IC.check + '</span><span>Translation</span></button>' +
          '</div>' +
          '<div class="tool-group">' +
            '<div class="seg" role="group" aria-label="Reading layout">' +
              '<button type="button" data-rv="verses"' + (fullMode ? '' : ' class="is-on"') + '>Verse by verse</button>' +
              '<button type="button" data-rv="full"' + (fullMode ? ' class="is-on"' : '') + '>Full surah</button>' +
            '</div>' +
          '</div>' +
          '<div class="tool-group">' +
            '<label class="jump" for="ayahJump"><span>Ayah</span>' +
              '<select id="ayahJump" class="select">' + ayahOptions + '</select>' +
            '</label>' +
          '</div>' +
          '<div class="tool-group">' +
            '<label class="jump" for="bkAyahSel"><span>Bookmark ayah</span>' +
              '<select id="bkAyahSel" class="select">' + ayahOptions + '</select>' +
            '</label>' +
            '<button type="button" class="btn btn-gold btn-sm" id="bkAyahBtn">' + IC.bookmark + ' Save</button>' +
          '</div>' +
          qaariSpeedHtml() +
        '</div>' +
        '<section class="card fullsurah" aria-label="Full surah — Surah ' + su.n + '">' +
          '<div class="fs-text" id="fsText" lang="ar" dir="rtl">' + fullHtml + '</div>' +
          fsPagerHtml('fsPager') +
        '</section>' +
        '<div class="ayah-list" id="ayahList"  style="--ar-size:' + AR_SIZES[sizeIdx] + 'rem">' + ayahsHtml + '</div>' +
        '<nav class="reader-end" aria-label="Surah navigation">' +
          (prev ? '<a class="pn" href="surah.html?s=' + prev.n + '"><span class="eyebrow">' + IC.arrowL + ' Previous</span><strong>' + esc(prev.en) + '</strong><span>' + esc(prev.t) + '</span></a>' : '<span class="pn pn-off"></span>') +
          (next ? '<a class="pn pn-next" href="surah.html?s=' + next.n + '"><span class="eyebrow">Next ' + IC.arrowR + '</span><strong>' + esc(next.en) + '</strong><span>' + esc(next.t) + '</span></a>' : '<span class="pn pn-off"></span>') +
        '</nav>' +
      '</div>';

    /* remember position */
    state.last = { s: n, a: ayah || 1 };
    store.set('alm_last', state.last);

    /* reader controls */
    var root = $('#readerRoot');
    function setSize(idx) {
      idx = Math.max(0, Math.min(AR_SIZES.length - 1, idx));
      state.settings.arSize = idx; store.set('alm_settings', state.settings);
      $('#ayahList').style.setProperty('--ar-size', AR_SIZES[idx] + 'rem');
      $$('#fsDots i').forEach(function (d, i2) { d.classList.toggle('on', i2 === idx); });
      $('#fontDown').disabled = idx === 0; $('#fontUp').disabled = idx === AR_SIZES.length - 1;
    }
    setSize(sizeIdx);
    $('#fontDown').addEventListener('click', function () { setSize(state.settings.arSize - 1); });
    $('#fontUp').addEventListener('click', function () { setSize(state.settings.arSize + 1); });
    $('#tgTl').addEventListener('click', function () {
      state.settings.showTl = !state.settings.showTl; store.set('alm_settings', state.settings);
      root.classList.toggle('hide-tl', !state.settings.showTl);
      this.classList.toggle('is-on', state.settings.showTl); this.setAttribute('aria-pressed', state.settings.showTl);
    });
    $('#tgEn').addEventListener('click', function () {
      state.settings.showEn = !state.settings.showEn; store.set('alm_settings', state.settings);
      root.classList.toggle('hide-en', !state.settings.showEn);
      this.classList.toggle('is-on', state.settings.showEn); this.setAttribute('aria-pressed', state.settings.showEn);
    });
    bindQaariSpeedControls();
    $$('[data-rv]').forEach(function (b) {
      b.addEventListener('click', function () {
        var full = b.getAttribute('data-rv') === 'full';
        root.classList.toggle('is-full', full);
        $$('[data-rv]').forEach(function (x) { x.classList.toggle('is-on', x === b); });
        try { stopPlaylist(); } catch (e) {}
      });
    });
    bindPlaylistControls({
      key: 'surah-' + n, items: fsItems, playBtns: [$('#fsBarPlay')], stopBtns: [$('#fsBarStop')], nowEl: $('#fsNow'),
      startLabel: 'Play whole surah', root: $('#readerRoot'), iconMode: true,
      el: function (i) {
        var verseEl = document.getElementById('ayah-' + (i + 1));
        if (verseEl && !$('#readerRoot').classList.contains('is-full')) return verseEl;
        var se = document.querySelector('#fsText .fs-ay[data-fs="' + (i + 1) + '"]');
        if (se && fo) fo.goToEl(se);
        return se;
      },
      label: function (i) { return 'Playing ayah ' + (i + 1) + ' of ' + fsItems.length; }
    });
    $('#ayahList').addEventListener('click', function (e) {
      var pb = e.target.closest ? e.target.closest('.ayah-play') : null;
      if (pb) { toggleAyahAudio(pb); return; }
      var bk = e.target.closest ? e.target.closest('[data-bookmark]') : null;
      if (bk) {
        e.preventDefault();
        var num = parseInt(bk.getAttribute('data-bookmark'), 10);
        addBookmark('surah', { s: n, a: num, label: 'Surah ' + su.n + ' · ' + su.en + ' — Ayah ' + num });
        toast('Bookmarked ayah ' + num + ' of Surah ' + su.n + '.');
        return;
      }
      var da = e.target.closest ? e.target.closest('[data-add-dua]') : null;
      if (da) { e.preventDefault(); openAyahDuaForm(n, parseInt(da.getAttribute('data-add-dua'), 10)); return; }
    });
    $('#ayahJump').addEventListener('change', function () {
      var target = parseInt(getSelectValue(this, '1'), 10);
      scrollToAyah(target, true);
    });
    var bkAyahBtn = $('#bkAyahBtn');
    if (bkAyahBtn) bkAyahBtn.addEventListener('click', function () {
      var sel = $('#bkAyahSel');
      var num = sel ? parseInt(getSelectValue(sel, '1'), 10) : 1;
      addBookmark('surah', { s: n, a: num, label: 'Surah ' + su.n + ' · ' + su.en + ' — Ayah ' + num });
      toast('Bookmarked ayah ' + num + ' of Surah ' + su.n + '.');
    });

    /* favourite this surah */
    var favBtn = $('#surahFavBtn');
    if (favBtn) favBtn.addEventListener('click', function () {
      var added = toggleFav('surah', n);
      favBtn.classList.toggle('is-on', added);
      favBtn.setAttribute('aria-pressed', String(added));
      toast(added ? 'Surah ' + n + ' added to favourites.' : 'Surah ' + n + ' removed from favourites.');
    });

    /* bookmark current position */
    var bkBtn = $('#surahBkBtn');
    if (bkBtn) bkBtn.addEventListener('click', function () {
      var a = (state.last && state.last.s === n) ? (state.last.a || 1) : 1;
      addBookmark('surah', { s: n, a: a, label: 'Surah ' + su.n + ' · ' + esc(su.en) + ' — Ayah ' + a });
      toast('Bookmark added — Surah ' + su.n + ' · Ayah ' + a + '.');
    });

    /* paged full view (15 verses/page) */
    fo = initFsPages($('#fsText'), $('#fsPager'));

    /* long-press a verse in full mode — listen / bookmark / dua */
    var fsText = $('#fsText');
    if (fsText) bindVerseLongPress(fsText, function (el) {
      var num = parseInt(el.getAttribute('data-fs'), 10);
      if (!(num >= 1 && num <= su.c)) return {};
      return {
        title: 'Surah ' + su.n + ' · Ayah ' + num,
        listenLabel: 'Listen to ayah ' + num,
        bookmarkLabel: 'Bookmark ayah ' + num,
        onListen: function () { playAyahStandalone(audioUrl(su.n, num)); },
        onBookmark: function () {
          addBookmark('surah', { s: n, a: num, label: 'Surah ' + su.n + ' · ' + su.en + ' — Ayah ' + num });
          toast('Bookmarked ayah ' + num + ' of Surah ' + su.n + '.');
        },
        onAddDua: function () { openAyahDuaForm(n, num); }
      };
    });

    /* track the ayah being read (verse mode) */
    if (io) { try { io.disconnect(); } catch (e) {} io = null; }
    if ('IntersectionObserver' in window) {
      var savePos = debounce(function (num) { state.last = { s: n, a: num }; store.set('alm_last', state.last); }, 250);
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            var num = parseInt(en.target.getAttribute('data-ayah') || en.target.getAttribute('data-fs'), 10);
            if (num) savePos(num);
          }
        });
      }, { rootMargin: '-18% 0px -72% 0px', threshold: 0 });
      $$('#ayahList .ayah').forEach(function (el) { io.observe(el); });
      $$('#fsText .fs-ay').forEach(function (el) { io.observe(el); });
    }

    /* deep-link to a specific ayah */
    if (ayah) scrollToAyahWhenReady(ayah);
  }

  function scrollToAyah(num, smooth) {
    var el = document.getElementById('ayah-' + num);
    if (!el) return;
    var tools = $('.reader-tools');
    var header = $('.hdr');
    var offset = (header ? header.offsetHeight : 0) + (tools ? tools.offsetHeight : 0) + 18;
    var top = Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - offset);
    try { window.scrollTo({ top: top, behavior: smooth ? 'smooth' : 'instant' }); }
    catch (e) { window.scrollTo(0, top); }
    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
    var jump = $('#ayahJump'); if (jump) setSelectValue(jump, num);
    state.last = { s: state.last ? state.last.s : null, a: num };
    if (state.last.s) store.set('alm_last', state.last);
  }

  /* Deep links must be measured after the Arabic font has settled, otherwise
     fallback-font metrics give a target far past the final layout. */
  function scrollToAyahWhenReady(num) {
    var run = function () { requestAnimationFrame(function () { scrollToAyah(num, false); }); };
    try {
      if (document.fonts && document.fonts.ready) {
        var settled = false;
        document.fonts.ready.then(function () { if (!settled) { settled = true; run(); } });
        setTimeout(function () { if (!settled) { settled = true; run(); } }, 700);
        return;
      }
    } catch (e) {}
    run();
  }

  /* ------------------------------------------------------------------
     DUAS (reader)
     ------------------------------------------------------------------ */
  function renderDuas() {
    view.innerHTML =
      '<div class="container page">' +
        '<div class="page-head">' +
          '<p class="eyebrow" id="duasEyebrow">Supplications</p>' +
          '<h1 class="page-title">Duas &amp; Dhikr</h1>' +
          '<p class="page-ar" lang="ar" dir="rtl">أَدْعِيَةٌ وَأَذْكَار</p>' +
          '<p class="page-sub">Supplications with Arabic, transliteration, translation and their source.</p>' +
        '</div>' +
        '<div class="toolbar">' +
          '<label class="field"><span class="field-ic">' + IC.search + '</span>' +
            '<input id="duaSearch" type="search" placeholder="Search duas…" autocomplete="off" value="' + esc(state.ui.duasQ) + '" /></label>' +
          '<div class="toolbar-right">' +
            '<select id="duaCat" class="select" aria-label="Filter by category"></select>' +
            '<span class="count" id="duaCount"></span>' +
          '</div>' +
        '</div>' +
        '<div class="dua-list" id="duaList"></div>' +
      '</div>';
    var searchInput = $('#duaSearch'), catSelect = $('#duaCat');
    syncDuaCategories(catSelect, state.ui.duasCat);
    catSelect.addEventListener('change', function () { state.ui.duasCat = getSelectValue(catSelect, 'ALL'); fillDuaList(); });
    searchInput.addEventListener('input', debounce(function () { state.ui.duasQ = searchInput.value; fillDuaList(); }, 120));
    fillDuaList();
  }
  function syncDuaCategories(select, current) {
    var cats = [], seen = {};
    state.duas.forEach(function (d) { var c = (d.category || '').trim(); if (c && !seen[c]) { seen[c] = 1; cats.push(c); } });
    cats.sort();
    select.innerHTML = '<option value="ALL">All categories</option>' + cats.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    var want = cats.indexOf(current) !== -1 ? current : 'ALL';
    setSelectValue(select, want);
    state.ui.duasCat = getSelectValue(select, 'ALL');
  }
  function duaCardHtml(d) {
    var on = isFav('dua', d.id);
    return '<article class="card dua reveal">' +
      '<button type="button" class="dua-fav' + (on ? ' is-on' : '') + '" data-fav-dua="' + esc(d.id) + '" aria-label="Favourite ' + esc(d.title) + '" aria-pressed="' + on + '">' + IC.favStar + '</button>' +
      '<div class="dua-top">' +
        '<h2 class="dua-title">' + esc(d.title) + '</h2>' +
        (d.category ? '<span class="chip">' + esc(d.category) + '</span>' : '') +
      '</div>' +
      '<p class="dua-ar" lang="ar" dir="rtl">' + esc(d.arabic_text) + '</p>' +
      '<div class="dua-block"><span class="dua-lbl">Transliteration</span><p class="dua-tl">' + esc(d.transliteration) + '</p></div>' +
      '<div class="dua-block"><span class="dua-lbl">Translation</span><p class="dua-en">' + esc(d.english_translation) + '</p></div>' +
      (youtubeId(d.youtube) ? '<a class="dua-video" href="https://www.youtube.com/watch?v=' + youtubeId(d.youtube) + '" target="_blank" rel="noopener" aria-label="Watch video: ' + esc(d.title) + '"><img src="https://i.ytimg.com/vi/' + youtubeId(d.youtube) + '/hqdefault.jpg" alt="" loading="lazy" /><span class="dua-play" aria-hidden="true">&#9654;</span></a>' : '') +
      '<p class="dua-ref">Reference: <strong>' + esc(d.reference) + '</strong></p>' +
    '</article>';
  }
  function fillDuaList() {
    var box = $('#duaList'), count = $('#duaCount'), eyebrow = $('#duasEyebrow');
    if (!box) return;
    var q = state.ui.duasQ, cat = state.ui.duasCat;
    var list = state.duas.filter(function (d) {
      if (cat !== 'ALL' && (d.category || '').trim() !== cat) return false;
      if (!q) return true;
      var nq = norm(q);
      return fieldScore(nq, [[d.title, 10], [d.transliteration, 8], [d.english_translation, 6], [d.reference, 5], [d.category, 4], [d.arabic_text, 6]]) >= 0;
    });
    count.textContent = state.duas.length + (state.duas.length === 1 ? ' dua' : ' duas');
    if (eyebrow) eyebrow.textContent = state.duas.length ? 'Supplications' : 'Supplications';
    if (!state.duas.length) {
      box.innerHTML =
        '<div class="empty">' +
          '<span class="empty-ic">' + IC.heart + '</span>' +
          '<h2 class="empty-title">No duas saved yet</h2>' +
          '<p class="empty-sub">Supplications you add will appear here. You can add your own from the admin page.</p>' +
          '<a class="btn btn-gold" href="admin.html">Open Admin to add a dua</a>' +
        '</div>';
      return;
    }
    if (!list.length) {
      box.innerHTML = '<div class="sr-group"><div class="sr-more">No dua matches your search.</div></div>';
      return;
    }
    box.innerHTML = list.map(duaCardHtml).join('');
  }

  /* ------------------------------------------------------------------
     BOOKMARKS — saved reading positions (surah / juz), user-editable
     ------------------------------------------------------------------ */
  function bookmarkCardHtml(b) {
    var label = esc(b.label && b.label.trim() ? b.label.trim() : (b.type === 'surah' ? ('Surah ' + b.s + ' · Ayah ' + (b.a || 1)) : ("Juz' " + b.j)));
    var sub = '', href = '';
    if (b.type === 'surah' && state.quran && state.quran.surahs[b.s - 1]) {
      var su = state.quran.surahs[b.s - 1];
      sub = 'Surah ' + su.n + ' · ' + esc(su.en) + ' — Ayah ' + (b.a || 1);
      href = 'surah.html?s=' + su.n + (b.a ? '&a=' + b.a : '');
    } else if (b.type === 'surah') {
      sub = 'Surah ' + b.s + ' · Ayah ' + (b.a || 1);
      href = 'surah.html?s=' + b.s + (b.a ? '&a=' + b.a : '');
    } else {
      sub = "Juz' " + b.j;
      href = 'juz.html?j=' + b.j;
    }
    var when = b.created_at ? '<span class="bk-when">' + esc(new Date(b.created_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + '</span>' : '';
    return '<div class="card bk-card reveal" data-bk="' + esc(b.id) + '">' +
      '<span class="bk-ic">' + IC.bookmark + '</span>' +
      '<div class="bk-body">' +
        '<h2 class="bk-label">' + label + '</h2>' +
        '<p class="bk-sub">' + sub + ' ' + when + '</p>' +
      '</div>' +
      '<div class="bk-actions">' +
        '<a class="btn btn-primary btn-sm" href="' + esc(href) + '">Continue ' + IC.arrowR + '</a>' +
        '<button type="button" class="icon-btn bk-edit" data-edit-bk aria-label="Edit bookmark">' + IC.edit + '</button>' +
        '<button type="button" class="icon-btn bk-del" data-del-bk aria-label="Delete bookmark">' + IC.trash + '</button>' +
      '</div>' +
    '</div>';
  }
  function openBookmarkEditModal(b) {
    var inner =
      '<div class="modal-head"><div><p class="eyebrow">Edit</p><h2 class="modal-title">Rename bookmark</h2></div></div>' +
      '<div class="modal-body"><div class="fgroup"><label class="flabel" for="bkLabel">Label</label>' +
        '<input class="input" id="bkLabel" type="text" value="' + esc(b.label) + '" data-autofocus /></div></div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn btn-ghost" data-close>Cancel</button>' +
        '<button type="button" class="btn btn-primary" id="bkSave">Save</button>' +
      '</div>';
    openModal(modalShell(inner, '', 'Edit bookmark'));
    $('#bkSave').addEventListener('click', function () {
      renameBookmark(b.id, $('#bkLabel').value);
      closeModal(false);
      renderBookmarks();
    });
  }
  function openBookmarkDeleteModal(b) {
    var inner =
      '<div class="modal-head"><div><p class="eyebrow">Delete</p><h2 class="modal-title">Remove bookmark?</h2></div></div>' +
      '<div class="modal-body"><p class="muted" style="margin:0">“' + esc(b.label || ('Surah ' + b.s + ' · Ayah ' + (b.a || 1))) + '” will be removed.</p></div>' +
      '<div class="modal-foot"><button type="button" class="btn btn-ghost" data-close>Cancel</button>' +
      '<button type="button" class="btn btn-danger" id="bkDel">Delete</button></div>';
    openModal(modalShell(inner, 'modal-sm', 'Delete bookmark'));
    $('#bkDel').addEventListener('click', function () {
      removeBookmark(b.id); closeModal(false); renderBookmarks();
      toast('Bookmark removed.');
    });
  }
  function renderBookmarks() {
    var list = state.bookmarks || [];
    var newBtn = '<button type="button" class="btn btn-primary btn-sm" id="bkAdd">' + IC.plus + ' Add current position</button>';
    view.innerHTML =
      '<div class="container page">' +
        '<div class="page-head">' +
          '<p class="eyebrow">Bookmarks</p>' +
          '<h1 class="page-title">Reading positions</h1>' +
          '<p class="page-sub">' + list.length + (list.length === 1 ? ' bookmark' : ' bookmarks') + ' saved. Add new ones from inside the Qur’an reader — verse by verse, full mode or juz’.</p>' +
        '</div>' +
        '<div class="bk-toolbar">' + newBtn + '</div>' +
        '<div id="bkList" class="bk-list">' +
          (list.length ? list.map(bookmarkCardHtml).join('') :
            '<div class="empty"><span class="empty-ic">' + IC.bookmark + '</span><h2 class="empty-title">No bookmarks yet</h2><p class="empty-sub">Open any surah or juz’ and tap “Bookmark” to save where you left off. You can also add the current position with the button above.</p></div>') +
        '</div>' +
      '</div>';
    var add = $('#bkAdd');
    if (add) add.addEventListener('click', function () {
      var params = appParams();
      var page = currentPageName();
      if (page === 'juz') {
        var j = parseInt(params.get('j'), 10);
        if (!(j >= 1 && j <= 30)) { toast('Open a juz’ first to add it as a bookmark.', true); return; }
        addBookmark('juz', { j: j, label: "Juz' " + j });
        toast('Juz’ ' + j + ' bookmarked.');
        renderBookmarks(); return;
      }
      if (state.last && state.last.s) {
        var su = state.quran && state.quran.surahs[state.last.s - 1];
        addBookmark('surah', { s: state.last.s, a: state.last.a || 1, label: su ? ('Surah ' + su.n + ' · ' + esc(su.en) + ' — Ayah ' + (state.last.a || 1)) : ('Surah ' + state.last.s + ' · Ayah ' + (state.last.a || 1)) });
        toast('Bookmark added — ' + (su ? su.en : ('Surah ' + state.last.s)) + ', Ayah ' + (state.last.a || 1) + '.');
        renderBookmarks(); return;
      }
      toast('Open a surah or juz’ first to add a bookmark.', true);
    });
    var listEl = $('#bkList');
    if (listEl) listEl.addEventListener('click', function (e) {
      var card = e.target.closest ? e.target.closest('.bk-card') : null;
      if (!card) return;
      var id = card.getAttribute('data-bk');
      var b = null; (state.bookmarks || []).forEach(function (x) { if (x.id === id) b = x; });
      if (!b) return;
      if (e.target.closest('[data-edit-bk]')) { openBookmarkEditModal(b); return; }
      if (e.target.closest('[data-del-bk]')) { openBookmarkDeleteModal(b); return; }
    });
  }

  /* ------------------------------------------------------------------
     FAVOURITES — surahs, names and duas the user marked as favourites
     ------------------------------------------------------------------ */
  function renderFavourites() {
    var favS = (state.favs && state.favs.surahs) || [];
    var favN = (state.favs && state.favs.names) || [];
    var favD = (state.favs && state.favs.duas) || [];
    var surahs = favS.map(function (n) { return state.quran && state.quran.surahs[n - 1]; }).filter(Boolean);
    var names = favN.map(function (n) { return state.names[n - 1]; }).filter(Boolean);
    var duas = favD.map(function (id) { var x = null; state.duas.forEach(function (d) { if (d.id === id) x = d; }); return x; }).filter(Boolean);

    var surahItems = surahs.map(function (su) {
      return '<div class="fav-item"><span class="fav-item-ic">' + IC.book + '</span><div class="fav-item-body"><a class="fav-item-title" href="surah.html?s=' + su.n + '">' + esc(su.en) + '</a><span class="fav-item-sub">Surah ' + su.n + ' · ' + esc(su.t) + '</span></div><button type="button" class="icon-btn fav-x" data-fav-toggle="surah" data-fav-id="' + su.n + '" aria-label="Remove favourite">' + IC.favStar + '</button></div>';
    }).join('');
    var nameItems = names.map(function (nm) {
      return '<div class="fav-item"><span class="fav-item-ic nm" lang="ar" dir="rtl">' + esc(nm.ar) + '</span><div class="fav-item-body"><a class="fav-item-title" href="names.html">' + esc(nm.tr) + '</a><span class="fav-item-sub">' + esc(nm.en) + '</span></div><button type="button" class="icon-btn fav-x" data-fav-toggle="name" data-fav-id="' + nm.n + '" aria-label="Remove favourite">' + IC.favStar + '</button></div>';
    }).join('');
    var duaItems = duas.map(function (d) {
      return '<div class="fav-item"><span class="fav-item-ic">' + IC.heart + '</span><div class="fav-item-body"><a class="fav-item-title" href="duas.html">' + esc(d.title) + '</a><span class="fav-item-sub">' + esc(d.category || d.reference) + '</span></div><button type="button" class="icon-btn fav-x" data-fav-toggle="dua" data-fav-id="' + esc(d.id) + '" aria-label="Remove favourite">' + IC.favStar + '</button></div>';
    }).join('');

    view.innerHTML =
      '<div class="container page">' +
        '<div class="page-head">' +
          '<p class="eyebrow">Favourites</p>' +
          '<h1 class="page-title">Your favourites</h1>' +
          '<p class="page-sub">Surahs, names and duas you marked with a star — jump back to them from one place.</p>' +
        '</div>' +
        '<div class="fav-grid">' +
          '<div class="fav-col reveal"><div class="fav-col-head"><span class="fav-col-ic">' + IC.book + '</span><h2 class="fav-col-title">Surahs</h2><span class="chip">' + surahs.length + '</span></div>' +
            (surahs.length ? '<div class="fav-items">' + surahItems + '</div>' : '<div class="fav-col-empty">No surahs favourited yet.</div>') + '</div>' +
          '<div class="fav-col reveal"><div class="fav-col-head"><span class="fav-col-ic">' + IC.names + '</span><h2 class="fav-col-title">Names</h2><span class="chip">' + names.length + '</span></div>' +
            (names.length ? '<div class="fav-items">' + nameItems + '</div>' : '<div class="fav-col-empty">No names favourited yet.</div>') + '</div>' +
          '<div class="fav-col reveal"><div class="fav-col-head"><span class="fav-col-ic">' + IC.heart + '</span><h2 class="fav-col-title">Duas</h2><span class="chip">' + duas.length + '</span></div>' +
            (duas.length ? '<div class="fav-items">' + duaItems + '</div>' : '<div class="fav-col-empty">No duas favourited yet.</div>') + '</div>' +
        '</div>' +
      '</div>';

    $$('[data-fav-toggle]', view).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-fav-toggle');
        var id = btn.getAttribute('data-fav-id');
        id = (kind === 'surah' || kind === 'name') ? parseInt(id, 10) : id;
        toggleFav(kind, id);
        renderFavourites();
      });
    });
  }

  /* ------------------------------------------------------------------
     ADMIN — sign in with the credentials set in AdminAuth below
     ------------------------------------------------------------------ */
  var AdminAuth = (function () {
    /* ─────────────────────────────────────────────────────────────
       SET YOUR ADMIN LOGIN HERE (change before sharing the file)
       ───────────────────────────────────────────────────────────── */
    var USERNAME = 'admin';
    var PASSWORD = 'almaktabah2026';
    /* ──────────────────────────────────────────────────────────── */
    var KEY = 'alm_admin_session';
    var SESSION_MS = 12 * 60 * 60 * 1000; /* stay signed in for 12 hours */

    function current() {
      var s = store.get(KEY, null);
      if (s && s.u === USERNAME && s.until && Date.now() < s.until) return true;
      return false;
    }
    function signIn(u, p) {
      var userOk = String(u || '').trim().toLowerCase() === USERNAME.toLowerCase();
      var passOk = String(p || '') === PASSWORD;
      if (!userOk || !passOk) return false;
      store.set(KEY, { u: USERNAME, until: Date.now() + SESSION_MS });
      return true;
    }
    function signOut() { store.set(KEY, null); }
    return { current: current, signIn: signIn, signOut: signOut };
  })();

  var editingDuaId = null;
  var pendingDeleteDua = null;

  function umaDateLabel(iso) {
    if (!iso) return '';
    try { return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return ''; }
  }

  function renderAdmin() {
    if (!AdminAuth.current()) { renderAdminLogin(); return; }

    view.innerHTML =
      '<div class="container page">' +
        '<div class="admin-head">' +
          '<div>' +
            '<p class="eyebrow">Admin</p>' +
            '<h1 class="admin-title">Admin Panel</h1>' +
            '<p class="admin-sub">Signed in as <strong>admin</strong> · ' + esc(currentDuaSourceLabel()) + '</p>' +
          '</div>' +
          '<div class="row row-end">' +
            '<button type="button" class="btn btn-outline" id="adminSignOutBtn">Sign out</button>' +
          '</div>' +
        '</div>' +
        '<div id="adminBody"></div>' +
      '</div>';

    $('#adminSignOutBtn').addEventListener('click', function () {
      AdminAuth.signOut();
      toast('Signed out.');
      renderAdmin();
    });
    renderAdminBody();
  }

  /* ---------- login screen ---------- */
  function renderAdminLogin() {
    view.innerHTML =
      '<div class="auth">' +
        '<div class="card auth-card">' +
          '<span class="auth-ic">' + IC.lock + '</span>' +
          '<p class="eyebrow">Admin</p>' +
          '<h1 class="auth-title h-serif">Admin sign in</h1>' +
          '<p class="auth-sub">Enter your admin username and password to manage duas.</p>' +
          '<div class="auth-form" id="adminLoginBox">' +
            '<div class="alert alert-bad hidden auth-err" id="adminLoginErr" role="alert"></div>' +
            '<div class="fgroup">' +
              '<label class="flabel" for="admUser">Username</label>' +
              '<input class="input" id="admUser" type="text" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="Username" data-autofocus />' +
            '</div>' +
            '<div class="fgroup">' +
              '<label class="flabel" for="admPass">Password</label>' +
              '<div class="pw-wrap">' +
                '<input class="input" id="admPass" type="password" name="password" autocomplete="current-password" placeholder="Password" />' +
                '<button type="button" class="pw-toggle" id="admPwToggle" aria-label="Show password" aria-pressed="false">' + IC.eye + '</button>' +
              '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-primary" id="admSignInBtn">Sign in</button>' +
          '</div>' +
          '<p class="cred-hint">Default login — username <code>admin</code> · password <code>almaktabah2026</code></p>' +
          '<div class="auth-links">' +
            '<a class="link-plain" href="duas.html">← Back to Duas</a>' +
            '<a class="link-plain" href="index.html">Back to Home</a>' +
          '</div>' +
        '</div>' +
      '</div>';

    var box = $('#adminLoginBox');
    var doSignIn = function () {
      var errBox = $('#adminLoginErr');
      errBox.classList.add('hidden');
      var ok = AdminAuth.signIn($('#admUser').value, $('#admPass').value);
      if (!ok) {
        errBox.textContent = 'Wrong username or password.';
        errBox.classList.remove('hidden');
        $('#admPass').value = '';
        $('#admPass').focus();
        return;
      }
      toast('Signed in.');
      renderAdmin();
    };
    $('#admSignInBtn').addEventListener('click', doSignIn);
    box.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); doSignIn(); } });
    $('#admPwToggle').addEventListener('click', function () {
      var inp = $('#admPass'), show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      this.innerHTML = show ? IC.eyeOff : IC.eye;
      this.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      this.setAttribute('aria-pressed', String(show));
    });
  }

  /* ---------- dashboard ---------- */
  function renderAdminBody() {
    var body = $('#adminBody'); if (!body) return;
    body.innerHTML =
      '<div class="subtabs" role="tablist" aria-label="Admin sections">' +
        '<button type="button" class="subtab' + (state.ui.adminTab === 'duas' ? ' is-on' : '') + '" data-at="duas" role="tab">Duas <span class="n">' + state.duas.length + '</span></button>' +
        '<button type="button" class="subtab' + (state.ui.adminTab === 'backup' ? ' is-on' : '') + '" data-at="backup" role="tab">Backup &amp; restore</button>' +
      '</div>' +
      '<div id="adminPane"></div>';
    $$('.subtab', body).forEach(function (b) {
      b.addEventListener('click', function () {
        state.ui.adminTab = b.getAttribute('data-at');
        renderAdminBody();
      });
    });
    var pane = $('#adminPane');
    if (state.ui.adminTab === 'backup') { renderBackupPane(pane); return; }

    pane.innerHTML =
      '<div class="toolbar">' +
        '<label class="field"><span class="field-ic">' + IC.search + '</span>' +
          '<input id="adminSearch" type="search" placeholder="Search duas…" autocomplete="off" value="' + esc(state.ui.adminQ) + '" /></label>' +
        '<div class="toolbar-right">' +
          '<select id="adminCat" class="select" aria-label="Filter by category"></select>' +
          '<span class="count" id="adminCount"></span>' +
          '<button type="button" class="btn btn-primary" id="addDuaBtn">' + IC.plus + ' Add dua</button>' +
        '</div>' +
      '</div>' +
      '<div id="adminTable"></div>';

    $('#addDuaBtn').addEventListener('click', function () { openDuaForm(null); });
    var sInput = $('#adminSearch'), cSelect = $('#adminCat');
    syncDuaCategories(cSelect, state.ui.adminCat);
    cSelect.addEventListener('change', function () { state.ui.adminCat = getSelectValue(cSelect, 'ALL'); fillAdminTable(); });
    sInput.addEventListener('input', debounce(function () { state.ui.adminQ = sInput.value; fillAdminTable(); }, 120));
    fillAdminTable();
  }

  function fillAdminTable() {
    var box = $('#adminTable'), count = $('#adminCount');
    if (!box) return;
    var q = state.ui.adminQ, cat = state.ui.adminCat;
    var nq = norm(q);
    var list = state.duas.filter(function (d) {
      if (cat !== 'ALL' && (d.category || '').trim() !== cat) return false;
      if (!q) return true;
      return fieldScore(nq, [[d.title, 10], [d.reference, 6], [d.category, 6], [d.transliteration, 5], [d.english_translation, 5]]) >= 0;
    });
    if (count) count.textContent = state.duas.length + (state.duas.length === 1 ? ' dua' : ' duas');

    if (!state.duas.length) {
      box.innerHTML =
        '<div class="empty">' +
          '<span class="empty-ic">' + IC.heart + '</span>' +
          '<h2 class="empty-title">No duas yet</h2>' +
          '<p class="empty-sub">Add your first dua — it will appear in the reader straight away.</p>' +
          '<button type="button" class="btn btn-primary" id="emptyAddDuaBtn">' + IC.plus + ' Add first dua</button>' +
        '</div>';
      $('#emptyAddDuaBtn').addEventListener('click', function () { openDuaForm(null); });
      return;
    }
    if (!list.length) {
      box.innerHTML = '<div class="sr-group"><div class="sr-more">No dua matches your search or category.</div></div>';
      return;
    }
    box.innerHTML =
      '<div class="card table-wrap"><table class="table"><thead><tr>' +
        '<th scope="col">Dua</th><th scope="col">Arabic</th><th scope="col">Meaning</th><th scope="col">Reference</th><th scope="col" style="text-align:right">Actions</th>' +
      '</tr></thead><tbody>' +
      list.map(function (d) {
        return '<tr>' +
          '<td data-label="Dua"><span class="t-title">' + esc(d.title) + '</span>' + (d.category ? '<span class="chip">' + esc(d.category) + '</span>' : '') + '</td>' +
          '<td data-label="Arabic"><div class="t-ar" lang="ar" dir="rtl">' + esc(d.arabic_text) + '</div></td>' +
          '<td data-label="Meaning"><p class="t-tl">' + esc(d.transliteration) + '</p><p class="t-en">' + esc(d.english_translation) + '</p></td>' +
          '<td data-label="Reference"><strong>' + esc(d.reference) + '</strong></td>' +
          '<td class="td-act"><div class="row row-end">' +
            '<button type="button" class="btn btn-outline btn-sm" data-edit="' + esc(d.id) + '">Edit</button>' +
            '<button type="button" class="btn btn-danger-ghost btn-sm" data-del="' + esc(d.id) + '">Delete</button>' +
          '</div></td>' +
        '</tr>';
      }).join('') +
      '</tbody></table></div>';

    box.onclick = function (e) {
      var ed = e.target.closest('[data-edit]'), dl = e.target.closest('[data-del]');
      if (ed) {
        var id = ed.getAttribute('data-edit');
        var d = state.duas.filter(function (x) { return x.id === id; })[0];
        if (d) openDuaForm(d);
      } else if (dl) {
        var id2 = dl.getAttribute('data-del');
        var d2 = state.duas.filter(function (x) { return x.id === id2; })[0];
        if (d2) openDeleteConfirm(d2);
      }
    };
  }

  /* ---------- add / edit ---------- */
  function openDuaForm(dua, payload) {
    if (!AdminAuth.current()) { renderAdmin(); return; }
    var editing = !!dua;
    editingDuaId = editing ? dua.id : null;
    var v = function (k) {
      if (dua) return esc(dua[k] || '');
      return esc(payload ? (payload[k] || '') : '');
    };
    var inner =
      '<div class="form-modal" id="duaForm">' +
        '<div class="modal-head"><div><p class="eyebrow">' + (editing ? 'Edit' : 'New') + '</p><h2 class="modal-title">' + (editing ? 'Edit dua' : 'Add a dua') + '</h2></div></div>' +
        '<div class="modal-body">' +
          '<div class="alert alert-bad hidden" id="duaFormError" role="alert"></div>' +
          '<div class="fgrid">' +
            '<div class="fgroup"><label class="flabel" for="fTitle">Title <i>*</i></label><input class="input" id="fTitle" type="text" value="' + v('title') + '" placeholder="e.g. Dua for knowledge" data-autofocus /></div>' +
            '<div class="fgroup"><label class="flabel" for="fCat">Category <em>optional</em></label><input class="input" id="fCat" type="text" value="' + v('category') + '" placeholder="e.g. Morning &amp; evening" /></div>' +
          '</div>' +
          '<div class="fgroup"><label class="flabel" for="fAr">Arabic text <i>*</i></label><textarea class="input arabic" id="fAr" dir="rtl" lang="ar" rows="3" placeholder="رَّبِّ زِدْنِي عِلْمًا">' + v('arabic_text') + '</textarea></div>' +
          '<div class="fgroup"><label class="flabel" for="fTl">Transliteration <i>*</i></label><textarea class="input" id="fTl" rows="2" placeholder="Rabbi zidni ‘ilma">' + v('transliteration') + '</textarea></div>' +
          '<div class="fgroup"><label class="flabel" for="fEn">English translation <i>*</i></label><textarea class="input" id="fEn" rows="3" placeholder="My Lord, increase me in knowledge.">' + v('english_translation') + '</textarea></div>' +
          '<div class="fgroup"><label class="flabel" for="fRef">Reference or source <i>*</i></label><input class="input" id="fRef" type="text" value="' + v('reference') + '" placeholder="e.g. Surah Taha 20:114" /></div>' +
          '<div class="fgroup"><label class="flabel" for="fYt">YouTube video link <em>optional</em></label><input class="input" id="fYt" type="url" value="' + v('youtube') + '" placeholder="https://www.youtube.com/watch?v=..." /></div>' +
          '<p class="hint">' + (backendConfigured() ? 'Saved to Supabase and synced across your devices.' : 'Saved on this device and shown in the Duas page straight away.') + '</p>' +
        '</div>' +
        '<div class="modal-foot">' +
          '<button type="button" class="btn btn-ghost" data-close>Cancel</button>' +
          '<button type="button" class="btn btn-primary" id="duaSaveBtn">' + (editing ? 'Save changes' : 'Add dua') + '</button>' +
        '</div>' +
      '</div>';
    openModal(modalShell(inner, '', editing ? 'Edit dua' : 'Add a dua'));
    var form = $('#duaForm');
    var submitDua = function (e) {
      if (e) e.preventDefault();
      var errBox = $('#duaFormError'), btn = $('#duaSaveBtn');
      errBox.classList.add('hidden');
      btn.disabled = true;
      var payload = {
        title: $('#fTitle').value, category: $('#fCat').value,
        arabic_text: $('#fAr').value, transliteration: $('#fTl').value,
        english_translation: $('#fEn').value, reference: $('#fRef').value,
        youtube: $('#fYt').value
      };
      Promise.resolve().then(function () { return saveDua(payload, editing ? dua.id : null); }).then(function () {
        closeModal(false);
        return loadDuas();
      }).then(function () {
        toast(editing ? 'Dua updated.' : 'Dua added.');
        refreshAfterDuaChange();
      }).catch(function (err) {
        errBox.textContent = (err && err.message) || 'Could not save the dua.';
        errBox.classList.remove('hidden');
        btn.disabled = false;
      });
    };
    $('#duaSaveBtn').addEventListener('click', submitDua);
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.tagName === 'INPUT') { e.preventDefault(); submitDua(e); }
    });
  }

  /* ---------- ayah → dua (verse-by-verse reader) ---------- */
  function openAyahDuaForm(surahNum, ayahNum) {
    var su = state.quran && state.quran.surahs[surahNum - 1];
    if (!su) { toast('Qur’an text not loaded.', true); return; }
    if (!(ayahNum >= 1 && ayahNum <= su.c)) { toast('That ayah is out of range.', true); return; }
    var ar = su.a[ayahNum - 1];
    var en = su.e && su.e[ayahNum - 1];
    var payload = {
      title: 'Dua from Surah ' + su.en,
      category: 'Surah ' + su.n,
      arabic_text: ar,
      transliteration: '',
      english_translation: en || '',
      reference: 'Surah ' + su.n + ':' + ayahNum,
      youtube: ''
    };
    if (!AdminAuth.current()) {
      toast('Sign in to Admin to add duas.', true);
      go('admin.html');
      return;
    }
    openDuaForm(null, payload);
  }

  function openDeleteConfirm(dua) {
    if (!AdminAuth.current()) return;
    pendingDeleteDua = dua.id;
    var inner =
      '<div class="modal-head"><div><p class="eyebrow">Delete</p><h2 class="modal-title">Remove this dua?</h2></div></div>' +
      '<div class="modal-body"><p class="muted" style="margin:0">“' + esc(dua.title) + '” will be permanently deleted. This cannot be undone.</p></div>' +
      '<div class="modal-foot">' +
        '<button type="button" class="btn btn-ghost" data-close>Cancel</button>' +
        '<button type="button" class="btn btn-danger" id="duaDelBtn">Delete permanently</button>' +
      '</div>';
    openModal(modalShell(inner, 'modal-sm', 'Delete dua'));
    $('#duaDelBtn').addEventListener('click', function () {
      var btn = this; btn.disabled = true;
      Promise.resolve().then(function () { return removeDua(dua.id); }).then(function () {
        closeModal(false); return loadDuas();
      }).then(function () {
        toast('Dua deleted.');
        refreshAfterDuaChange();
      }).catch(function (err) {
        btn.disabled = false;
        toast((err && err.message) || 'Could not delete the dua.', true);
      });
    });
  }

  function refreshAfterDuaChange() {
    var page = currentPageName();
    if (page === 'admin') renderAdmin();
    else if (page === 'duas') renderDuas();
    else if (page === 'home') renderHome();
  }

  /* ---------- backup & restore (JSON files for moving duas to another device) ---------- */
  function buildImportList(parsed) {
    var incoming = Array.isArray(parsed) ? parsed : (parsed && parsed.duas);
    if (!Array.isArray(incoming)) throw new Error('Not a duas backup file.');
    var seen = {};
    state.duas.forEach(function (d) { seen[norm(d.title) + '|' + norm(d.reference || '')] = 1; });
    var valid = [], skipped = 0;
    incoming.forEach(function (d) {
      var title = String(d && d.title || '').trim();
      var ar = String(d && d.arabic_text || '').trim();
      var tl = String(d && d.transliteration || '').trim();
      var en = String(d && d.english_translation || '').trim();
      var ref = String(d && d.reference || '').trim();
      if (!title || !ar || !tl || !en || !ref) { skipped++; return; }
      var key = norm(title) + '|' + norm(ref);
      if (seen[key]) { skipped++; return; }
      seen[key] = 1;
      valid.push({
        title: title, category: String(d.category || '').trim() || null,
        arabic_text: ar, transliteration: tl, english_translation: en, reference: ref,
        youtube: String(d.youtube || '').trim() || null,
        created_at: d.created_at || new Date().toISOString()
      });
    });
    return { valid: valid, skipped: skipped };
  }

  function renderBackupPane(pane) {
    var configured = backendConfigured();
    pane.innerHTML =
      '<div class="card backup-card">' +
        '<h3>Backup &amp; restore</h3>' +
        '<p>' + (configured
          ? 'Duas are saved to Supabase and sync across your devices. You can still export a backup file here, and import a file to add duas.'
          : 'Duas are stored on this device in the browser. To move them to another device or browser, export a backup file here and import it there.') + '</p>' +
        '<div class="backup-row">' +
          '<button type="button" class="btn btn-outline" id="exportDuasBtn">Export duas file</button>' +
          '<button type="button" class="btn btn-outline" id="importDuasBtn">Import duas file</button>' +
          '<input type="file" id="importDuasFile" accept="application/json,.json" class="hidden" />' +
        '</div>' +
        '<p class="hint" id="backupMsg">' + state.duas.length + (state.duas.length === 1 ? ' dua' : ' duas') + ' currently saved.</p>' +
      '</div>';

    $('#exportDuasBtn').addEventListener('click', function () {
      var data = JSON.stringify({ app: 'al-maktabah', type: 'duas', version: 1, exported: new Date().toISOString(), duas: state.duas }, null, 2);
      var blob = new Blob([data], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'al-maktabah-duas.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 1500);
      $('#backupMsg').textContent = 'Exported ' + state.duas.length + (state.duas.length === 1 ? ' dua' : ' duas') + ' to al-maktabah-duas.json.';
      toast('Backup file created.');
    });

    var fileInput = $('#importDuasFile');
    $('#importDuasBtn').addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () {
        var built;
        try {
          var parsed = JSON.parse(String(reader.result));
          built = buildImportList(parsed);
        } catch (err) {
          fileInput.value = '';
          $('#backupMsg').textContent = 'Could not read that file — ' + ((err && err.message) || 'invalid backup.');
          toast('Import failed.', true);
          return;
        }
        var cfg = backendConfig();
        var now = new Date().toISOString();
        var added = 0;
        var queue = Promise.resolve();
        built.valid.forEach(function (row) {
          queue = queue.then(function () {
            if (!cfg) {
              var local = localDuas(); local.push(Object.assign({ id: makeId(), created_at: now, updated_at: now }, row)); setLocalDuas(local);
              added++; return Promise.resolve();
            }
            return backendInsertDua(cfg, Object.assign({ created_at: now, updated_at: now }, row)).then(function () { added++; return null; });
          });
        });
        queue.then(function () {
          fileInput.value = '';
          var done = function () {
            $('#backupMsg').textContent = 'Imported ' + added + (added === 1 ? ' dua' : ' duas') + (built.skipped ? ' (' + built.skipped + ' skipped)' : '') + '.';
            toast('Imported ' + added + (added === 1 ? ' dua' : ' duas') + (built.skipped ? ' (' + built.skipped + ' skipped)' : '') + '.');
            return loadDuas().then(function () { renderAdmin(); });
          };
          return done();
        }).catch(function (err) {
          fileInput.value = '';
          $('#backupMsg').textContent = 'Import stopped after ' + added + ' dua' + (added === 1 ? '' : 's') + ' — ' + ((err && err.message) || 'unknown error.');
          toast((err && err.message) || 'Import failed.', true);
        });
      };
      reader.readAsText(f);
    });
  }

  /* ------------------------------------------------------------------
     App shell: installability + offline (service worker)
     ------------------------------------------------------------------ */
  var deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    var btn = $('#installBtn');
    if (btn) btn.hidden = false;
  });
  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    var btn = $('#installBtn');
    if (btn) btn.hidden = true;
  });
  function updateMenuBadges() {
    var fb = $('#favBadge'), bb = $('#bkBadge');
    if (fb) {
      var fc = (state.favs.surahs || []).length + (state.favs.names || []).length + (state.favs.duas || []).length;
      fb.textContent = fc; fb.hidden = fc === 0;
    }
    if (bb) {
      var bc = state.bookmarks ? state.bookmarks.length : 0;
      bb.textContent = bc; bb.hidden = bc === 0;
    }
  }
  function initMoreMenu() {
    var btn = $('#moreBtn'), menu = $('#moreMenu');
    if (!btn || !menu) return;
    updateMenuBadges();
    function close() { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); }
    function open() { menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); }
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (menu.hidden) open(); else close();
    });
    menu.addEventListener('click', function (e) {
      var item = e.target.closest ? e.target.closest('.more-item') : null;
      if (!item) return;
      e.stopPropagation();
      e.preventDefault();
      close();
      var href = item.getAttribute('href');
      if (href) go(href);
    });
    document.addEventListener('click', function (e) {
      if (!menu.hidden && !(e.target.closest && e.target.closest('.more-wrap'))) close();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) close(); });
  }

  function isIOS() {
    var ua = navigator.userAgent || '';
    if (/iPad|iPhone|iPod/.test(ua)) return true;
    try { if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) return true; } catch (e) {}
    return false;
  }
  function isStandalone() {
    try { if (navigator.standalone === true) return true; } catch (e) {}
    try { if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) return true; } catch (e) {}
    return false;
  }
  function dismissIOSInstallHint() {
    store.set('alm_ios_hint_dismissed', true);
    var el = $('#iosHint'); if (el) el.remove();
  }
  function showIOSInstallHint() {
    if (!isIOS() || isStandalone()) return;
    if (store.get('alm_ios_hint_dismissed', false)) return;
    if ($('#iosHint')) return;
    var hint = document.createElement('div');
    hint.id = 'iosHint';
    hint.className = 'ios-hint';
    hint.setAttribute('role', 'note');
    hint.setAttribute('aria-label', 'Add Al-Maktabah to your Home Screen');
    hint.innerHTML =
      '<span class="ios-hint-ic" aria-hidden="true">' + IC.share + '</span>' +
      '<span class="ios-hint-txt">Add <strong>Al-Maktabah</strong> to your Home Screen — tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.</span>' +
      '<button type="button" class="ios-hint-x" aria-label="Dismiss install hint">' + IC.x + '</button>';
    document.body.appendChild(hint);
    var closeBtn = hint.querySelector('.ios-hint-x');
    if (closeBtn) closeBtn.addEventListener('click', dismissIOSInstallHint);
  }
  function initAppChrome() {
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
    var btn = $('#installBtn');
    if (btn) btn.addEventListener('click', function () {
      if (!deferredInstallPrompt) return;
      var prompt = deferredInstallPrompt;
      deferredInstallPrompt = null;
      btn.hidden = true;
      prompt.prompt();
      try {
        prompt.userChoice.then(function (choice) {
          if (choice && choice.outcome === 'accepted') toast('Al-Maktabah installed');
        }).catch(function () {});
      } catch (e) {}
    });
    try { setTimeout(showIOSInstallHint, 900); } catch (e) {}
  }

  /* ------------------------------------------------------------------
     Cross-device sync — light polling of the backend so changes made
     on another device appear here without a manual reload.
     ------------------------------------------------------------------ */
  var syncTimer = null;
  function startDuaSync() {
    stopDuaSync();
    if (!backendConfigured()) return;
    var cfg = backendConfig();
    function tick() {
      if (document.hidden) return;
      loadDuas().then(function () {
        var page = currentPageName();
        if (page === 'duas') renderDuas();
        else if (page === 'home') renderHome();
        else if (page === 'admin' && !modalOpen) renderAdmin();
      }).catch(function () {});
    }
    syncTimer = setInterval(tick, 45000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) tick();
    });
    window.addEventListener('focus', function () { tick(); });
  }
  function stopDuaSync() {
    if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
  }

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */
  function boot() {
    view = $('#view');
    modalRoot = $('#modalRoot');
    initTheme();
    initAppChrome();
    initMoreMenu();
    bindModalBasics();
    loadNames();

    Promise.all([loadQuran(), loadDuas()]).then(function () {
      renderPage();
      startDuaSync();
    }).catch(function (err) {
      view.innerHTML = '<div class="container page"><div class="empty"><h2 class="empty-title">Could not start</h2><p class="empty-sub">' + esc(err && err.message) + '</p></div></div>';
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
