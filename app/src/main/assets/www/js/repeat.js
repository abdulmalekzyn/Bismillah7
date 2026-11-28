'use strict';
/* ===== the repetition and linking session, by voice =====
 * The reader recites; every complete reading of the step is counted (tasmee.js does the listening and counting).
 * The steps, per page, like the classical method of hifz:
 *   the first ayah, N times            →  1 / 10, 2 / 10 …
 *   ayah 1 with ayah 2, N times, then ayah 2 with ayah 3, and so on to the end of the page
 *   the whole page, N times
 *   (only for the first page, when it is not page 1) the last ayah of the previous page with the first of this one
 *   the last ayah of the page with the first ayah of the next page, N times — and the next page goes the same way.
 * The numbers are set in the settings (and in the sheet that starts the session). */
const Rep = (() => {
  const DEF = { ayah: 10, link: 10, page: 10, pageLink: 10 };
  const cfg = () => Object.assign({}, DEF, Store.S.cfg.rep);
  const NAMES = [['ayah', 'تكرار الآية'], ['link', 'ربط آية بالتي قبلها'], ['page', 'تكرار الصفحة كاملة'], ['pageLink', 'ربط الصفحة بالتي قبلها وبعدها']];
  // the steps of one page (starting at ayah g0 when it is in the middle of the page)
  const pageSteps = (p, g0, first) => {
    const [a, b] = Mushaf.rangeOf(p), s = g0 != null && g0 > a && g0 <= b ? g0 : a, c = cfg(), out = [];
    out.push({ r: [[s, s]], times: c.ayah, kind: 'ayah', p });
    for (let g = s + 1; g <= b; g++) out.push({ r: [[g - 1, g]], times: c.link, kind: 'link', p });
    if (b > s) out.push({ r: [[s, b]], times: c.page, kind: 'page', p });
    if (first && p > 1 && s === a) { const pe = Mushaf.rangeOf(p - 1)[1]; if (pe < a) out.push({ r: [[pe, a]], times: c.pageLink, kind: 'pageprev', p }); }
    if (p < 604) { const na = Mushaf.rangeOf(p + 1)[0]; if (na > b) out.push({ r: [[b, na]], times: c.pageLink, kind: 'pagenext', p }); }
    return out;
  };
  // a plan grows page by page as the reader goes on
  const plan = (g0, i0, n0) => {
    const p0 = Mushaf.pageOfAyah(g0), P = { p: p0, g0, i0: i0 || 0, n0: n0 || 0, steps: [], page: p0 };
    P.steps = pageSteps(p0, g0, true);
    P.more = () => { if (P.page >= 604) return false; P.page++; P.steps = P.steps.concat(pageSteps(P.page, null, false)); return true; };
    return P;
  };
  const start = g0 => Tasmee.start([[g0, g0]], 'تكرار وربط — ' + F.ayahRef(g0), false, { rep: plan(g0), locate: false });
  const resume = x => { const P = plan(x.g0, x.i, x.n); Tasmee.start([[x.g0, x.g0]], x.title, false, { rep: P, sid: x.id }); };

  const chips = k => W.chips('repSet', [3, 5, 7, 10, 15, 20, 30].map(n => [`${k}:${n}`, num(n)]), `${k}:${cfg()[k]}`);
  const settingsHtml = () => NAMES.map(([k, t]) => `<p class="lbl">${t}</p>${chips(k)}`).join('');
  Act.repSet = el => { const [k, n] = el.dataset.v.split(':'); Store.S.cfg.rep = Object.assign({}, cfg(), { [k]: +n }); Store.save(); UI.refresh(); if ($('#sheet .repcfg')) Act.toolRep(); };
  Act.toolRep = () => {
    const g = Mushaf.current();
    UI.sheet(`<h3>${ic('repeat')} التكرار والربط بالصوت</h3>
      <p class="mut">اقرأ الآية فيُعدّ عدّاد كل تكرار، ثم يربطها بما بعدها، ويكمل الصفحة والتي بعدها، وأنت تقرأ فقط.</p>
      <button class="btn pri grow" data-a="repGo" data-g="${g}">${ic('mic')} ابدأ من ${F.ayahRef(g)}</button>
      ${Sess.html('rep')}
      <details class="repcfg"><summary>عدد التكرارات</summary>${settingsHtml()}</details>`);
  };
  Act.repGo = el => { UI.closeSheet(); start(+el.dataset.g); };
  Act.ayRep = el => { UI.closeSheet(); start(+el.dataset.g); };
  return { start, resume, settingsHtml, cfg };
})();
