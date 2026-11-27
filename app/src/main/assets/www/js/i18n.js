'use strict';
/* ===== Interface languages =====
 * The interface is written in Arabic. For another language every rendered text node (and placeholder /
 * label attribute) is looked up in that language's dictionary (i18n/<lang>.js, keys = the Arabic text):
 *   1. exact text, 2. sentence patterns with {} for embedded values, 3. known phrases inside the text.
 * Quran text, tafsir and the user's own notes are never translated (see SKIP). */
const I18N = (() => {
  const LANGS = [['ar', 'العربية'], ['en', 'English'], ['tr', 'Türkçe'], ['id', 'Bahasa Indonesia'], ['ur', 'اردو'], ['fr', 'Français']];
  const LOCALE = { ar: 'ar-EG', en: 'en-GB', tr: 'tr-TR', id: 'id-ID', ur: 'ur-PK', fr: 'fr-FR' };
  const RTL = { ar: 1, ur: 1 };
  const SKIP = '[translate="no"], .page, .qprev, .qline, .qbox, .q-ayah, .basm, .tfbody, .note, .mini-note, .rsel, .heard, textarea, script, style';
  const AR = /[ء-ي]/;
  let lang = 'ar', exact = new Map(), pats = [], segRe = null, segMap = new Map(), cache = new Map(), obs = null;

  const detect = () => {
    for (const l of navigator.languages || [navigator.language || 'ar']) {
      const c = String(l).slice(0, 2).toLowerCase();
      if (LOCALE[c]) return c;
      if (c === 'ms') return 'id'; // Malay readers: Indonesian is the closest
    }
    return 'en';
  };
  // Latin digits for the other languages; Arabic punctuation only becomes Latin in left-to-right languages
  const digits = s => { s = s.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/٪/g, '%'); return RTL[lang] ? s : s.replace(/،/g, ',').replace(/؟/g, '?').replace(/؛/g, ';'); };
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const build = () => {
    exact = new Map(); pats = []; segMap = new Map(); cache = new Map();
    const d = (window.I18N_DATA || {})[lang] || {};
    for (const k in d) {
      if (!d[k]) continue;
      if (k.includes('{}')) pats.push([new RegExp('^' + escRe(k).replace(/\\\{\\\}/g, '(.+?)') + '$'), d[k], k.length]);
      else { exact.set(k, d[k]); if (k.length >= 2) segMap.set(k, d[k]); }
    }
    pats.sort((a, b) => b[2] - a[2]);
    // surah names (Latin letters), so "سورة البقرة" or "البقرة ٢٥٥" read well
    // (one-letter names — ص ق ن — are left out: «ص» also abbreviates «صفحة»)
    if (lang !== 'ur') Q.SU.forEach((s, i) => { if (s.name.length > 1 && !segMap.has(s.name)) segMap.set(s.name, F.surahLatin(i)); });
    // a phrase matches only as whole words — where it begins or ends with a letter
    const ks = [...segMap.keys()].sort((a, b) => b.length - a.length)
      .map(k => (AR.test(k[0]) ? '(?<![\\u0621-\\u064A])' : '') + escRe(k) + (AR.test(k[k.length - 1]) ? '(?![\\u0621-\\u064A\\u064B-\\u0652])' : ''));
    segRe = ks.length ? new RegExp('(?:' + ks.join('|') + ')', 'g') : null;
  };
  const tr = s => {
    if (lang === 'ar' || !s || !AR.test(s)) return s;
    if (cache.has(s)) return cache.get(s);
    const lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], t = s.trim();
    let out = exact.get(t);
    if (out == null) { // the same text with surrounding punctuation
      const m = t.match(/^([·:،—\-|«»"()\s]*)(.*?)([·:،—\-|«»"()?؟.\s]*)$/);
      if (m && m[2] !== t && exact.has(m[2])) out = m[1] + exact.get(m[2]) + m[3];
    }
    if (out == null) for (const [re, val] of pats) {
      const m = t.match(re); if (!m) continue;
      let i = 1; out = val.replace(/\{\}/g, () => tr(m[i++] || '')); break;
    }
    if (out == null) {
      const parts = t.split(/( · | — | – |، |\n)/);
      if (parts.length > 1) out = parts.map((x, i) => (i % 2 ? x : tr(x))).join('');
    }
    if (out == null) out = segRe ? t.replace(segRe, k => segMap.get(k)) : t;
    out = lead + digits(out) + tail;
    if (cache.size > 4000) cache.clear();
    cache.set(s, out);
    return out;
  };
  const skip = el => !!(el && el.closest && el.closest(SKIP));
  const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
  const node = n => {
    if (n.nodeType === 3) {
      if (n.__tr === n.data || skip(n.parentElement)) return;
      const v = tr(n.data); n.__tr = v; if (v !== n.data) n.data = v;
    } else if (n.nodeType === 1) {
      if (skip(n)) return;
      for (const a of ATTRS) { const v = n.getAttribute(a); if (v && AR.test(v)) n.setAttribute(a, tr(v)); }
      const w = document.createTreeWalker(n, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
        acceptNode: x => (x.nodeType === 1 && x.matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      let x; while ((x = w.nextNode())) {
        if (x.nodeType === 3) { if (x.__tr !== x.data && AR.test(x.data)) { const v = tr(x.data); x.__tr = v; if (v !== x.data) x.data = v; } }
        else for (const a of ATTRS) { const v = x.getAttribute(a); if (v && AR.test(v)) x.setAttribute(a, tr(v)); }
      }
    }
  };
  const watch = () => {
    if (obs) obs.disconnect();
    if (lang === 'ar') return;
    node(document.body);
    obs = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'characterData') node(m.target);
        else m.addedNodes.forEach(n => { node(n); if (n.nodeType === 1 && (n.matches('[data-tr]') || n.querySelector('[data-tr]'))) fillMeanings(n.parentNode || n); });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  const apply = () => {
    document.documentElement.lang = lang;
    document.documentElement.dir = RTL[lang] ? 'rtl' : 'ltr';
    build(); watch();
  };
  const set = l => { lang = LOCALE[l] ? l : 'ar'; Store.S.ui.lang = lang; Store.save(); apply(); meaning.cur = null; };
  const init = () => { lang = Store.S.ui.lang || detect(); if (!LOCALE[lang]) lang = 'ar'; Store.S.ui.lang = lang; apply(); };

  /* Translations of the meanings: downloaded once per language and kept on the device.
   * Editions (fawazahmed0/quran-api, from Tanzil and QuranEnc): Saheeh International (Umm Muhammad),
   * Diyanet İşleri, Indonesian Islamic Affairs Ministry, Abul A'la Maududi, Muhammad Hamidullah. */
  // every translation that can be downloaded (code, name in its own language, edition of fawazahmed0/quran-api);
  // the first five are also the interface languages
  const TRANS = [
    ['en', 'English', 'eng-ummmuhammad'], ['tr', 'Türkçe', 'tur-diyanetisleri'], ['id', 'Bahasa Indonesia', 'ind-indonesianislam'], ['ur', 'اردو', 'urd-abulaalamaududi'], ['fr', 'Français', 'fra-muhammadhamidul'], ['tl', 'Transliteration (Latin letters)', 'ara-quran-la'],
    ['es', 'Español', 'spa-juliocortes'], ['ru', 'Русский', 'rus-elmirkuliev'], ['zh', '中文', 'zho-majian'], ['fa', 'فارسی', 'fas-abdolmohammaday'], ['ms', 'Bahasa Melayu', 'msa-abdullahmuhamma'],
    ['hi', 'हिन्दी', 'hin-suhelfarooqkhan'], ['bn', 'বাংলা', 'ben-muhiuddinkhan'], ['de', 'Deutsch', 'deu-asfbubenheimand'], ['ps', 'پښتو', 'pus-abdulwalikhan'], ['so', 'Soomaali', 'som-mahmudmuhammada'],
    ['sw', 'Kiswahili', 'swa-alimuhsinalbarw'], ['ha', 'Hausa', 'hau-abubakarmahmoud'], ['ko', '한국어', 'kor-hamidchoi'], ['ja', '日本語', 'jpn-ryoichimita'], ['th', 'ไทย', 'tha-kingfahadquranc'],
    ['ku', 'کوردی', 'kur-muhammadsalehba'], ['uz', 'Oʻzbekcha', 'uzb-muhammadsodikmu'], ['nl', 'Nederlands', 'nld-fredleemhuis'], ['it', 'Italiano', 'ita-hamzarobertopic'], ['pt', 'Português', 'por-helminasr'],
    ['az', 'Azərbaycanca', 'aze-vasimmammadaliy'], ['sq', 'Shqip', 'sqi-hassannahi'], ['bs', 'Bosanski', 'bos-korkut'], ['ml', 'മലയാളം', 'mal-abdulhameedmada'], ['ta', 'தமிழ்', 'tam-abdulhameedbaqa'],
    ['te', 'తెలుగు', 'tel-muhammadazizurr'], ['vi', 'Tiếng Việt', 'vie-hassanabdulkari'], ['am', 'አማርኛ', 'amh-muhammedsadiqan'], ['kk', 'Қазақша', 'kaz-khalifahaltai'], ['fil', 'Filipino', 'fil-abdullatifeduar'],
    ['ro', 'Română', 'ron-georgegrigore'], ['tg', 'Тоҷикӣ', 'tgk-khojamirov'], ['ne', 'नेपाली', 'nep-ahlalhadithcent'], ['si', 'සිංහල', 'sin-naseemismailand'], ['km', 'ខ្មែរ', 'khm-cambodianmuslim'],
    ['rw', 'Kinyarwanda', 'kin-rwandamuslimsas'], ['yo', 'Yorùbá', 'yor-shaykhaburahima'], ['uk', 'Українська', 'ukr-yakubovych'], ['pl', 'Polski', 'pol-jozefabielawski'], ['sv', 'Svenska', 'swe-knutbernstrom'],
    ['he', 'עברית', 'heb-darusalamhousei'], ['my', 'မြန်မာ', 'mya-hashimtinmyint'], ['gu', 'ગુજરાતી', 'guj-rabilaalomari'],
  ];
  const EDITION = Object.fromEntries(TRANS.map(t => [t[0], t[2]]));
  const CDN = 'https://raw.githubusercontent.com/fawazahmed0/quran-api/1/editions/';
  const MEAN_KEY = l => 'mean/' + l;
  const meaning = { cur: null, loading: null };
  const fetchMeaning = async l => {
    if (!EDITION[l]) throw new Error('no edition');
    const r = await fetch(CDN + EDITION[l] + '.min.json'); if (!r.ok) throw new Error('http ' + r.status);
    const d = await r.json(), a = (d.quran || []).map(x => x.text);
    if (a.length !== Q.N) throw new Error('unexpected size ' + a.length);
    await Blobs.put(MEAN_KEY(l), a);
    return a;
  };
  const hasMeaning = l => Blobs.get(MEAN_KEY(l)).then(x => !!x).catch(() => false);
  const removeMeaning = l => { if (meaning.cur && meaning.cur.lang === l) meaning.cur = null; return Blobs.del(MEAN_KEY(l)); };
  const loadMeaning = (download) => {
    if (lang === 'ar' || !EDITION[lang]) return Promise.resolve(null);
    if (meaning.cur && meaning.cur.lang === lang) return Promise.resolve(meaning.cur);
    if (meaning.loading && meaning.loading.lang === lang) return meaning.loading.p;
    const l = lang, p = (async () => {
      let a = await Blobs.get(MEAN_KEY(l)).catch(() => null);
      if (!a) {
        if (download === false || !Net.auto()) return null;
        try { a = await fetchMeaning(l); } catch (e) { return null; }
      }
      meaning.cur = { lang: l, a };
      return meaning.cur;
    })();
    meaning.loading = { lang: l, p }; return p;
  };
  // after the first start in another language, fetch its meanings quietly
  const ensureMeaning = async () => {
    if (lang === 'ar' || !EDITION[lang] || !Net.auto()) return;
    if (await hasMeaning(lang)) return;
    loadMeaning().then(m => { if (m) document.dispatchEvent(new Event('meaning')); });
  };
  // fill every element with data-tr="<ayah index>" with its translation
  const fillMeanings = async root => {
    const els = (root || document).querySelectorAll('[data-tr]'); if (!els.length || lang === 'ar') return;
    const m = await loadMeaning(); if (!m) return;
    els.forEach(el => { const g = +el.dataset.tr; el.textContent = m.a[g] || ''; el.dir = RTL[lang] ? 'rtl' : 'ltr'; });
  };
  document.addEventListener('meaning', () => fillMeanings());
  const meaningHtml = g => (lang === 'ar' ? '' : `<p class="mean" data-tr="${g}" translate="no"></p>`);
  return { LANGS, TRANS, EDITION, fetchMeaning, init, set, tr, get lang() { return lang; }, get loc() { return LOCALE[lang]; }, get rtl() { return !!RTL[lang]; }, loadMeaning, hasMeaning, removeMeaning, ensureMeaning, fillMeanings, meaningHtml, detect };
})();
