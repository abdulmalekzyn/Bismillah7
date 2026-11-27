'use strict';
/* ===== المتشابهات: ayahs easily confused with one another, with the differing words marked =====
 * The pairs come from data/similar.js (built by tools/build-similar.mjs). The words that differ are
 * worked out here: the plain spellings are aligned, and every Uthmani word whose plain counterpart is
 * not in the alignment is marked. */
const Similar = (() => {
  let data = null, loading = null;
  const load = () => loading || (loading = new Promise(res => {
    if (window.QSIM) { data = window.QSIM; return res(data); }
    const s = document.createElement('script'); s.src = 'data/similar.js';
    s.onload = () => { data = window.QSIM || {}; res(data); };
    s.onerror = () => { data = {}; res(data); };
    document.head.appendChild(s);
  }));
  const of = g => (data ? data[g] || [] : []);
  const count = g => of(g).length;

  // the plain words that make up each Uthmani word of an ayah
  const plainWords = g => {
    const U = Q.A[g].split(' ').filter(Boolean), P = (window.QSEARCH_ARR || [])[g];
    if (!P) return U.map(w => [bare(w)]);
    const p = P.split(' '), k = (window.QSPLIT || {})[g];
    const out = []; let j = 0;
    U.forEach((w, i) => { const n = k ? +k[i] : 1; out.push(p.slice(j, j + n)); j += n; });
    return out;
  };
  // longest common subsequence of two word lists → which positions match
  const lcsMask = (a, b) => {
    const n = a.length, m = b.length, d = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1]);
    const ka = new Array(n).fill(false), kb = new Array(m).fill(false);
    let i = n, j = m;
    while (i > 0 && j > 0) {
      if (a[i - 1] === b[j - 1]) { ka[--i] = true; kb[--j] = true; }
      else if (d[i - 1][j] >= d[i][j - 1]) i--; else j--;
    }
    return [ka, kb];
  };
  /** The two ayahs as HTML, with the words that differ marked. */
  const compare = (g1, g2) => {
    const w1 = plainWords(g1), w2 = plainWords(g2);
    const f1 = w1.map(x => x.join('')), f2 = w2.map(x => x.join(''));
    const [k1, k2] = lcsMask(f1, f2);
    const html = (g, keep) => Q.A[g].split(' ').filter(Boolean).map((w, i) => `<span class="${keep[i] ? '' : 'dif'}">${esc(w)}</span>`).join(' ');
    return [html(g1, k1), html(g2, k2)];
  };

  const card = (g, other) => {
    const [, h] = compare(other, g); // mark in g what differs from the ayah being studied
    return `<article class="card simcard"><div class="row"><b class="grow">${F.ayahRef(g)}</b><small class="mut">ص ${num(Q.pageOf[g])} · ${Q.SU[Q.surahOf[g]].makki ? 'مكية' : 'مدنية'}</small></div>
      <p class="qline" translate="no">${h}</p>
      <div class="row gap"><button class="btn sm" data-a="simGo" data-g="${g}">${ic('book')} في المصحف</button><button class="btn sm" data-a="simMark" data-g="${g}">${ic('bookmark')} علامة</button><button class="btn sm" data-a="simOpen" data-g="${g}">${ic('link')} متشابهاتها</button></div></article>`;
  };
  const open = async g => {
    await load(); if (!window.QSEARCH_ARR) await Search.load().catch(() => {});
    UI.push('المتشابهات', root => {
      const list = of(g);
      root.innerHTML = `<div class="pad">
        <small class="mut">${F.ayahRef(g)} · صفحة ${num(Q.pageOf[g])}</small>
        <p class="qprev" translate="no">${W.ayah(g)}</p>
        ${list.length ? `<p class="mut sm">${num(list.length)} موضعًا يشتبه بهذه الآية. الكلمات <b class="dif">المظلَّلة</b> هي الفرق بينها وبين الآية أعلاه — احفظ الفرق لا الآية وحدها.</p>${list.map(x => card(x, g)).join('')}
          <button class="btn grow" data-a="simMarkAll" data-g="${g}">${ic('bookmark')} علّم هذه المواضع كلها</button>`
        : W.empty('link', 'لا متشابهات لهذه الآية', 'لم نجد آية قريبة منها في اللفظ.')}</div><div class="sp"></div>`;
    });
  };
  Act.simGo = el => Mushaf.open({ ranges: [[+el.dataset.g, +el.dataset.g]], title: 'متشابه' });
  Act.simOpen = el => open(+el.dataset.g);
  Act.simMark = el => Cats.pickMark(+el.dataset.g);
  Act.simMarkAll = el => {
    const g = +el.dataset.g, cat = Store.S.cats.marks[1] || Store.S.cats.marks[0] || 'المتشابهات';
    [g].concat(of(g)).forEach(x => { Store.S.marks[x] = cat; });
    Store.save(); UI.toast(`أُضيفت إلى «${cat}»`);
  };
  // a screen of its own: the ayahs of what you memorize that have look-alikes
  const review = () => UI.push('متشابهات محفوظك', async root => {
    root.innerHTML = '<p class="mut c pad">…</p>';
    await load(); if (!window.QSEARCH_ARR) await Search.load().catch(() => {});
    const mem = Store.S.mem, groups = [];
    const seen = new Set();
    for (let g = 0; g < Q.N; g++) {
      if (!mem[g] || seen.has(g) || !count(g)) continue;
      const partners = of(g).filter(x => mem[x]);
      if (!partners.length) continue;
      [g].concat(partners).forEach(x => seen.add(x));
      groups.push([g].concat(partners));
    }
    root.innerHTML = groups.length ? `<div class="pad"><p class="mut sm">${num(groups.length)} مجموعة من المتشابهات داخل ما تحفظه. راجعها معًا، فالخلط بينها أكثر ما يُوقع الحافظ.</p>
      ${groups.slice(0, 60).map(gr => `<button class="card simgrp" data-a="simOpen" data-g="${gr[0]}"><b>${gr.map(x => F.ayahRef(x)).join(' · ')}</b><p class="qline one" translate="no">${esc(Q.A[gr[0]])}</p></button>`).join('')}
      ${groups.length > 60 ? `<p class="mut c">وغيرها (${num(groups.length - 60)} مجموعة)</p>` : ''}</div><div class="sp"></div>`
      : W.empty('link', 'لا متشابهات في محفوظك بعد', 'حدّد ما تحفظه من الإعدادات، فتظهر هنا المواضع المتشابهة داخله لتراجعها معًا.');
  });
  Act.toolSimilar = review;
  return { load, of, count, open, compare };
})();
