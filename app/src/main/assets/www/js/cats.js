'use strict';
/* ===== user-defined groups for notes and bookmarks ===== */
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
