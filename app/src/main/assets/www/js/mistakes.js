'use strict';
/* ===== سجلّ الأخطاء: every slip in tasmee' and in the tests is kept per ayah and per word, so the weak places
 * can be seen at a glance and recited again. An ayah recited cleanly twice afterwards leaves the list. */
const Mist = (() => {
  const db = () => Store.S.mist || (Store.S.mist = {});
  const KIND = { err: 'خطأ في التسميع', skip: 'تجاوز كلمة', hint: 'تلميح', peek: 'اختلاس نظر', test: 'خطأ في الاختبار', khatm: 'نهاية الآية', nutq: 'نطق', nasiya: 'نسيان كلمة', ziyada: 'إضافة كلمة', juz: 'نسيان جزء من كلمة', rabt: 'ربط بما قبلها', other: 'غير ذلك' };
  // the kinds of slip the reader can name for an ayah (one tap), each one a group in the bookmarks: [kind, label, group]
  const TAGS = [['khatm', 'نهاية الآية', 'أخطاء الخواتيم'], ['nutq', 'نطق', 'أخطاء النطق'], ['nasiya', 'نسيان كلمة', 'نسيان كلمة'], ['ziyada', 'إضافة كلمة', 'إضافة كلمة'], ['juz', 'نسيان جزء من كلمة', 'نسيان جزء من كلمة'], ['rabt', 'ربط بما قبلها', 'ضعف الربط بما قبلها'], ['other', 'غير ذلك', 'أخطاء أخرى']];
  const chips = g => TAGS.map(([k, l, grp]) => `<button class="chip ${Store.S.marks[g] === grp ? 'on' : ''}" data-a="mistTag" data-g="${g}" data-k="${k}">${l}</button>`).join('');
  Act.mistTag = el => {
    const g = +el.dataset.g, t = TAGS.find(x => x[0] === el.dataset.k), S = Store.S;
    if (S.marks[g] === t[2]) delete S.marks[g]; // tapping the same kind again takes it off
    else { if (!S.cats.marks.includes(t[2])) S.cats.marks.push(t[2]); S.marks[g] = t[2]; add(g, null, t[0]); }
    Store.save(); el.parentElement.innerHTML = chips(g);
  };
  Act.ayErr = el => { const g = +el.dataset.g; UI.sheet(`<h3>${ic('flag')} ما نوع الخطأ؟</h3><small class="mut">${F.ayahRef(g)}</small><div class="chips tight mt8">${chips(g)}</div><button class="btn pri grow" data-a="sheetClose">تم</button>`); };
  // g: ayah, i: Uthmani word index (or null), kind: one of KIND, heard: what the recogniser heard
  const add = (g, i, kind, heard) => {
    if (g == null || g < 0) return;
    const m = db()[g] || (db()[g] = { n: 0, w: {}, t: 0, h: '', k: {} });
    m.n++; m.ok = 0; m.t = DT.num(DT.today()); m.k[kind] = (m.k[kind] || 0) + 1;
    if (i != null) m.w[i] = (m.w[i] || 0) + 1;
    if (heard) m.h = String(heard).slice(0, 90);
    Store.save();
  };
  // recited with no slip: two clean times in a row and it is mastered again
  const clean = g => { const m = db()[g]; if (!m) return; m.ok = (m.ok || 0) + 1; if (m.ok >= 2) delete db()[g]; Store.save(); };
  const count = () => Object.keys(db()).length;
  const list = () => Object.entries(db()).map(([g, m]) => Object.assign({ g: +g }, m));
  let sort = 'new';
  const sorted = () => list().sort((a, b) => (sort === 'most' ? b.n - a.n || b.t - a.t : sort === 'order' ? a.g - b.g : b.t - a.t || b.n - a.n));
  const ayahHtml = m => Q.A[m.g].split(' ').filter(Boolean).map((w, i) => `<span class="${m.w[i] ? 'mw' : ''}">${esc(w)}</span>`).join(' ');
  const screen = root => {
    const l = sorted(), dn = DT.num(DT.today()), recent = l.filter(m => dn - m.t <= 7).length;
    if (!l.length) { root.innerHTML = `<div class="pad">${W.empty('check', 'لا أخطاء مسجّلة', 'كل خطأ في التسميع الآلي أو الاختبار يُحفظ هنا مع الكلمة التي أخطأت فيها، لتعود إليه.')}</div>`; return; }
    root.innerHTML = `<div class="pad col gap">
      <div class="stat4"><div class="card"><b>${num(l.length)}</b><small>آية فيها أخطاء</small></div><div class="card"><b>${num(l.reduce((s, m) => s + m.n, 0))}</b><small>خطأ مسجّل</small></div><div class="card"><b>${num(recent)}</b><small>في آخر ٧ أيام</small></div></div>
      <button class="btn pri grow" data-a="mistTasmee">${ic('target')} سمّع مواضع أخطائي</button>
      ${W.chips('mistSort', [['new', 'الأحدث'], ['most', 'الأكثر خطأ'], ['order', 'ترتيب المصحف']], sort)}
      ${l.slice(0, 150).map(m => `<article class="card mist">
        <div class="row"><b class="grow">${F.ayahRef(m.g)}</b><span class="tag red">${num(m.n)}</span></div>
        <p class="qline" translate="no">${ayahHtml(m)}</p>
        ${m.h ? `<p class="mut sm">سمعتُك تقول: «<span translate="no">${esc(m.h)}</span>»</p>` : ''}
        <small class="mut">${Object.entries(m.k || {}).map(([k, n]) => `${KIND[k] || k} ${num(n)}`).join(' · ')}${m.ok ? ' · صحيحة مرة، بقيت مرة' : ''}</small>
        <div class="row gap mt8"><button class="btn sm" data-a="mistGo" data-g="${m.g}">${ic('book')} المصحف</button><button class="btn sm" data-a="mistOne" data-g="${m.g}">${ic('target')} سمّعها</button><button class="ib sm" data-a="mistDel" data-g="${m.g}" aria-label="حذف">${ic('trash')}</button></div></article>`).join('')}
      <button class="btn danger grow" data-a="mistClear">${ic('trash')} مسح السجلّ كله</button></div><div class="sp"></div>`;
  };
  const open = () => { UI.closeSheet(); UI.push('سجلّ أخطائي', screen); };
  Act.toolMist = open;
  Act.mistSort = el => { sort = el.dataset.v; UI.refresh(); };
  Act.mistGo = el => Mushaf.open({ ranges: [[+el.dataset.g, +el.dataset.g]], title: 'من سجلّ الأخطاء' });
  Act.mistOne = el => { const g = +el.dataset.g; Tasmee.start([[g, g]], 'تسميع — ' + F.ayahRef(g), false); };
  Act.mistTasmee = () => { const gs = sorted().slice(0, 40).map(m => m.g).sort((a, b) => a - b); Tasmee.start(Q.toRanges(gs), 'تسميع مواضع أخطائي', false); };
  Act.mistDel = el => { delete db()[+el.dataset.g]; Store.save(); UI.refresh(); };
  Act.mistClear = () => UI.confirm('مسح سجلّ الأخطاء كله؟', 'مسح', () => { Store.S.mist = {}; Store.save(); UI.refresh(); }, true);
  return { add, clean, count, list, open, chips, TAGS };
})();
