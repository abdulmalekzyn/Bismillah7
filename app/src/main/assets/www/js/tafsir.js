'use strict';
/* ---------- tafsir ---------- */
const Tafsir = (() => {
  const BASE = 'https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/';
  // g: 'hifz' short tafsirs that help memorise, 'rabt' references that help link verses, 'lugha' words & grammar
  const LIST = [
    ['ar-tafsir-al-mukhtasar', 'المختصر في التفسير', 'hifz', 'مختصر واضح، يبدأ كل سورة بمقاصدها فيعين على تصوّر موضوعها'],
    ['ar-tafsir-muyassar', 'التفسير الميسَّر', 'hifz', 'معنى الآية بعبارة سهلة قصيرة — مناسب قبل الحفظ مباشرة'],
    ['ar-tafseer-al-saddi', 'تفسير السعدي', 'hifz', 'معانٍ وفوائد سلسة تقرّب الآية إلى القلب'],
    ['ar-tafsir-al-jalalayn', 'تفسير الجلالين', 'hifz', 'شرح موجز ملاصق للفظ الآية'],
    ['al-wajiz-wahidi', 'الوجيز للواحدي', 'hifz', 'من أوجز التفاسير وأقدمها'],
    ['al-muyassar-fi-al-gharib', 'الميسَّر في غريب القرآن', 'lugha', 'معاني الكلمات الغريبة في الآية — يمنع حفظ ما لا تفهم'],
    ['asseraj-fi-bayan-gharib-alquran', 'السراج في بيان غريب القرآن', 'lugha', 'معاني المفردات بإيجاز'],
    ['al-i-rab-al-muyassar', 'الإعراب الميسَّر', 'lugha', 'إعراب مبسّط يضبط حركات الكلمات'],
    ['nazam-al-durar-al-biqa-i', 'نظم الدرر في تناسب الآيات والسور (البقاعي)', 'rabt', 'أوسع كتاب في وجه اتصال كل آية بما قبلها — أصل في ربط الآيات'],
    ['ar-tafseer-tahrir-al-tanwir', 'التحرير والتنوير (ابن عاشور)', 'rabt', 'يعتني بالمناسبة بين الآيات ومقاصد السور'],
    ['ar-tafsir-ibn-kathir', 'تفسير ابن كثير', 'rabt', 'يفسّر القرآن بالقرآن فيربط الآية بنظائرها'],
    ['adwa-al-bayan', 'أضواء البيان (الشنقيطي)', 'rabt', 'تفسير القرآن بالقرآن — يجمع المواضع المتشابهة'],
    ['tadabbur-wa-amal', 'تدبّر وعمل', 'rabt', 'وقفات تدبّرية وعملية تثبّت المعنى'],
    ['ar-tafsir-al-tabari', 'تفسير الطبري', 'rabt', 'المرجع الأم بالمأثور'],
    ['ar-tafsir-al-baghawi', 'تفسير البغوي', 'rabt', 'تفسير بالمأثور متوسط الحجم'],
    ['ar-tafseer-al-qurtubi', 'تفسير القرطبي', 'rabt', 'الجامع لأحكام القرآن'],
    ['ar-tafsir-al-wasit', 'التفسير الوسيط (طنطاوي)', 'rabt', 'تفسير معاصر مفصّل'],
    ['fath-al-qadir-al-shawkani', 'فتح القدير (الشوكاني)', 'rabt', 'يجمع بين الرواية والدراية'],
    ['tafsir-ibn-al-jawzi', 'زاد المسير (ابن الجوزي)', 'rabt', 'يجمع الأقوال باختصار'],
    ['tafsir-ibn-uthaymeen', 'تفسير ابن عثيمين', 'rabt', 'فوائد مستنبطة من الآيات'],
    // tafsirs in other languages (code = the language of the text)
    ['en-tafisr-ibn-kathir', 'Tafsir Ibn Kathir', 'lang', 'English', 'en'], ['en-tafsir-maarif-ul-quran', "Ma'ariful Quran", 'lang', 'English', 'en'], ['en-al-jalalayn', 'Al-Jalalayn', 'lang', 'English', 'en'], ['en-tafsir-al-mukhtasar', 'Al-Mukhtasar', 'lang', 'English', 'en'],
    ['tafseer-ibn-e-kaseer-urdu', 'تفسیر ابن کثیر', 'lang', 'اردو', 'ur'], ['ur-tafsir-as-saadi-urdu', 'تفسیر السعدی', 'lang', 'اردو', 'ur'], ['tafsir-bayan-ul-quran', 'بیان القرآن', 'lang', 'اردو', 'ur'], ['tafsir-fe-zalul-quran-syed-qatab', 'فی ظلال القرآن', 'lang', 'اردو', 'ur'],
    ['bn-tafseer-ibn-e-kaseer', 'ইবনে কাসীর', 'lang', 'বাংলা', 'bn'], ['bengali-mokhtasar', 'আল-মুখতাসার', 'lang', 'বাংলা', 'bn'],
    ['russian-mokhtasar', 'Аль-Мухтасар', 'lang', 'Русский', 'ru'], ['tafsir-as-saadi-russian', 'Тафсир ас-Саади', 'lang', 'Русский', 'ru'], ['ru-tafsir-ibne-kahtir', 'Тафсир Ибн Касир', 'lang', 'Русский', 'ru'],
    ['indonesian-mokhtasar', 'Al-Mukhtasar', 'lang', 'Bahasa Indonesia', 'id'], ['id-tafsir-as-saadi', 'Tafsir As-Saadi', 'lang', 'Bahasa Indonesia', 'id'], ['in-tafsir-jalalayn', 'Tafsir Jalalayn', 'lang', 'Bahasa Indonesia', 'id'],
    ['turkish-mokhtasar', 'El-Muhtasar', 'lang', 'Türkçe', 'tr'], ['tr-tafsir-ibne-kathir', 'İbn Kesir', 'lang', 'Türkçe', 'tr'],
    ['french-mokhtasar', 'Al-Mukhtasar', 'lang', 'Français', 'fr'], ['persian-mokhtasar', 'المختصر', 'lang', 'فارسی', 'fa'], ['chinese-mokhtasar', '古兰经简注', 'lang', '中文', 'zh'], ['japanese-mokhtasar', 'アル・ムフタサル', 'lang', '日本語', 'ja'],
    ['tagalog-mokhtasar', 'Al-Mukhtasar', 'lang', 'Filipino', 'fil'], ['italian-mokhtasar', 'Al-Mukhtasar', 'lang', 'Italiano', 'it'], ['bosnian-mokhtasar', 'Al-Mukhtasar', 'lang', 'Bosanski', 'bs'], ['malayalam-mokhtasar', 'അൽ-മുഖ്തസർ', 'lang', 'മലയാളം', 'ml'],
    ['khmer-mokhtasar', 'អាល់-មុគតាសារ', 'lang', 'ខ្មែរ', 'km'], ['vietnamese-mokhtasar', 'Al-Mukhtasar', 'lang', 'Tiếng Việt', 'vi'], ['sinhalese-mokhtasar', 'අල්-මුක්තසර්', 'lang', 'සිංහල', 'si'], ['assamese-mokhtasar', 'আল-মুখতাছাৰ', 'lang', 'অসমীয়া', 'as'], ['sq-saadi', 'Tefsiri es-Sadi', 'lang', 'Shqip', 'sq'],
  ];
  const GROUPS = [['hifz', 'تعين على الحفظ', 'قصيرة وسهلة، اقرأها قبل حفظ المقطع ليثبت بفهم'], ['lugha', 'المفردات والإعراب', 'لضبط معاني الكلمات وحركاتها'], ['rabt', 'مراجع تعين على الربط والفهم', 'لربط الآية بما قبلها وبنظائرها، وفهم مقاصد السورة'], ['lang', 'تفاسير بلغات أخرى', '']];
  const RTL = ['ar', 'ur', 'fa', 'ps', 'ku', 'he', 'sd']; // right-to-left languages
  const TR = 'tr:'; // a translation of the meanings is chosen like a tafsir: "tr:<language code>"
  const isTr = id => String(id).startsWith(TR);
  const trInfo = id => I18N.TRANS.find(t => t[0] === String(id).slice(3)) || I18N.TRANS[0];
  const info = slug => LIST.find(t => t[0] === slug) || LIST[1];
  const name = slug => (isTr(slug) ? trInfo(slug)[1] : info(slug)[1]);
  const SHORT = { 'nazam-al-durar-al-biqa-i': 'نظم الدرر', 'ar-tafseer-tahrir-al-tanwir': 'ابن عاشور', 'ar-tafsir-ibn-kathir': 'ابن كثير', 'adwa-al-bayan': 'أضواء البيان', 'ar-tafsir-al-mukhtasar': 'المختصر', 'ar-tafsir-muyassar': 'الميسَّر', 'ar-tafseer-al-saddi': 'السعدي', 'ar-tafsir-al-jalalayn': 'الجلالين', 'al-muyassar-fi-al-gharib': 'غريب القرآن', 'asseraj-fi-bayan-gharib-alquran': 'السراج', 'al-i-rab-al-muyassar': 'الإعراب' };
  const short = slug => (isTr(slug) ? trInfo(slug)[1] : SHORT[slug] || (info(slug)[2] === 'lang' ? info(slug)[1] + ' · ' + info(slug)[4] : name(slug).split(' (')[0].replace('تفسير ', '')));
  const key = (slug, s) => `tf/${slug}/${String(s + 1).padStart(3, '0')}`;
  const clean = t => String(t || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\(p-[\d٠-٩]+\)/g, '').trim(); // drop printed-page markers
  const fetchSurah = async (slug, s) => {
    const r = await fetch(`${BASE}${slug}/${s + 1}.json`); if (!r.ok) throw new Error('http ' + r.status);
    const raw = await r.json(), arr = raw.ayahs || raw, out = new Array(Q.SU[s].count).fill('');
    for (const x of arr) if (x && x.ayah >= 1 && x.ayah <= out.length) out[x.ayah - 1] = clean(x.text);
    await Blobs.put(key(slug, s), out); return out;
  };
  // a surah of a tafsir from the device; nothing is fetched without the user asking (see ask)
  const surah = async (slug, s) => {
    const a = await Blobs.get(key(slug, s)).catch(() => null); if (a) return a;
    throw new Error('missing');
  };
  // text for one ayah; grouped ayahs are explained with an earlier one
  const ayah = async (slug, g) => {
    if (isTr(slug)) {
      const c = slug.slice(3); let a = await Blobs.get('mean/' + c).catch(() => null);
      if (!a) throw new Error('missing');
      return { txt: a[g] || '', from: Q.ref(g).a, same: true, rtl: RTL.includes(c) };
    }
    const r = Q.ref(g), arr = await surah(slug, r.s);
    let a = r.a - 1; while (a > 0 && !arr[a]) a--;
    return { txt: arr[a] || '', from: a + 1, same: a === r.a - 1, rtl: RTL.includes(info(slug)[4] || 'ar') };
  };
  const hasSurah = (slug, s) => (isTr(slug) ? count(slug).then(n => n > 0) : Blobs.get(key(slug, s)).then(x => !!x).catch(() => false));
  const count = slug => (isTr(slug) ? Blobs.get('mean/' + slug.slice(3)).then(a => (a ? 114 : 0)).catch(() => 0) : Blobs.keys(`tf/${slug}/`).then(k => k.length).catch(() => 0));
  const run = async (slug, only, quiet) => {
    if (isTr(slug)) { // one file for the whole Quran
      const c = slug.slice(3); if (await count(slug)) { if (!quiet) UI.toast('محمّل من قبل'); return; }
      DL.run('tf:' + slug, name(slug), [0], () => I18N.fetchMeaning(c), quiet); return;
    }
    const have = new Set(await Blobs.keys(`tf/${slug}/`).catch(() => []));
    const items = []; for (let s = 0; s < 114; s++) if ((only == null || only === s) && !have.has(key(slug, s))) items.push(s);
    if (!items.length) { if (!quiet) UI.toast('محمّل من قبل'); return; }
    DL.run('tf:' + slug, name(slug), items, s => fetchSurah(slug, s), quiet);
  };
  // one surah only (a small download), or the whole book; the user decides
  const ask = (slug, s) => {
    const nm = esc(name(slug));
    UI.sheet(`<h3>${ic('download')} تنزيل التفسير</h3><p><span translate="no">${nm}</span> غير منزَّل${isTr(slug) ? '' : ' لهذه السورة'}. ماذا تريد؟</p>
      <div class="col gap">${isTr(slug) ? '' : `<button class="btn pri" data-a="tfDlSurah" data-s="${s}">سورة <span translate="no">${esc(F.surah(s))}</span> فقط (حجم صغير)</button>`}<button class="btn ${isTr(slug) ? 'pri' : ''}" data-a="tfDlAll">${isTr(slug) ? 'تنزيل الترجمة' : 'القرآن كاملًا'}</button><button class="btn" data-a="sheetClose">ليس الآن</button></div>`);
  };
  Act.tfDlSurah = el => { UI.closeSheet(); Net.ask(name(cur()), 0, () => { run(cur(), +el.dataset.s, false); setTimeout(() => V.on && fill(), 1500); }); };
  Act.tfDlAll = () => { UI.closeSheet(); download(cur(), null, false); };
  // quiet: started by the app (Wi-Fi only unless the user allowed mobile data); otherwise the user asked, so ask about mobile data
  const download = (slug, only, quiet) => { // only: one surah (index) or null for all
     if (quiet) { if (Net.auto()) run(slug, only, true); } else Net.ask(name(slug), isTr(slug) ? 1 : 0, () => run(slug, only, false)); };
  const remove = async slug => { if (isTr(slug)) { await I18N.removeMeaning(slug.slice(3)); } else await Blobs.delPrefix(`tf/${slug}/`); };
  // every tafsir the user picks is kept complete on the device (deleted only by the user)
  const tried = new Set();
  const ensure = async slug => {
    if (!slug || tried.has(slug) || (DL.get('tf:' + slug) || {}).on || !Net.auto()) return;
    tried.add(slug);
    if ((await count(slug)) < (isTr(slug) ? 1 : 114)) run(slug, null, true);
  };
  const choose = slug => {
    const u = Store.S.ui; u.tafsir = slug;
    u.tfRecent = [slug, ...(u.tfRecent || []).filter(x => x !== slug)].slice(0, 6); Store.save();
  };
  const paras = t => t.split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('');

  /* ---- the tafsir panel: the bottom third of the mushaf screen ---- */
  const V = { g: 0, on: false };
  const cur = () => Store.S.ui.tafsir || 'ar-tafsir-muyassar';
  const selectHtml = () => {
    const c = cur(), opt = (v, n) => `<option value="${v}" ${v === c ? 'selected' : ''}>${esc(n)}</option>`;
    return GROUPS.map(([k, t]) => `<optgroup label="${esc(t)}">${LIST.filter(x => x[2] === k).map(x => opt(x[0], x[1] + (k === 'lang' ? ' · ' + x[3] : ''))).join('')}</optgroup>`).join('')
      + `<optgroup label="ترجمة المعاني">${I18N.TRANS.map(t => opt(TR + t[0], t[1])).join('')}</optgroup>`;
  };
  const recHtml = () => {
    const c = cur(), l = (Store.S.ui.tfRecent || []).filter(x => x === c || isTr(x) || LIST.some(t => t[0] === x));
    return l.map(x => `<button class="chip ${x === c ? 'on' : ''}" data-a="tfQuick" data-v="${x}" translate="no">${esc(short(x))}</button>`).join('');
  };
  const panelHtml = () => `<div class="tfp-in">
    <div class="tfp-body tfbody" id="tfp-body" translate="no" style="font-size:${FS()}px"></div>
    <div class="tfp-rec" id="tfp-rec">${recHtml()}</div>
    <div class="tfp-sel"><select data-c="tfSel" aria-label="التفسير">${selectHtml()}</select><span id="tfp-dl"></span></div>
    <nav class="tfp-bar">
      <button data-a="tfStep" data-v="-1">${ic('prev')}<span>السابق</span></button>
      <button data-a="tfStep" data-v="1">${ic('next')}<span>التالي</span></button>
      <button data-a="tfPicker">${ic('list')}<span>كل التفاسير</span></button>
      <button data-a="tfNote" class="${Store.S.notes.some(n => n.g === V.g) ? 'on' : ''}">${ic('edit')}<span>الملاحظة</span></button>
      <button data-a="tfMark" class="${Store.S.marks[V.g] ? 'on' : ''}">${ic('bookmark')}<span>علامة</span></button>
    </nav></div>`;
  let seq = 0;
  const cacheTxt = { slug: '', g: -1, x: null };
  const fill = async () => {
    const box = $('#tfp-body'); if (!box) return;
    const slug = cur(), g = V.g, my = ++seq;
    const top = `<div class="tfp-top"><small class="mut grow">${F.ayahRef(g)}</small><button class="ib sm" data-a="tfFont" data-v="-1" aria-label="تصغير الخط">${ic('minus')}</button><button class="ib sm" data-a="tfFont" data-v="1" aria-label="تكبير الخط">${ic('plus')}</button><button class="btn sm" data-a="tfCopy">${ic('copy')} نسخ</button><button class="ib sm" data-a="tfClose" aria-label="إغلاق">${ic('x')}</button></div>`;
    box.innerHTML = top + '<p class="mut c">…</p>';
    dlBox();
    let html;
    try {
      const x = await ayah(slug, g); if (my !== seq) return;
      cacheTxt.slug = slug; cacheTxt.g = g; cacheTxt.x = x;
      html = x.txt ? `${x.same ? '' : `<p class="tag">${isTr(slug) ? '' : 'تفسير هذه الآية مذكور مع الآية ' + num(x.from)}</p>`}<div class="tfl-t" dir="${x.rtl ? 'rtl' : 'ltr'}">${paras(x.txt)}</div>` : '<p class="mut c">لا يوجد تفسير لهذه الآية في هذا الكتاب.</p>';
    } catch (e) {
      if (my !== seq) return; cacheTxt.x = null;
      html = `<div class="tfp-ask"><p class="mut">${e.message === 'missing' ? (isTr(slug) ? 'هذه الترجمة غير منزَّلة.' : 'هذا التفسير غير منزَّل لهذه السورة.') : 'تعذّر جلب التفسير الآن — جرّب لاحقًا.'}</p><button class="btn pri" data-a="tfAsk">${ic('download')} تنزيل…</button></div>`;
    }
    box.innerHTML = top + html; box.scrollTop = 0;
  };
  // the small download box beside the chooser: shows the progress, or offers to download the whole book
  const dlBox = async () => {
    const el = $('#tfp-dl'); if (!el) return; const slug = cur(), j = DL.get('tf:' + slug);
    if (j && j.on) { el.innerHTML = `<small class="mut">${num(Math.round(j.done / Math.max(1, j.total) * 100))}٪</small>`; return; }
    const n = await count(slug); if (cur() !== slug || !$('#tfp-dl')) return;
    el.innerHTML = n >= (isTr(slug) ? 1 : 114) ? `<span class="ok">${ic('check')}</span>` : `<button class="ib sm" data-a="tfDl" aria-label="تنزيل">${ic('download')}</button>`;
  };
  const sync = () => { // after a change: keep the mushaf selection and the panel in step
    if (typeof Mushaf !== 'undefined') Mushaf.select(V.on ? V.g : null);
    if ($('#tfp')) $('#tfp').innerHTML = V.on ? panelHtml() : '';
    const root = $('#view'); if (root) root.classList.toggle('tfon', V.on);
    if (V.on) { fill(); const w = $('#mwrap'); if (w) w.classList.add('tfpad'); }
  };
  // open the panel on ayah g (on the mushaf screen)
  const open = g => {
    V.g = g == null ? (typeof Mushaf !== 'undefined' ? Mushaf.current() : 0) : g; V.on = true;
    if (UI.tab !== 'mushaf' || UI.depth) { Mushaf.open({ page: Editions.pageOf(Store.S.ui.edition, V.g) }); }
    else if (Mushaf.pageOfAyah(V.g) !== Mushaf.R.page) Mushaf.goPage(Mushaf.pageOfAyah(V.g));
    else UI.render();
    setTimeout(() => Mushaf.reveal(V.g), 60);
  };
  const close = () => { V.on = false; if (typeof Mushaf !== 'undefined') Mushaf.select(null); UI.render(); };
  const step = d => {
    V.g = Math.max(0, Math.min(Q.N - 1, V.g + d));
    if (Mushaf.pageOfAyah(V.g) !== Mushaf.R.page) { Mushaf.goPage(Mushaf.pageOfAyah(V.g)); return; } // render() redraws the panel
    sync(); Mushaf.reveal(V.g);
  };

  /* the full list: tafsirs by group, other languages, and translations of the meanings */
  let ptab = 'mine';
  const have = {}; // tafsir/translation id -> surahs on the device (114 = complete)
  const mark = id => (have[id] >= (isTr(id) ? 1 : 114) ? `<span class="tag ok">${ic('check')} منزَّل</span>` : have[id] > 0 ? `<span class="tag">${num(have[id])} / ${num(114)} سورة</span>` : `<span class="tag off">غير منزَّل</span>`);
  const pickBody = () => {
    const c = cur(), btn = (slug, n, h) => `<button class="mcard ${slug === c ? 'on' : ''}" data-a="tfPickGo" data-v="${slug}"><div class="row"><b class="grow" translate="no">${esc(n)}</b>${mark(slug)}</div>${h ? `<p>${esc(h)}</p>` : ''}</button>`;
    if (ptab === 'tr') return `<p class="mut sm">ترجمة معاني القرآن بلغتك: تُنزَّل مرة واحدة (نحو ١–٣ م.ب) وتبقى على الجهاز.</p><div class="col gap">${I18N.TRANS.map(t => btn(TR + t[0], t[1], '')).join('')}</div>`;
    if (ptab === 'lang') {
      const langs = [...new Set(LIST.filter(x => x[2] === 'lang').map(x => x[4]))];
      return `<p class="mut sm">تفاسير مترجمة أو مكتوبة بلغات أخرى.</p>${langs.map(c => `<p class="lbl" translate="no">${esc((I18N.TRANS.find(t => t[0] === c) || [0, c])[1])}</p><div class="col gap">${LIST.filter(x => x[4] === c && x[2] === 'lang').map(x => btn(x[0], x[1], x[3])).join('')}</div>`).join('')}`;
    }
    return GROUPS.filter(x => x[0] !== 'lang').map(([k, t, d]) => `<p class="lbl">${t}</p><p class="mut sm" style="margin-top:-4px">${d}</p><div class="col gap">${LIST.filter(x => x[2] === k).map(x => btn(x[0], x[1], x[3])).join('')}</div>`).join('');
  };
  const picker = async () => {
    if (!Object.keys(have).length || Date.now() - (have._t || 0) > 4000) { const ids = LIST.map(x => x[0]).concat(I18N.TRANS.map(t => TR + t[0])); const ns = await Promise.all(ids.map(count)); ids.forEach((id, i) => { have[id] = ns[i]; }); have._t = Date.now(); }
    sheetPick();
  };
  const sheetPick = () => UI.sheet(`<h3>${ic('text')} التفاسير والترجمات</h3><div class="seg">${[['mine', 'العربية'], ['lang', 'لغات أخرى'], ['tr', 'ترجمة المعاني']].map(([k, l]) => `<button class="${ptab === k ? 'on' : ''}" data-a="tfPickTab" data-v="${k}">${l}</button>`).join('')}</div><div class="tfpick">${pickBody()}</div>`);
  Act.tfPickTab = el => { ptab = el.dataset.v; sheetPick(); };
  Act.tfPicker = () => picker();
  Act.tfPickGo = el => { choose(el.dataset.v); UI.closeSheet(); if (V.on) sync(); };
  Act.tfQuick = el => { choose(el.dataset.v); sync(); };
  Chg.tfSel = el => { choose(el.value); sync(); };
  Act.tfStep = el => step(+el.dataset.v);
  Act.tfClose = () => close();
  const FS = () => Store.S.ui.tfFont || 17;
  Act.tfFont = el => { Store.S.ui.tfFont = Math.max(12, Math.min(34, FS() + 2 * +el.dataset.v)); Store.save(); const b = $('#tfp-body'); if (b) b.style.fontSize = FS() + 'px'; };
  Act.tfAsk = () => ask(cur(), Q.ref(V.g).s);
  Act.tfDl = () => ask(cur(), Q.ref(V.g).s);
  Act.tfMark = () => Cats.pickMark(V.g);
  // a note from here is bound to the ayah and to the tafsir being read
  Act.tfNote = () => {
    const slug = cur(), ex = cacheTxt.g === V.g && cacheTxt.slug === slug && cacheTxt.x ? cacheTxt.x.txt : '';
    Journal.editNote(null, V.g, false, ex ? { tf: slug, tfName: name(slug), tfText: ex } : null);
  };
  Act.tfCopy = async () => {
    const g = V.g, slug = cur(), x = cacheTxt.g === g && cacheTxt.slug === slug ? cacheTxt.x : null, m = await I18N.loadMeaning(false);
    const ref = F.ayahRef(g), ay = `${Q.A[g]} ﴿${adig(Q.ref(g).a)}﴾ — ${ref}`;
    const mean = m && m.a[g] ? m.a[g] : '', tf = x && x.txt ? x.txt : '';
    const item = (k, t, enabled) => `<button class="mcard" data-a="tfCopyDo" data-v="${k}" ${enabled ? '' : 'disabled'}><b>${t}</b></button>`;
    UI.sheet(`<h3>${ic('copy')} نسخ</h3><div class="col gap">${item('ay', 'الآية', 1)}${item('tf', 'التفسير المعروض', !!tf)}${item('mn', 'ترجمة المعاني (لغة التطبيق)', !!mean)}${item('all', 'الآية مع التفسير', !!tf)}</div>`);
    Act.tfCopyDo = el => {
      const k = el.dataset.v, t = k === 'ay' ? ay : k === 'tf' ? `${tf}\n— ${name(slug)} · ${ref}` : k === 'mn' ? `${mean}\n— ${ref}` : `${ay}\n\n${tf}\n— ${name(slug)}`;
      UI.closeSheet(); UI.copy(t);
    };
  };
  /* precise management: which surahs of a tafsir are on the device; tap one to download or delete it */
  const manage = async slug => {
    const keys = new Set(await Blobs.keys(`tf/${slug}/`).catch(() => []));
    const items = Q.SU.map((x, i) => { const on = keys.has(key(slug, i)); return `<button class="mcard ${on ? 'on' : ''}" data-a="tfSurah" data-id="${esc(slug)}" data-s="${i}"><div class="row"><span class="sn">${num(i + 1)}</span><b class="grow" translate="no">${esc(F.surah(i))}</b>${on ? `<span class="tag ok">${ic('check')}</span>` : `<span class="tag off">${ic('download')}</span>`}</div></button>`; }).join('');
    UI.sheet(`<h3>${ic('text')} <span translate="no">${esc(name(slug))}</span></h3><p class="mut sm">${num(keys.size)} / ${num(114)} سورة على جهازك. اضغط سورة لتنزيلها أو حذفها.</p><div class="row gap"><button class="btn sm grow" data-a="tfAllOf" data-id="${esc(slug)}">${ic('download')} تنزيل الباقي</button></div><div class="tfpick col gap mt8">${items}</div>`);
  };
  Act.tfManage = el => manage(el.dataset.id);
  Act.tfAllOf = el => { UI.closeSheet(); Net.ask(name(el.dataset.id), 0, () => run(el.dataset.id, null, false)); };
  Act.tfSurah = async el => {
    const slug = el.dataset.id, s = +el.dataset.s;
    if (await Blobs.get(key(slug, s)).catch(() => null)) { await Blobs.del(key(slug, s)); manage(slug); }
    else Net.ask(name(slug), 0, async () => { try { await fetchSurah(slug, s); } catch (e) { UI.toast('تعذّر التنزيل'); } manage(slug); if (V.on) fill(); });
  };
  const adig = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  Act.toolTafsir = () => open(null);
  document.addEventListener('dlchange', e => { if (V.on && e.detail === 'tf:' + cur()) dlBox(); });
  return { manage, LIST, GROUPS, TR, isTr, name, short, info, open, close, picker, ayah, count, download, remove, ensure, choose, panelHtml, fill, sync, V, get on() { return V.on; } };
})();
