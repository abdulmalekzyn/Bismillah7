'use strict';
/* ===== search, tafsir, mushaf editions, downloads, khatma, user categories, pinch zoom ===== */

/* ---------- user-defined groups for notes and bookmarks ---------- */
const Cats = (() => {
  const S = () => Store.S;
  const TITLE = { notes: 'تقسيمات الملاحظات', marks: 'تقسيمات العلامات المرجعية' };
  const rename = (kind, from, to) => {
    const list = S().cats[kind], i = list.indexOf(from);
    if (i < 0 || !to || to === from) return;
    if (list.includes(to)) list.splice(i, 1); else list[i] = to; // renaming onto an existing name merges
    if (kind === 'notes') S().notes.forEach(n => { if (n.cat === from) n.cat = to; });
    else for (const g in S().marks) if (S().marks[g] === from) S().marks[g] = to;
  };
  const done = () => { Store.save(); document.dispatchEvent(new Event('catschange')); };
  const manage = kind => {
    const list = S().cats[kind];
    UI.sheet(`<h3>${TITLE[kind]}</h3><p class="mut sm">سمِّ التقسيمات كما تحب. تغيير الاسم ينتقل إلى كل ما بداخلها.</p>
      ${list.map((c, i) => `<div class="row"><input type="text" value="${esc(c)}" data-c="catRename" data-k="${kind}" data-i="${i}"><button class="ib sm" data-a="catDel" data-k="${kind}" data-i="${i}">${ic('trash')}</button></div>`).join('')}
      <div class="row"><input type="text" id="cat-new" placeholder="اسم تقسيمة جديدة"><button class="btn pri" data-a="catAdd" data-k="${kind}">${ic('plus')} أضف</button></div>
      <button class="btn grow" data-a="sheetClose">تم</button>`, () => UI.refresh());
  };
  Act.catsManage = el => manage(el.dataset.k);
  Chg.catRename = el => { const k = el.dataset.k; rename(k, S().cats[k][+el.dataset.i], el.value.trim()); done(); manage(k); };
  Act.catAdd = el => {
    const k = el.dataset.k, v = $('#cat-new').value.trim();
    if (!v) return;
    if (!S().cats[k].includes(v)) S().cats[k].push(v);
    done(); manage(k);
  };
  Act.catDel = el => {
    const k = el.dataset.k, name = S().cats[k][+el.dataset.i];
    const used = k === 'notes' ? S().notes.filter(n => n.cat === name).length : Object.values(S().marks).filter(v => v === name).length;
    const go = () => {
      S().cats[k].splice(+el.dataset.i, 1);
      if (k === 'marks') { for (const g in S().marks) if (S().marks[g] === name) delete S().marks[g]; }
      else { const fb = S().cats.notes[0] || 'عامة'; if (!S().cats.notes.length) S().cats.notes.push(fb); S().notes.forEach(n => { if (n.cat === name) n.cat = fb; }); }
      done(); manage(k);
    };
    if (!used) return go();
    UI.confirm(k === 'marks' ? `حذف «${name}» مع علاماتها (${num(used)})؟` : `حذف «${name}»؟ ستنتقل ملاحظاتها (${num(used)}) إلى أول تقسيمة.`, 'حذف', go, true);
  };
  // choose a bookmark group for an ayah
  const pickMark = g => {
    const cur = S().marks[g];
    UI.sheet(`<h3>${ic('bookmark')} علامة مرجعية</h3><small class="mut">${F.ayahRef(g)}</small>
      <div class="col gap">${S().cats.marks.map(c => `<button class="chip wide ${c === cur ? 'on' : ''}" data-a="markSet" data-g="${g}" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="row"><input type="text" id="mk-new" placeholder="تقسيمة جديدة باسمك"><button class="btn pri" data-a="markNew" data-g="${g}">أضف</button></div>
      ${cur ? `<button class="btn danger grow" data-a="markSet" data-g="${g}" data-v="">إزالة العلامة</button>` : ''}`);
  };
  const setMark = (g, v) => { if (v) S().marks[g] = v; else delete S().marks[g]; Store.save(); UI.closeSheet(); UI.refresh(); UI.toast(v ? 'أُضيفت العلامة إلى «' + v + '»' : 'أُزيلت العلامة'); };
  Act.markSet = el => setMark(+el.dataset.g, el.dataset.v);
  Act.markNew = el => { const v = $('#mk-new').value.trim(); if (!v) return; if (!S().cats.marks.includes(v)) S().cats.marks.push(v); setMark(+el.dataset.g, v); };
  return { manage, pickMark };
})();

/* ---------- pinch zoom for a scrollable box ---------- */
const Zoom = {
  attach(box, target, onChange) {
    let scale = 1, d0 = 0, s0 = 1;
    const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const set = (s, cx, cy) => {
      s = Math.max(1, Math.min(5, s));
      const r = box.getBoundingClientRect();
      cx = cx == null ? r.width / 2 : cx - r.left; cy = cy == null ? r.height / 2 : cy - r.top;
      const sx = Math.abs(box.scrollLeft), fx = (sx + cx) / scale, fy = (box.scrollTop + cy) / scale;
      target.style.width = s * 100 + '%'; scale = s;
      const nx = fx * s - cx, rtl = getComputedStyle(box).direction === 'rtl';
      box.scrollLeft = rtl ? -nx : nx; box.scrollTop = fy * s - cy;
    };
    box.addEventListener('touchstart', e => { if (e.touches.length === 2) { d0 = dist(e.touches); s0 = scale; } }, { passive: true });
    box.addEventListener('touchmove', e => {
      if (e.touches.length !== 2 || !d0) return;
      e.preventDefault();
      set(s0 * dist(e.touches) / d0, (e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    }, { passive: false });
    box.addEventListener('touchend', e => { if (d0 && e.touches.length < 2) { d0 = 0; if (onChange) onChange(scale); } }, { passive: true });
    let lastTap = 0;
    box.addEventListener('click', e => { // double tap toggles zoom
      const n = Date.now();
      if (n - lastTap < 320) { set(scale > 1.2 ? 1 : 2.2, e.clientX, e.clientY); if (onChange) onChange(scale); lastTap = 0; } else lastTap = n;
    });
    return { get scale() { return scale; }, step(f) { set(scale * f); if (onChange) onChange(scale); } };
  },
};

/* ---------- search (typed without tashkeel) ---------- */
const Search = (() => {
  let idx = null, loading = null, q = '';
  const load = () => loading || (loading = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'data/search.js';
    s.onload = () => { idx = window.QSEARCH_ARR = window.QSEARCH.split('\n'); window.QSEARCH = null; res(); }; s.onerror = e => { loading = null; rej(e); };
    document.head.appendChild(s);
  }));
  const find = query => {
    const n = bare(query); if (n.length < 2) return [];
    let out = []; for (let g = 0; g < idx.length; g++) if (idx[g].includes(n)) out.push(g);
    if (!out.length && n.includes(' ')) { const ws = n.split(' '); for (let g = 0; g < idx.length; g++) if (ws.every(w => idx[g].includes(w))) out.push(g); }
    return out;
  };
  const results = () => {
    const box = $('#sr-list'); if (!box) return;
    if (!idx) { box.innerHTML = '<p class="mut c">جارٍ تجهيز الفهرس…</p>'; load().then(results); return; }
    if (bare(q).length < 2) { box.innerHTML = '<p class="mut c">اكتب كلمة أو جزءًا من آية، ولا يلزم التشكيل ولا الهمزات.</p>'; return; }
    const r = find(q);
    box.innerHTML = `<p class="mut">${r.length ? `عدد الآيات: ${num(r.length)}${r.length > 150 ? ' — تُعرض أول ١٥٠' : ''}` : 'لا نتائج. جرّب كلمة أقصر أو رسمًا آخر.'}</p>` +
      r.slice(0, 150).map(g => `<article class="card mk" data-a="srOpen" data-g="${g}"><div class="row"><b class="grow">${F.ayahRef(g)}</b><small class="mut">ص ${num(Q.pageOf[g])} · الجزء ${num(Q.juzOf[g])}</small></div><p class="qline">${W.ayah(g)}</p>${I18N.meaningHtml(g)}</article>`).join('');
  };
  const open = () => UI.push('البحث في المصحف', root => {
    root.innerHTML = `<div class="pad"><input type="search" id="sr-q" placeholder="ابحث في القرآن…" data-i="srInput" value="${esc(q)}"><div id="sr-list" class="mt8"></div></div><div class="sp"></div>`;
    results(); if (!q) setTimeout(() => { const i = $('#sr-q'); if (i) i.focus(); }, 100);
  });
  let t;
  Chg.srInput = el => { q = el.value; clearTimeout(t); t = setTimeout(results, 220); };
  Act.srOpen = el => Mushaf.open({ ranges: [[+el.dataset.g, +el.dataset.g]], title: 'نتيجة البحث' });
  Act.toolSearch = open;
  return { open, load };
})();

/* ---------- recitation tilawa khatma ---------- */
const Khatma = (() => {
  const S = () => Store.S;
  const info = () => {
    const k = S().khatma; if (!k) return null;
    const today = DT.today(), elapsed = DT.num(today) - DT.num(k.start), left = 605 - k.page;
    const daysLeft = Math.max(1, k.days - elapsed), readToday = (k.log && k.log[today]) || 0;
    const quota = Math.max(1, Math.ceil((left + readToday) / daysLeft));
    return { k, left, daysLeft, readToday, quota, late: elapsed >= k.days, remainToday: Math.max(0, quota - readToday) };
  };
  const card = () => {
    const i = info(); if (!i) return '';
    return `<button class="method-chip" data-a="toolKhatma">${ic('book')}<span>ختمة التلاوة: <b>ص ${num(Math.min(i.k.page, 604))}</b> · ${i.remainToday ? `بقي من ورد اليوم ${num(i.remainToday)} ص` : 'أتممت ورد اليوم'}</span>${ic('next')}</button>`;
  };
  const advance = toPage => { // toPage = last page read
    const k = S().khatma; if (!k || toPage < k.page) return;
    const today = DT.today(); k.log = k.log || {};
    k.log[today] = (k.log[today] || 0) + (toPage - k.page + 1); k.page = toPage + 1;
    if (k.page > 604) {
      S().khatmaDone = (S().khatmaDone || 0) + 1; S().khatma = null; Store.save();
      UI.sheet(`<div class="cele" style="margin:0">${ic('award')}<b>ختمت القرآن تلاوةً، تقبّل الله منك</b><p>هذه ختمتك رقم ${num(S().khatmaDone)}. جدّد العهد وابدأ ختمة جديدة.</p></div><button class="btn pri grow" data-a="toolKhatma">ختمة جديدة</button>`);
      UI.vibrate([80, 60, 200]);
    } else { Store.save(); UI.toast(`سُجّلت قراءتك حتى صفحة ${num(toPage)}`); }
  };
  const screen = root => {
    const i = info();
    if (!i) {
      root.innerHTML = `<div class="pad"><div class="card quote" style="margin:0 0 12px"><p class="q-hadith">«اقرؤوا القرآن؛ فإنه يأتي يوم القيامة شفيعًا لأصحابه»</p><small>رواه مسلم</small></div>
        <h3>ابدأ ختمة تلاوة</h3><p class="mut">اختر المدة، ويقسّم التطبيق الورد اليومي ويعدّله تلقائيًا إن تقدّمت أو تأخّرت.</p>
        <p class="lbl">مدة الختمة</p>${W.chips('khDays', [[3, '٣ أيام'], [7, 'أسبوع'], [10, '١٠ أيام'], [15, '١٥ يومًا'], [30, 'شهر'], [60, 'شهران']], K.days)}
        <p class="mut c mt8">الورد اليومي ≈ ${num(Math.ceil(604 / K.days))} صفحة (${F.amount(604 / K.days)})</p>
        <label class="fld">البدء من صفحة<input type="number" id="kh-from" value="1" min="1" max="604" inputmode="numeric"></label>
        <button class="btn pri grow mt8" data-a="khStart">ابدأ الختمة</button>
        ${S().khatmaDone ? `<p class="c mut mt8">ختماتك السابقة: ${num(S().khatmaDone)}</p>` : ''}</div>`;
      return;
    }
    const k = i.k, p = Math.min(k.page, 604), r = Q.pageRange(p), end = Math.min(604, k.page + i.remainToday - 1);
    root.innerHTML = `<div class="pad col gap">
      <section class="card row gap">${W.ring((k.page - 1) / 604, 118, num2((k.page - 1) / 604 * 100) + '٪', 'من الختمة')}
        <div class="grow col"><b class="big">${num(k.page - 1)} <small>/ ٦٠٤ صفحة</small></b><span class="mut">موضعك: ${F.ayahRef(r[0])} · الجزء ${num(Q.juzOf[r[0]])}</span>
        <span class="mut">${i.late ? 'انتهت المدة المحددة — أكمل على مهلك' : `بقي ${num(i.daysLeft)} يوم`}</span></div></section>
      <section class="card"><h3>ورد اليوم</h3>
        <p>${i.remainToday ? `من صفحة ${num(p)} إلى صفحة ${num(end)} — ${num(i.remainToday)} صفحة` : 'أتممت ورد اليوم، بارك الله فيك. يمكنك الاستزادة.'}</p>
        <p class="mut sm">قرأت اليوم ${num(i.readToday)} صفحة من ${num(i.quota)}.</p>
        <div class="prog mt8"><i style="width:${Math.min(100, i.readToday / i.quota * 100)}%"></i></div>
        <button class="btn pri grow" data-a="khRead">${ic('book')} تابع القراءة من صفحة ${num(p)}</button>
        <p class="mut sm c mt8">في المصحف اضغط علامة ✓ في الشريط العلوي عند الصفحة التي انتهيت إليها.</p></section>
      <section class="card"><h3>تسجيل يدوي</h3><div class="row gap"><input type="number" id="kh-to" min="${p}" max="604" placeholder="قرأت حتى صفحة…" inputmode="numeric"><button class="btn pri" data-a="khSet">سجّل</button></div></section>
      <button class="btn danger" data-a="khCancel">إلغاء هذه الختمة</button>
      ${S().khatmaDone ? `<p class="c mut">ختماتك المكتملة: ${num(S().khatmaDone)}</p>` : ''}</div><div class="sp"></div>`;
  };
  const K = { days: 30 };
  Act.toolKhatma = () => { UI.closeSheet(); UI.push('ختمة التلاوة', screen); };
  Act.khDays = el => { K.days = +el.dataset.v; UI.refresh(); };
  Act.khStart = () => { const p = Math.max(1, Math.min(604, +$('#kh-from').value || 1)); S().khatma = { start: DT.today(), days: K.days, page: p, log: {} }; Store.save(); UI.refresh(); };
  Act.khRead = () => Mushaf.open({ page: Math.min(S().khatma.page, 604), khatma: true });
  Act.khSet = () => { const v = +$('#kh-to').value; if (v >= S().khatma.page && v <= 604) { advance(v); if (S().khatma) UI.refresh(); else UI.pop(); } else UI.toast('أدخل رقم صفحة بعد موضعك الحالي'); };
  Act.khCancel = () => UI.confirm('إلغاء الختمة الحالية؟', 'إلغاء الختمة', () => { S().khatma = null; Store.save(); UI.refresh(); }, true);
  return { card, info, advance };
})();

/* ---------- speech engine: pick one and test it ---------- */
const SrSetup = (() => {
  const S = () => Store.S;
  let heard = '', state = '', engine = '';
  const list = () => { try { return JSON.parse(Native.srEngineList()); } catch (e) { return []; } };
  const screen = root => {
    if (!(Native && Native.srEngineList)) { root.innerHTML = W.empty('mic', 'التسميع الآلي يعمل داخل تطبيق أندرويد', 'جرّبه بعد تثبيت التطبيق على الهاتف.'); return; }
    const es = list(), cur = S().cfg.srEngine || '';
    root.innerHTML = `<div class="pad col gap">
      <section class="card"><h3>${ic('mic')} محرك التعرّف على الكلام</h3>
        <p class="mut sm">يستعمل التسميع محرك التعرّف على الكلام في هاتفك. إن لم يعمل محرك فاختر غيره — في هواتف سامسونج قد يعمل «الإدخال الصوتي من سامسونج» حين لا يعمل محرك جوجل، والعكس.</p>
        ${es.length ? `<div class="col gap">${[{ id: '', name: 'تلقائي — جرّب المتاح حتى يعمل', def: false }].concat(es).map(e => `<button class="mcard ${e.id === cur ? 'on' : ''}" data-a="srPick" data-v="${esc(e.id)}"><b>${esc(e.name)}</b>${e.def ? '<p>محرك الهاتف الافتراضي</p>' : ''}</button>`).join('')}</div>`
          : `<div class="empty">${ic('mic')}<b>لا توجد خدمة تعرّف على الكلام على هذا الهاتف</b><p>ثبّت تطبيق Google من المتجر، أو فعّل الإدخال الصوتي من إعدادات الهاتف ← الإدارة العامة ← لوحة المفاتيح. ويبقى بوسعك «سمِّع وسجّل» دون محرك.</p></div>`}
      </section>
      ${es.length ? `<section class="card"><h3>${ic('target')} جرّب المحرك</h3>
        <p class="mut sm">اضغط «ابدأ» ثم اقرأ: <b translate="no">${esc(Q.A[0])}</b></p>
        <div class="srtest ${state}"><b id="sr-heard" translate="no">${heard ? esc(heard) : '—'}</b><small id="sr-state">${state === 'ok' ? 'يعمل المحرك' : state === 'run' ? 'أسمعك…' : state === 'err' ? 'لم يعمل هذا المحرك' : 'لم تبدأ التجربة بعد'}${engine ? ' · ' + esc(engine) : ''}</small></div>
        <div class="row gap"><button class="btn pri grow" data-a="srTest">${ic('mic')} ابدأ التجربة</button><button class="btn" data-a="srTestStop">${ic('stop')}</button></div></section>` : ''}
      <section class="card"><h3>إن لم يعمل أي محرك</h3><p class="mut sm">استعمل «سمِّع وسجّل»: يُخفى النص وتسجَّل تلاوتك، ثم تستمع إليها والنص أمامك فتكتشف أخطاءك بنفسك. وهو يعمل دون إنترنت ودون أي محرك.</p>
        <button class="btn grow" data-a="toolRecite">${ic('mic')} سمِّع وسجّل</button></section>
    </div><div class="sp"></div>`;
  };
  const open = () => { UI.closeSheet(); heard = ''; state = ''; engine = ''; UI.push('محرك التسميع', screen, () => stop()); };
  const upd = () => { const h = $('#sr-heard'), t = $('#sr-state'); if (!h) return; h.textContent = heard || '—'; t.textContent = (state === 'ok' ? 'يعمل المحرك' : state === 'run' ? 'أسمعك…' : state === 'err' ? 'لم يعمل هذا المحرك' : '') + (engine ? ' · ' + engine : ''); const b = $('.srtest'); if (b) b.className = 'srtest ' + state; };
  let on = false;
  window.onSrTest = (type, text) => {
    if (!on) return;
    if (type === 'engine') { engine = text; upd(); return; }
    if (type === 'partial' || type === 'final') { if (text) { heard = text; state = 'ok'; upd(); } return; }
    if (type === 'error') { state = text === 'perm' ? 'err' : 'err'; heard = { perm: 'لم يُسمح باستخدام الميكروفون', unavailable: 'لا توجد خدمة تعرّف على الكلام', engine: 'المحرك لا يستجيب', network: 'يحتاج اتصالًا بالإنترنت' }[text] || heard; on = false; upd(); }
  };
  const stop = () => { if (Native && Native.srStop && on) Native.srStop(); on = false; if (window.__srReal) { window.onSr = window.__srReal; window.__srReal = null; } state = state === 'run' ? '' : state; upd(); };
  Act.srSetup = open;
  Act.srPick = el => { S().cfg.srEngine = el.dataset.v; Store.save(); heard = ''; state = ''; engine = ''; UI.refresh(); };
  Act.srTest = () => {
    if (!(Native && Native.srStart)) return;
    if (Tasmee.on) Tasmee.stop();
    if (window.onSr !== window.onSrTest) window.__srReal = window.onSr;
    window.onSr = window.onSrTest;
    on = true; heard = ''; state = 'run'; engine = ''; upd();
    Native.srStart('ar-SA', S().cfg.srEngine || '');
  };
  Act.srTestStop = () => stop();
  return { open };
})();

/* ---------- downloads screen ---------- */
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
      <p class="mut sm mt8">المنزَّل لهذا القارئ: ${num(inf.n)} ملف (${F.size(inf.bytes)}). ما نُزّل يُشغَّل تلقائيًا دون إنترنت.</p>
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
    const items = us.map(u => ({ u: Reciters.remote(rec, u), p: Reciters.local(rec, u) }));
    const run = () => { const id = 'au:' + rec; DL.jobs[id] = { label: Reciters.name(rec), total: items.length, done: 0, fail: 0, on: true }; Native.dlStart(id, JSON.stringify(items)); redraw(); };
    const go = () => Net.ask(Reciters.name(rec), 0, run);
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
