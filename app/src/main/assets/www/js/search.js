'use strict';
/* ===== search in the mushaf (typed without tashkeel) ===== */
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
