'use strict';
/* ===== the downloads screen: recitations, tafsirs, editions, translations ===== */
const Downloads = (() => {
  const A = { kind: 'surah', n: 0 };
  const S = () => Store.S;
  const MEANING_BY = { en: 'Saheeh International (Umm Muhammad)', tr: 'Diyanet İşleri', id: 'Kemenag — وزارة الشؤون الدينية', ur: 'أبو الأعلى المودودي', fr: 'Muhammad Hamidullah' };
  const audioInfo = rec => { try { return Native && Native.dirInfo ? JSON.parse(Native.dirInfo('audio/' + Reciters.folder(rec))) : null; } catch (e) { return null; } };
  const units = rec => { // what the chosen scope means for this reciter
    if (Reciters.isSurah(rec)) {
      let ss = [];
      if (A.kind === 'surah') ss = [A.n];
      else if (A.kind === 'juz') { const [a, b] = Q.juzRange(A.n + 1); for (let s = Q.surahOf[a]; s <= Q.surahOf[b]; s++) ss.push(s); }
      else for (let s = 0; s < 114; s++) ss.push(s);
      return ss.filter(s => Reciters.avail(rec, s)).map(s => ({ s }));
    }
    const r = A.kind === 'surah' ? Q.surahRange(A.n) : A.kind === 'juz' ? Q.juzRange(A.n + 1) : [0, Q.N - 1];
    const out = []; for (let g = r[0]; g <= r[1]; g++) out.push({ g }); return out;
  };
  /* the surahs of this reciter on the phone, as a grid: tap a square to download (or delete) that surah, after asking */
  const have = rec => { // surah index -> files present / files expected
    let names = []; try { names = Native && Native.listDir ? JSON.parse(Native.listDir('audio/' + Reciters.folder(rec))) : []; } catch (e) {}
    const set = new Set(names), out = [];
    for (let s = 0; s < 114; s++) {
      if (!Reciters.avail(rec, s)) { out.push({ st: 'na' }); continue; }
      if (Reciters.isSurah(rec)) { out.push({ st: set.has(Reciters.local(rec, { s }).split('/').pop()) ? 'full' : 'none' }); continue; }
      const pre = String(s + 1).padStart(3, '0'); let n = 0; for (const f of set) if (f.startsWith(pre)) n++;
      out.push({ st: n >= Q.SU[s].count ? 'full' : n ? 'part' : 'none', n });
    }
    return out;
  };
  const grid = rec => {
    const h = have(rec), full = h.filter(x => x.st === 'full').length;
    return `<p class="lbl">سور «<span translate="no">${esc(Reciters.name(rec))}</span>» على هاتفك: ${num(full)} من ${num(114)}</p>
      <div class="dgrid">${h.map((x, s) => `<button class="dcell ${x.st}" data-a="dlCell" data-s="${s}" ${x.st === 'na' ? 'disabled' : ''} aria-label="${esc(F.surah(s))}"><b>${num(s + 1)}</b>${x.st === 'full' ? ic('check') : x.st === 'part' ? ic('refresh') : x.st === 'none' ? ic('download') : ''}</button>`).join('')}</div>
      <p class="mut sm">${ic('check')} منزَّلة (اضغط لحذفها) · ${ic('refresh')} جزء منها · ${ic('download')} غير منزَّلة (اضغط لتنزيلها). اضغط سورة لمعرفة اسمها قبل أي إجراء.</p>`;
  };
  const startAudio = (rec, us, label) => {
    const items = us.map(u => ({ u: Reciters.remote(rec, u), p: Reciters.local(rec, u) }));
    Net.ask(label || Reciters.name(rec), 0, () => { const id = 'au:' + rec; DL.jobs[id] = { label: Reciters.name(rec), total: items.length, done: 0, fail: 0, on: true }; Native.dlStart(id, JSON.stringify(items)); redraw(); });
  };
  const surahUnits = (rec, s) => (Reciters.isSurah(rec) ? [{ s }] : (() => { const o = [], r = Q.surahRange(s); for (let g = r[0]; g <= r[1]; g++) o.push({ g }); return o; })());
  Act.dlCell = el => {
    const rec = S().cfg.reciter, s = +el.dataset.s, st = el.className.includes('full') ? 'full' : el.className.includes('part') ? 'part' : 'none', nm = `«${F.surah(s)}»`;
    if (st === 'none') UI.confirm(`تنزيل سورة ${nm} بصوت «${Reciters.name(rec)}»؟`, 'نزّل', () => startAudio(rec, surahUnits(rec, s), 'سورة ' + F.surah(s)));
    else UI.sheet(`<h3>سورة <span translate="no">${esc(F.surah(s))}</span></h3><p class="mut">بصوت «<span translate="no">${esc(Reciters.name(rec))}</span>»</p><div class="col gap">
      ${st === 'part' ? `<button class="btn pri" data-a="dlCellGet" data-s="${s}">${ic('download')} أكمل تنزيلها</button>` : ''}
      <button class="btn danger" data-a="dlCellDel" data-s="${s}">${ic('trash')} حذف هذه السورة من الهاتف</button><button class="btn" data-a="sheetClose">إلغاء</button></div>`);
  };
  Act.dlCellGet = el => { UI.closeSheet(); const rec = S().cfg.reciter, s = +el.dataset.s; startAudio(rec, surahUnits(rec, s), 'سورة ' + F.surah(s)); };
  Act.dlCellDel = el => { // asked once more: deleting cannot be undone
    const rec = S().cfg.reciter, s = +el.dataset.s;
    UI.confirm(`حذف سورة «${F.surah(s)}» لهذا القارئ؟`, 'حذف', () => { surahUnits(rec, s).forEach(u => Native.deleteFile(Reciters.local(rec, u))); redraw(); UI.toast('حُذفت'); }, true);
  };
  const audioHtml = () => {
    const rec = S().cfg.reciter;
    if (!(Native && Native.dlStart)) return '<p class="mut">تنزيل التلاوات يعمل داخل تطبيق أندرويد.</p>';
    const inf = audioInfo(rec) || { n: 0, bytes: 0 }, surahType = Reciters.isSurah(rec);
    const opts = A.kind === 'surah' ? Q.SU.map((s, i) => `<option value="${i}" ${i === A.n ? 'selected' : ''} ${Reciters.avail(rec, i) ? '' : 'disabled'}>${num(i + 1)}. ${esc(F.surah(i))}${Reciters.avail(rec, i) ? '' : ' (غير مسجّلة)'}</option>`).join('')
      : A.kind === 'juz' ? Array.from({ length: 30 }, (_, i) => `<option value="${i}" ${i === A.n ? 'selected' : ''}>الجزء ${num(i + 1)}</option>`).join('') : '';
    return `<button class="tfsel" data-a="reciterPick"><span class="tic">${ic('headphones')}</span><span class="grow"><b style="display:block">${esc(Reciters.name(rec))}</b><small class="mut">${esc(Reciters.sub(rec))} — اضغط لتغيير القارئ</small></span>${ic('list')}</button>
      <p class="lbl">ماذا تنزّل؟</p>${W.chips('dlKind', [['surah', 'سورة'], ['juz', 'جزء'], ['all', 'القرآن كاملًا']], A.kind)}
      ${opts ? `<select class="mt8" data-c="dlNum">${opts}</select>` : `<p class="mut sm mt8">القرآن كاملًا ${surahType ? '١١٤ ملفًا' : '٦٢٣٦ ملفًا'} وقد يتجاوز حجمه ${surahType ? '٥٠٠ ميغابايت' : '١ غيغابايت'}؛ يُفضَّل اتصال Wi‑Fi وإبقاء التطبيق مفتوحًا.</p>`}
      ${surahType && A.kind === 'juz' ? '<p class="mut sm">هذا القارئ مسجَّل سورًا كاملة، فتُنزَّل السور التي يقع فيها الجزء.</p>' : ''}
      <button class="btn pri grow mt8" data-a="dlAudio">${ic('download')} نزّل التلاوة</button><div id="dl-au">${DL.bar('au:' + rec)}</div>
      ${grid(rec)}
      <p class="mut sm mt8">المساحة المستعملة لهذا القارئ: ${F.size(inf.bytes)}. ما نُزّل يُشغَّل دون إنترنت. والاستماع لا يُنزّل شيئًا بنفسه.</p>
      ${inf.n ? `<div class="row gap"><button class="btn sm grow" data-a="dlExport">${ic('folder')} احفظ نسخة في ذاكرة الهاتف</button><button class="btn sm danger" data-a="dlAudioDel">${ic('trash')} حذف</button></div><div id="dl-ex"></div>` : ''}`;
  };
  const row = (kind, id, title, sub, n, total) => `<div class="trow"><div class="row"><div class="grow"><b>${title}</b><small class="mut" style="display:block">${sub}${n ? ` · المنزَّل ${num(n)}/${num(total)}` : ''}</small></div>
    ${n >= total ? `<span class="tag">${ic('check')} كامل</span>` : `<button class="btn sm" data-a="dlGet" data-k="${kind}" data-id="${id}">${ic('download')}</button>`}
    ${kind === 'tf' && !id.startsWith('tr:') ? `<button class="ib sm" data-a="tfManage" data-id="${id}" aria-label="السور">${ic('list')}</button>` : ''}
    ${n ? `<button class="ib sm" data-a="dlDel" data-k="${kind}" data-id="${id}">${ic('trash')}</button>` : ''}</div><div id="dl-${kind}-${id.replace(/\W/g, '_')}">${DL.bar(kind + ':' + id)}</div></div>`;
  let tab = 'audio';
  const screen = async root => {
    root.innerHTML = `<div class="pad"><div class="seg">${[['audio', 'التلاوات'], ['tf', 'التفاسير'], ['pg', 'الطبعات'], ['mean', 'ترجمة المعاني']].map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-a="dlTab" data-v="${k}">${l}</button>`).join('')}</div>
      <div class="col gap mt8" id="dl-main"></div>
      <p class="mut sm c mt8">المصادر: التلاوات من EveryAyah.com وMP3Quran.net، والتفاسير من مستودع tafsir_api (بيانات quran.com وQUL)، وصور الصفحات من QuranHub.</p></div><div class="sp"></div>`;
    const m = $('#dl-main', root);
    if (tab === 'audio') { m.innerHTML = `<section class="card"><h3>${ic('headphones')} تنزيل التلاوات على الهاتف</h3><div id="dl-audio">${audioHtml()}</div></section>`; return; }
    if (tab === 'tf') {
      m.innerHTML = '<p class="mut">…</p>';
      const rows = await Promise.all(Tafsir.LIST.map(async ([sl, n, g]) => [g, row('tf', sl, n, 'تفسير', await Tafsir.count(sl), 114)]));
      if ($('#dl-main')) $('#dl-main').innerHTML = Tafsir.GROUPS.map(([k, t]) => `<section class="card"><h3>${t}</h3>${rows.filter(r => r[0] === k).map(r => r[1]).join('')}</section>`).join('') + '<p class="mut sm">الكتب المطوّلة كالطبري والقرطبي ونظم الدرر كبيرة الحجم.</p>';
      return;
    }
    if (tab === 'mean') {
      m.innerHTML = '<p class="mut">…</p>';
      const has = {}; for (const [c] of I18N.TRANS) has[c] = await I18N.hasMeaning(c);
      if (!$('#dl-main')) return;
      $('#dl-main').innerHTML = `<section class="card"><h3>${ic('text')} ترجمة معاني الآيات</h3>
        <p class="mut sm">اختر لغتك: تُنزَّل مرة واحدة (نحو ١–٣ م.ب) وتبقى على الجهاز، وتظهر مع التفسير في المصحف. كل ما في القائمة متاح أيضًا من «كل التفاسير» داخل المصحف.</p>
        ${I18N.TRANS.map(([c, n, e]) => `<div class="trow"><div class="row"><div class="grow"><b translate="no">${n}</b>${(DL.get('tf:tr:' + c) || {}).on ? DL.bar('tf:tr:' + c) : ''}</div>
          ${has[c] ? `<span class="tag">${ic('check')} منزَّلة</span><button class="ib sm" data-a="dlMeanDel" data-v="${c}">${ic('trash')}</button>` : `<button class="btn sm" data-a="dlMeanGet" data-v="${c}">${ic('download')}</button>`}</div></div>`).join('')}</section>`;
      return;
    }
    m.innerHTML = '<p class="mut">…</p>';
    const pg = await Promise.all(Editions.LIST.filter(e => e.ext).map(async e => row('pg', e.id, e.name, `≈ ${num(e.mb)} م.ب${e.other ? ' · ترقيم الصفحات قد يخالف خطة الحفظ' : ''}`, await Editions.count(e.id), 604)));
    if ($('#dl-main')) $('#dl-main').innerHTML = `<section class="card"><p class="mut sm">٦٠٤ صفحات مصوّرة لكل طبعة. اختر طبعة العرض من زر «العرض» في المصحف.</p>${pg.join('')}</section>`;
  };
  const open = () => { UI.closeSheet(); tab = 'audio'; UI.push('التنزيلات', screen); };
  Act.toolDownloads = open;
  Act.dlTab = el => { tab = el.dataset.v; UI.refresh(); };
  Act.dlMeanGet = async el => {
    Tafsir.download('tr:' + el.dataset.v);
  };
  Act.dlMeanDel = el => UI.confirm('حذف ترجمة المعاني لهذه اللغة من الجهاز؟', 'حذف', async () => { await I18N.removeMeaning(el.dataset.v); UI.refresh(); }, true);
    Act.dlGet = el => { if (el.dataset.k === 'tf') Tafsir.download(el.dataset.id); else Editions.download(el.dataset.id); };
  Act.dlDel = el => UI.confirm('حذف هذا المحتوى المنزَّل من الجهاز؟', 'حذف', async () => { DL.stop(el.dataset.k + ':' + el.dataset.id); await (el.dataset.k === 'tf' ? Tafsir.remove(el.dataset.id) : Editions.remove(el.dataset.id)); UI.refresh(); }, true);
  const redraw = () => { const el = $('#dl-audio'); if (el) el.innerHTML = audioHtml(); };
  Act.dlKind = el => { A.kind = el.dataset.v; A.n = 0; if (A.kind === 'surah') { const rec = S().cfg.reciter; while (A.n < 113 && !Reciters.avail(rec, A.n)) A.n++; } redraw(); };
  Chg.dlNum = el => { A.n = +el.value; };
  Act.dlAudio = () => {
    const rec = S().cfg.reciter, us = units(rec);
    if (!us.length) { UI.toast('لا توجد ملفات مسجّلة لهذا الاختيار'); return; }
    const go = () => startAudio(rec, us);
    if (A.kind === 'all') UI.confirm('تنزيل القرآن كاملًا بصوت هذا القارئ؟ الحجم كبير ويستغرق وقتًا.', 'ابدأ التنزيل', go); else go();
  };
  Act.dlAudioDel = () => UI.confirm('حذف كل التلاوات المنزَّلة لهذا القارئ من التطبيق؟', 'حذف', () => { Native.deleteDir('audio/' + Reciters.folder(S().cfg.reciter)); redraw(); }, true);
  Act.dlExport = () => {
    if (!(Native && Native.exportDir)) return;
    const rec = S().cfg.reciter;
    UI.confirm(`نسخ تلاوات «${Reciters.name(rec)}» المنزَّلة إلى مجلد الموسيقى في الهاتف (Music/حصون الحفظ) لتستمع إليها بأي مشغّل؟`, 'انسخ', () => {
      if (!Native.exportDir('audio/' + Reciters.folder(rec), Reciters.name(rec))) UI.toast('النسخ إلى ذاكرة الهاتف يتطلب أندرويد ١٠ فأحدث');
    });
  };
  window.onExport = (done, total, fin) => {
    const el = $('#dl-ex'); if (el) el.innerHTML = fin ? '' : `<div class="dlp"><div class="prog"><i style="width:${total ? done / total * 100 : 0}%"></i></div><small class="mut">نسخ ${num(done)} / ${num(total)}</small></div>`;
    if (fin) UI.toast(`نُسخ ${num(done)} ملف إلى Music/حصون الحفظ`);
  };
  document.addEventListener('dlchange', e => {
    const id = e.detail, j = DL.get(id), kind = id.slice(0, 2), rest = id.slice(3);
    if (id.startsWith('tf:tr:')) { if (!j.on && UI.depth) UI.refresh(); else if (j.on) { const x = $('#dl-main .dlp'); } return; }
    if (kind === 'au') { const el = $('#dl-au'); if (el) { if (j.on) el.innerHTML = DL.bar(id); else redraw(); } return; }
    const el = $(`#dl-${kind}-${rest.replace(/\W/g, '_')}`);
    if (el) { if (j.on) el.innerHTML = DL.bar(id); else if (UI.depth) UI.refresh(); }
  });
  // listening sheet (from the mushaf / player bar)
  const reciterSheet = ranges => {
    const c = S().cfg, surahType = Reciters.isSurah(c.reciter);
    UI.sheet(`<h3>${ic('headphones')} الاستماع</h3>
      <button class="tfsel" data-a="rpLib"><span class="tic">${ic('headphones')}</span><span class="grow"><b style="display:block">${esc(Reciters.name(c.reciter))}</b><small class="mut">${esc(Reciters.sub(c.reciter))} — اضغط لاختيار قارئ آخر</small></span>${ic('list')}</button>
      ${(c.favRec || []).length ? `<div class="chips">${c.favRec.slice(0, 8).map(id => `<button class="chip ${id === c.reciter ? 'on' : ''}" data-a="rpFav" data-id="${esc(id)}">${esc(Reciters.name(id))}</button>`).join('')}</div>` : ''}
      ${surahType ? '<p class="mut sm">هذا القارئ يُشغَّل سورةً كاملة.</p>' : `<p class="lbl">تكرار كل آية</p>${W.chips('rpEach', [[1, 'مرة'], [2, '٢'], [3, '٣'], [5, '٥'], [10, '١٠']], c.playRepeat)}`}
      ${ranges ? `<button class="btn pri grow" data-a="rpPlay">${ic('play')} شغّل — ${F.ranges(ranges)}</button>` : `<button class="btn pri grow" data-a="sheetClose">تم</button>`}
      <button class="btn grow" data-a="toolDownloads">${ic('download')} تنزيل التلاوات على الهاتف</button>`);
    Act.rpPlay = () => { UI.closeSheet(); Player.play(ranges); };
    Act.rpEach = el => { c.playRepeat = +el.dataset.v; Store.save(); reciterSheet(ranges); };
    Act.rpFav = el => { Reciters.select(el.dataset.id); reciterSheet(ranges); };
    Act.rpLib = () => Reciters.open(ranges);
  };
  return { reciterSheet, open };
})();
